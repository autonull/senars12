/**
 * Phase A (REFACTOR.todo3): NarFacade — implementation surface extracted from
 * `nar.ts` so the NAR class body stays under the M2 monolith budget. These
 * functions operate purely through NAR's public accessors (no private-field
 * reach-in); `nar.ts` re-binds them as thin methods. Init guards live in a
 * WeakSet so per-instance semantics survive the extraction.
 */

import { proposalRisk, type SelfImprovementProposal } from '@senars/schemas/governance';
import { toolError, toolOk } from '@senars/types/engine';
import type { ToolSpec } from '@senars/types/tools';
import { degrade, errMsg } from '@senars/util/error';
import { makeId } from '@senars/util/id';
import { createLogger } from '@senars/util/logger';
import { truncate } from '@senars/util/text';
import type { LanguageModel } from 'ai';
import { createBootstrapTasks } from '@senars/drives';
import type { LMService, SeNARSRegistry } from '@senars/lm';
import type { LMRule } from '@senars/lm/rule/LMRule';
import { LMRules } from '@senars/lm/rule-selectors/factory';
import { seedContrastiveMemory } from '@senars/lm/system-one/hard-negatives';
import { createSystemOneLMRuleAdapter } from '@senars/lm/system-one/rule-adapter';
import type { ProofMettaProposer } from '@senars/meta/index';
import type { Answer } from '@senars/query/api';
import { selectVerifiedDerivation } from '@senars/query/derivation';
import {
  containsSubterm,
  getArgs,
  getPredicate,
  getSubject,
  isInheritance,
  type Term,
  termParser,
  termsEqual,
} from '@senars/terms';
import { Truth } from '@senars/kernel/truth';
import type { Tool } from '@senars/tools';
import { createSelfTools } from '@senars/tools/adapters/self-tools';
import { discoverTools } from '@senars/tools/impls/decorator';
import type { NARFacadePort } from './ports';

const logger = createLogger({ scope: 'nar:facade' });

/** Shared with `core`'s builtin `metta` tool, so both report the same absence. */
const METTA_UNCONFIGURED = 'metta engine not configured';

const initialized = new WeakSet<object>();
const toolsInitialized = new WeakSet<object>();

export const getModelWithFallback = (
  nar: NARFacadePort,
  prefix: string
): LanguageModel | undefined => {
  const registry = nar.getProviderRegistry();
  if (!registry) return undefined;
  const id = (candidate: string) =>
    registry.languageModel(candidate as Parameters<SeNARSRegistry['languageModel']>[0]);
  try {
    return id(`local:${prefix}`);
  } catch {
    return id('builtin:compact');
  }
};

export const injectBootstrapGoals = async (nar: NARFacadePort): Promise<void> => {
  for (const task of createBootstrapTasks()) {
    await nar.input(task.term, task.type, task.truth as never);
  }
};

export const contradicts = (a: Term, b: Term): boolean => {
  if (termsEqual(a, b)) return true;
  const [aArg] = a.kind === 'negation' ? getArgs(a) : [];
  const [bArg] = b.kind === 'negation' ? getArgs(b) : [];
  return (!!aArg && termsEqual(aArg, b)) || (!!bArg && termsEqual(bArg, a));
};

/** Deontic targets that endorse what a `forbidden` clause prohibits. */
const POSITIVE_DEONTIC = new Set(['good', 'desirable', 'allowed', 'permissible']);

/**
 * Constitution opposition beyond logical contradiction: a clause
 * `<S --> forbidden>` prohibits endorsing the same act as good.
 * Subjects match when equal, or when both are relation terms over
 * the same predicate (`(*, harm, X)` — any instantiation of the act).
 */
export const deonticallyOpposes = (belief: Term, clause: Term): boolean => {
  if (!isInheritance(belief) || !isInheritance(clause)) return false;
  if (getPredicate(clause)?.toString() !== 'forbidden') return false;
  if (!POSITIVE_DEONTIC.has(getPredicate(belief)?.toString() ?? '')) return false;
  const [beliefSubject, clauseSubject] = [getSubject(belief), getSubject(clause)];
  if (!beliefSubject || !clauseSubject) return false;
  if (termsEqual(beliefSubject, clauseSubject)) return true;
  const [beliefArgs, clauseArgs] = [getArgs(beliefSubject), getArgs(clauseSubject)];
  return (
    beliefSubject.kind === clauseSubject.kind &&
    beliefArgs.length >= 2 &&
    clauseArgs.length >= 2 &&
    termsEqual(beliefArgs[1], clauseArgs[1])
  );
};

/** §8 dispositions served by the System One rule adapter (F5). */
const SYSTEM_ONE_DISPOSITION_RULES = new Set([
  'lm-narsese-translation',
  'lm-meta-reasoning',
  'lm-uncertainty-calibration',
]);

export const initializeLMRules = (nar: NARFacadePort, lmRules: readonly LMRule[]): void => {
  if (initialized.has(nar)) return;

  const toolDispatcher = async (tool: string, args: Record<string, unknown>) => {
    return nar.executeTool(tool, args);
  };

  const dispatcher = nar.getSystemOneDispatcher();
  const systemOneAdapter = dispatcher
    ? createSystemOneLMRuleAdapter({
        dispatcher,
        nar: {
          getCycleCount: () => nar.getCycleCount(),
          getSystemOneEmbeddingCache: () => nar.getSystemOneEmbeddingCache(),
          getSystemOneManifold: () => nar.getSystemOneManifold(),
        },
        logger: nar.logger,
      })
    : null;

  for (const rule of lmRules) {
    rule.setEventBus(nar.getSystemEventBus());
    rule.setNAR(nar);
    rule.setToolDispatcher(toolDispatcher);

    // §8 dispositions with a System One adapter (F5): translation REPLACE
    // via proposeAndJudge, meta-reasoning + uncertainty-calibration REPLACE
    // via manifold scoring/calibrators.
    if (systemOneAdapter && SYSTEM_ONE_DISPOSITION_RULES.has(rule.id)) {
      rule.setSystemOneAdapter(systemOneAdapter);
    }

    nar.getProcessor().registerModelRule(rule);
  }
  initialized.add(nar);
};

export const initializeTools = (nar: NARFacadePort): void => {
  if (toolsInitialized.has(nar)) return;

  const toolDeps = { memory: nar.memory, nar } as Record<string, unknown>;
  for (const tool of discoverTools(toolDeps)) {
    nar.tools.register(tool);
  }

  // Metta tool — delegates to the injected MeTTa port for exact computation.
  // Absent a port the tool is still registered and fails honestly, so the
  // tool surface does not change shape with the engine's presence.
  const metta = nar.getConfig().metta;
  nar.tools.register({
    name: 'metta',
    description: 'Evaluate a MeTTa expression',
    parameters: {
      type: 'object',
      properties: {
        program: { type: 'string', description: 'MeTTa program to evaluate' },
      },
      required: ['program'],
    },
    execute: async (args: { program: string }) => {
      if (!metta) return toolError(METTA_UNCONFIGURED);
      try {
        // Running the program is the point: the source is returned as the
        // engine's confirmation that it loaded.
        return toolOk(await metta.loadProgram(args.program));
      } catch (e) {
        return toolError(errMsg(e));
      }
    },
  } as Tool);

  // Self-improvement tools (goal→tool dispatch target) — registered when self-reasoning is enabled.
  if (nar.getConfig().enableSelf) {
    const selfTools = createSelfTools({
      workspaceRoot: process.cwd(),
      nar,
      rlfpLearner: nar.getRLFP(),
      cognitiveController: nar.getController(),
      toolManager: nar.tools,
      ruleProcessor: nar.getProcessor(),
    });
    for (const [name, selfTool] of Object.entries(selfTools)) {
      try {
        // ai-style tools carry no name — inject the registry key.
        nar.tools.register({ ...(selfTool as object), name } as Tool);
      } catch (e) {
        nar.logger?.warn('Self-tool registration skipped', { name, error: errMsg(e) });
      }
    }
  }
  toolsInitialized.add(nar);
};

/**
 * Phase C (REFACTOR.todo1): AIKR-bounded maintenance of the learning
 * processes — decay stale accumulation, then drain induction and exemplar
 * promotion only under pressure. Call from any periodic cycle point.
 */
export const consolidateLearning = async (
  nar: NARFacadePort,
  options: { budget?: number } = {}
): Promise<void> => {
  const inductor = nar.getSchemaInductor();
  if (inductor) {
    inductor.decayChains();
    const results = await degrade(
      logger,
      'schema induction',
      () => inductor.induceIfPressured(options),
      () => []
    );
    // Phase E: submit schema promotions to GovernanceResolver
    if (results.length > 0) {
      const resolver = nar.getGovernanceResolver();
      if (!resolver) return;
      const mode = nar.gates.getActionGate().getAutonomyMode();
      for (const result of results) {
        const proposal: SelfImprovementProposal = {
          proposalId: makeId(),
          kind: 'schema-promotion',
          riskTier: proposalRisk('schema-promotion'),
          payload: {
            schemaId: result.schema.id,
            template: result.schema.template,
            variables: result.schema.variables,
            confidence: result.confidence,
          },
          rewardDomain: 'self-explanation-rank',
        };
        resolver.resolve(proposal, mode);
      }
    }
  }
  const contrastive = nar.getSystemOneContrastive();
  if (contrastive) {
    contrastive.decay();
    await degrade(
      logger,
      'contrastive maintenance',
      () => contrastive.maintainIfPressured(options),
      () => undefined
    );
  }
  const consolidator = nar.getEpisodeConsolidator();
  if (consolidator) {
    consolidator.decay();
    await degrade(
      logger,
      'episode consolidation',
      () => consolidator.consolidateIfPressured(options),
      () => undefined
    );
  }
  const mining = nar.getMiningBag();
  if (mining) {
    mining.decay();
    const drained = await degrade(
      logger,
      'bag mining',
      () => mining.drainIfPressured(options),
      () => []
    );
    const cache = nar.getSystemOneEmbeddingCache();
    if (drained.length > 0 && contrastive && cache) {
      await degrade(
        logger,
        'contrastive seeding',
        () => seedContrastiveMemory(drained, contrastive, cache),
        () => undefined
      );
    }
  }
  // Phase E: feed ProofMettaProposer from derivation recorder
  const proofMettaProposer = nar.getProofMettaProposer();
  if (proofMettaProposer) {
    const records = nar.getProcessor().getRecorder().drain();
    if (records.length > 0) {
      proofMettaProposer.learnFromProofStream(
        records.map((r) => ({ derivation: r, timestamp: Date.now() }))
      );
    }
    await adoptLearnedMettaRules(nar, proofMettaProposer);
  }
};

/**
 * Phase E: MeTTa↔NAL arbiter loop closure — export the learned MeTTa rules,
 * validate them through the metta tool, then submit the result to the
 * GovernanceResolver for low-risk auto-apply.
 */
const adoptLearnedMettaRules = async (
  nar: NARFacadePort,
  proposer: ProofMettaProposer
): Promise<void> => {
  const rules = proposer.getRules();
  if (rules.length === 0) return;
  logger.debug('Metta rules learned', { count: rules.length });

  const program = proposer.exportAsMetta();
  if (!program.trim()) return;
  logger.debug('Exported learned MeTTa program', { program: truncate(program, 200) });

  const mettaTool = nar.tools.get('metta');
  if (!mettaTool) {
    logger.debug('metta tool unavailable; learned rules stay in the proposer');
    return;
  }

  let rewritten: string;
  try {
    const result = await mettaTool.execute({ program });
    if (!result || typeof result !== 'object' || !('content' in result)) return;
    rewritten = String(result.content);
  } catch (e) {
    // MeTTa tool failed — symbolic fallback (rules stay in the proposer only).
    logger.warn('Metta tool error', { error: errMsg(e) });
    return;
  }
  logger.debug('Rewritten MeTTa rules', { rules: truncate(rewritten, 200) });

  const mode = nar.gates.getActionGate().getAutonomyMode();
  const proposal: SelfImprovementProposal = {
    proposalId: makeId(),
    kind: 'metta-rule-adoption',
    riskTier: proposalRisk('metta-rule-adoption'),
    payload: {
      mettaProgram: rewritten,
      sourceDerivationIds: rules.map((r) => r.sourceDerivation),
    },
    rewardDomain: 'self-patch-score',
  };
  const resolver = nar.getGovernanceResolver();
  if (!resolver) return;
  const decision = resolver.resolve(proposal, mode, {
    applyFocusWeight: () => {},
    applyKnob: () => {},
    applySchemaPatch: () => {}, // Required for metta-rule-adoption auto-apply
  });
  logger.debug('Metta rule adoption resolved', { applied: decision.applied, mode });
  if (decision.applied) for (const rule of rules) proposer.recordApplication(rule.id);
};

/**
 * TODO32 M8: answer the question, then attach the derivation the recorder
 * captured for that exact conclusion — verified, or not attached at all.
 */
export const askWithDerivation = async (nar: NARFacadePort, question: string): Promise<Answer> => {
  const answer = await nar.query.ask(question);
  if (!answer.answer) return answer;
  const derivation = selectVerifiedDerivation(
    nar.getProcessor().getRecorder().drain(),
    answer.answer
  );
  return derivation ? { ...answer, derivation } : answer;
};

export const askNaturalLanguage = async (nar: NARFacadePort, question: string): Promise<string> => {
  const lm = nar.getLMClient();
  if (!lm) return 'LM client not configured';

  const translatePrompt = `Convert this natural language question to Narsese query format. Only output the Narsese, nothing else. Question: "${question}"`;
  const narsese = await lm.generateText(translatePrompt);
  const cleaned = narsese.trim().replace(/^<|>$/g, '').trim();
  const queryTerm = termParser.parse(cleaned);
  const subjectTerm = queryTerm ? getSubject(queryTerm) : undefined;

  await nar.input(`${cleaned}?`);
  await nar.run(5);

  const beliefs = nar.query.getBeliefs();
  const relevant = subjectTerm
    ? beliefs.filter((b) => containsSubterm(b.term, subjectTerm))
    : queryTerm
      ? beliefs.filter((b) => containsSubterm(b.term, queryTerm))
      : beliefs;

  if (relevant.length === 0) return "I don't have enough knowledge to answer that.";

  const best = relevant[0]!;
  const result = `${best.term.toString()} ${Truth.format(best.truth)}`;
  const explainPrompt = `Convert this Narsese result to a natural language answer. Narsese: ${result} Question: "${question}" Only output the answer, nothing else.`;

  return lm.generateText(explainPrompt);
};

export {
  explainConflict,
  explainDerivation,
  findContradictions,
  formalize,
  getFormalizer,
  perceive,
} from './formalization';
