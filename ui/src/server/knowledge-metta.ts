import {
  createMeTTa,
  defineMeTTaRule,
  evaluateMeTTaExpression,
  evaluateMeTTaExpressionWithTrace,
  formatMeTTaAtom,
  type MeTTaRuntime,
  type ReductionRule,
} from '@senars/metta';
import type {
  AgentKnowledgeOps,
  AgentMettaResult,
  KnowledgeMettaStatus,
} from '@senars/protocol/index';
import { unique } from '@senars/util';
import { createLogger } from '@senars/util/logger';
import type { MettaRuleStore } from './knowledge-metta-store';
import type { NarLike } from './server-utils';

export const MAX_METTA_ATOMS = 100;
export const METTA_BELIEF_SPACE = 'nar-beliefs';

const logger = createLogger({ scope: 'metta:session' });

export interface MettaSessionOptions {
  readonly runtime?: MeTTaRuntime;
  readonly ruleStore?: MettaRuleStore;
}

interface MettaSessionState {
  ensureLoaded(): Promise<void>;
  persist(): Promise<void>;
  rules(): string[];
}

const beliefAtoms = (nar: () => NarLike | undefined): string[] =>
  unique((nar()?.getBeliefs?.() ?? []).map((b) => b.term.toString())).sort((a, b) =>
    a.localeCompare(b)
  );

const formatRule = (rule: ReductionRule): string =>
  `(= ${formatMeTTaAtom(rule.pattern)} ${formatMeTTaAtom(rule.body)})`;

const probeMettaRuntime = async (): Promise<KnowledgeMettaStatus['engine']> => {
  try {
    const result = formatMeTTaAtom(await evaluateMeTTaExpression('(+ 1 1)'));
    if (result === '2')
      return { id: 'engine.metta', provider: '@senars/metta', status: 'available' };
    return {
      id: 'engine.metta',
      provider: '@senars/metta',
      status: 'unavailable',
      reason: `MeTTa probe returned "${result}" instead of "2".`,
    };
  } catch (error) {
    return {
      id: 'engine.metta',
      provider: '@senars/metta',
      status: 'unavailable',
      reason: error instanceof Error ? error.message : String(error),
    };
  }
};

const createMettaState = (
  runtime: MeTTaRuntime,
  ruleStore?: MettaRuleStore
): MettaSessionState => {
  const rules = (): string[] => runtime.listRules().map(formatRule);
  let loaded: Promise<void> | undefined;
  let lastSave: Promise<void> = Promise.resolve();
  return {
    ensureLoaded: () =>
      (loaded ??= (async () => {
        if (!ruleStore) return;
        for (const definition of await ruleStore.load()) {
          try {
            defineMeTTaRule(definition, runtime);
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            logger.warn(`Skipping persisted MeTTa rule "${definition}": ${message}`);
          }
        }
      })()),
    persist: () => {
      if (!ruleStore) return Promise.resolve();
      const snapshot = rules();
      const next = lastSave.then(() => ruleStore.save(snapshot));
      lastSave = next.catch(() => undefined);
      return next;
    },
    rules,
  };
};

const createMettaStatusOps = (
  nar: () => NarLike | undefined,
  runtime: MeTTaRuntime,
  state: MettaSessionState
): NonNullable<AgentKnowledgeOps['mettaStatus']> => {
  return async (): Promise<KnowledgeMettaStatus> => {
    await state.ensureLoaded();
    const engine = await probeMettaRuntime();
    const runtimeAvailable = engine.status === 'available';
    const narAttached = nar() !== undefined;
    const spaceAvailability = narAttached
      ? { available: true }
      : { available: false, reason: 'No NAR runtime is attached; the nar-beliefs space is empty.' };
    return {
      availability: runtimeAvailable
        ? { available: true }
        : { available: false, reason: engine.reason ?? 'MeTTa runtime is unavailable.' },
      engine,
      spaces: [
        {
          id: METTA_BELIEF_SPACE,
          source: 'nar-beliefs',
          atomCount: narAttached ? beliefAtoms(nar).length : 0,
          availability: spaceAvailability,
        },
      ],
      operations: [
        { id: 'filter', availability: { available: true } },
        {
          id: 'eval',
          availability: runtimeAvailable
            ? { available: true }
            : { available: false, reason: engine.reason ?? 'MeTTa runtime is unavailable.' },
          stateless: true,
        },
        {
          id: 'define',
          availability: runtimeAvailable
            ? { available: true }
            : { available: false, reason: engine.reason ?? 'MeTTa runtime is unavailable.' },
        },
        {
          id: 'rewrite',
          availability: runtimeAvailable
            ? { available: true }
            : { available: false, reason: engine.reason ?? 'MeTTa runtime is unavailable.' },
          stateless: true,
        },
      ],
      rules: state.rules(),
      maxAtoms: MAX_METTA_ATOMS,
    };
  };
};

const createMettaBrowseOps = (
  nar: () => NarLike | undefined,
  runtime: MeTTaRuntime,
  state: MettaSessionState
): NonNullable<AgentKnowledgeOps['metta']> => {
  const atoms = (): string[] => beliefAtoms(nar).slice(0, MAX_METTA_ATOMS);

  return async (query, options = {}): Promise<AgentMettaResult> => {
    await state.ensureLoaded();
    const mode = options.mode ?? 'auto';
    const requestedSpace = options.space?.trim() || METTA_BELIEF_SPACE;
    if (requestedSpace !== METTA_BELIEF_SPACE) {
      return {
        query,
        atoms: [],
        error: `Unknown MeTTa space "${requestedSpace}". Available: ${METTA_BELIEF_SPACE}.`,
        mode,
        format: 'error',
        space: requestedSpace,
      };
    }
    const space = atoms();
    if (mode === 'reset') {
      runtime.clearRules();
      try {
        await state.persist();
      } catch (error) {
        return {
          query: '',
          atoms: space,
          error: `Cleared definitions in memory but failed to persist: ${(error as Error).message}`,
          mode: 'reset',
          format: 'error',
          space: METTA_BELIEF_SPACE,
        };
      }
      return {
        query: '',
        atoms: space,
        result: 'Cleared definitions',
        mode: 'reset',
        format: 'reset',
        space: METTA_BELIEF_SPACE,
        trace: [],
      };
    }
    const trimmed = query.trim();
    if (!trimmed) {
      return { query: '', atoms: space, mode, format: 'list', space: METTA_BELIEF_SPACE };
    }
    if (mode === 'define') {
      let rule: { pattern: string; body: string };
      try {
        rule = defineMeTTaRule(trimmed, runtime);
      } catch (error) {
        return {
          query: trimmed,
          atoms: space,
          error: (error as Error).message,
          mode: 'define',
          format: 'error',
          space: METTA_BELIEF_SPACE,
        };
      }
      try {
        await state.persist();
      } catch (error) {
        return {
          query: trimmed,
          atoms: space,
          error: `Defined ${rule.pattern} -> ${rule.body} in memory but failed to persist: ${(error as Error).message}`,
          mode: 'define',
          format: 'error',
          space: METTA_BELIEF_SPACE,
        };
      }
      return {
        query: trimmed,
        atoms: space,
        result: `Defined ${rule.pattern} -> ${rule.body}`,
        mode: 'define',
        format: 'define',
        space: METTA_BELIEF_SPACE,
        trace: [],
      };
    }
    const shouldEvaluate = mode === 'eval' || (mode === 'auto' && trimmed.startsWith('('));
    if (!shouldEvaluate) {
      const needle = trimmed.toLowerCase();
      return {
        query: trimmed,
        atoms: space.filter((a) => a.toLowerCase().includes(needle)),
        mode: 'filter',
        format: 'list',
        space: METTA_BELIEF_SPACE,
      };
    }
    try {
      const evaluated = await evaluateMeTTaExpressionWithTrace(trimmed, runtime);
      return {
        query: trimmed,
        atoms: space,
        result: evaluated.result,
        trace: evaluated.steps,
        mode,
        format: 'eval',
        space: METTA_BELIEF_SPACE,
      };
    } catch (error) {
      return {
        query: trimmed,
        atoms: space,
        error: (error as Error).message,
        mode,
        format: 'error',
        space: METTA_BELIEF_SPACE,
      };
    }
  };
};

/** Inspect the bounded MeTTa surface: engine health, spaces and operation availability. */
export function createMettaStatus(
  nar: () => NarLike | undefined,
  options: MettaSessionOptions = {}
): NonNullable<AgentKnowledgeOps['mettaStatus']> {
  const runtime = options.runtime ?? createMeTTa();
  return createMettaStatusOps(nar, runtime, createMettaState(runtime, options.ruleStore));
}

/** Browse NAR beliefs as a MeTTa space and evaluate bounded MeTTa expressions. */
export function createMettaBrowse(
  nar: () => NarLike | undefined,
  options: MettaSessionOptions = {}
): NonNullable<AgentKnowledgeOps['metta']> {
  const runtime = options.runtime ?? createMeTTa();
  return createMettaBrowseOps(nar, runtime, createMettaState(runtime, options.ruleStore));
}

/** One MeTTa runtime per backend, shared by status and browse operations. */
export function createMettaSession(nar: () => NarLike | undefined, options: MettaSessionOptions = {}): {
  browse: NonNullable<AgentKnowledgeOps['metta']>;
  status: NonNullable<AgentKnowledgeOps['mettaStatus']>;
} {
  const runtime = options.runtime ?? createMeTTa();
  const state = createMettaState(runtime, options.ruleStore);
  return {
    browse: createMettaBrowseOps(nar, runtime, state),
    status: createMettaStatusOps(nar, runtime, state),
  };
}
