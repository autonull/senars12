import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cachePath } from '@senars/config';
import type {
  CognitiveTaskDelegation,
  CognitiveTaskResult,
  DelegationPeer,
} from '@senars/cooperation/delegation';
import { createDelegation, handleDelegationMessage } from '@senars/cooperation/delegation';
import type { CortexSynthesizeRequest, PromptBuilder } from '@senars/cortex';
import { createCortexFromLM } from '@senars/cortex';
import { NAREngine } from '@senars/engine/NAREngine';
import { DEFAULT_CONSTITUTION_CLAUSES } from '@senars/governance/constitution';
import type { ToolFeedbackObserver } from '@senars/feedback';
import { DefaultToolFeedbackObserver } from '@senars/feedback';
import type { EpisodicMemory } from '@senars/memory/episodic';
import type { LMService } from '@senars/lm/lm-service';
import type { NAR } from '@senars/nar/core';
import { WSConnection } from '@senars/io/connections/ws';
import { SourceReputation } from '@senars/kernel/source-reputation';
import type { ThreadScope } from '@senars/kernel/thread-scope';
import { evaluateQuery } from '@senars/lm/system-one/head-ontology';
import { createSystemOneBudget } from '@senars/lm/system-one/types';
import { createLogStore, LogStoreEventLog } from '@senars/log';
import type { PersistableSessionManager } from '@senars/memory';
import { registerAgentTools } from '@senars/motor';
import { dispatchNarseseIntent, type NarseseIntent } from '@senars/nl/narsese-intent';
import { TrajectoryStore } from '@senars/rlfp/trajectory-store';
import { SOURCE_QUALITY_CONFIDENCE } from '@senars/schemas';
import { Truth } from '@senars/kernel/truth';
import { serializeTruth } from '@senars/terms/truth';
import { CoreToolRegistryAdapter } from '@senars/tools';
import type { Derivation } from '@senars/types';
import type { ConnectionConfig } from '@senars/types/transport';
import { deadline } from '@senars/util/async';
import { errMsg } from '@senars/util/error';
import { parseJsonOr } from '@senars/util/fs';
import { makeId } from '@senars/util/id';
import { createLogger, silentLogger } from '@senars/util/logger';
import { clamp } from '@senars/util/numeric';
import { WebSocket } from 'ws';
import { Agent } from './Agent';
import type { ChatOptions, ChatStreamEvent } from './chat';
import { createCompactionPromptBuilder } from './compaction';
import type { CreateAgentConfig } from './config';
import { recallEpisodes } from './recall';

const logger = createLogger({ scope: 'nar-agent', level: 'warn' });

/** How long a peer has to answer a delegated cognitive task before it is abandoned. */
const DELEGATION_TIMEOUT_MS = 30_000;

/** What a delegated exchange resolves with: a grounded answer or a named failure. */
export interface DelegationOutcome {
  truth?: Truth;
  confidence?: number;
  error?: string;
}

/** The socket surface the delegation exchange needs — the `ws` client satisfies it; tests fake it. */
export interface DelegationSocket {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  on(event: string, listener: (...args: any[]) => void): unknown;
  send(data: string): void;
  close(): void;
}

/**
 * One peer-delegation exchange over an already-opening socket: send the
 * delegation on open, apply the result to `nar` when it lands, settle with
 * the outcome (or the deadline). Extracted from `delegate` for hermetic
 * tests of the settle paths.
 */
export const delegateOverSocket = (
  ws: DelegationSocket,
  request: { taskId: string; taskType: string; term: string; callbackEndpoint: string },
  task: { term: string },
  nar: Pick<NAR, 'input' | 'run' | 'ask'> | undefined,
  timeoutMs: number = DELEGATION_TIMEOUT_MS
): Promise<DelegationOutcome> =>
  new Promise((resolve) => {
    // Settle exactly once, by whichever path wins: grounded result, named
    // failure, socket error, peer close, or the deadline. The old wiring
    // disarmed the deadline at message start (so a rejecting nar.input
    // floated unhandled and hung forever), disarmed-without-resolving on
    // close (a clean peer close hung forever), and re-applied derivations
    // on a repeat result message (S86 audit).
    let settled = false;
    let resultSeen = false;
    const settle = (outcome: DelegationOutcome, closeSocket = false): void => {
      if (settled) return;
      settled = true;
      disarmDeadline();
      if (closeSocket) ws.close();
      resolve(outcome);
    };
    const disarmDeadline = deadline(timeoutMs, () => {
      settle({ error: 'Delegation timeout' }, true);
    });
    ws.on('open', () => {
      try {
        const delegation = {
          type: 'cognitive-delegation',
          delegation: {
            taskId: request.taskId,
            taskType: request.taskType,
            narseseContext: request.term,
            callbackEndpoint: request.callbackEndpoint,
          },
        };
        ws.send(JSON.stringify(delegation));
      } catch (error) {
        settle({ error: `Delegation send failed: ${errMsg(error)}` });
      }
    });
    ws.on('message', async (data) => {
      if (settled) return;
      try {
        const outer = parseJsonOr<{ type?: string; result?: any; data?: unknown }>(
          data.toString(),
          {}
        );
        // WSConnection replies ride the {type:'message', data:'<json>'} envelope.
        const message =
          outer.type === 'message' && typeof outer.data === 'string'
            ? parseJsonOr<{ type?: string; result?: any }>(outer.data, {})
            : outer;
        if (message.type === 'cognitive-delegation-result' && message.result) {
          // A repeat result (even while the first is still being applied)
          // must not re-apply the same derivations.
          if (resultSeen) return;
          resultSeen = true;
          const result = message.result;
          if (result.success && result.resultNarsese?.length > 0) {
            if (nar) {
              for (const termStr of result.resultNarsese) {
                await nar.input(termStr, 'belief', Truth.create(1.0, 0.5));
              }
              await nar.run(3);
              const answer = await nar.ask(task.term);
              if (answer?.truth) {
                settle(
                  {
                    truth: answer.truth,
                    confidence: Truth.expectation(answer.truth),
                  },
                  true
                );
                return;
              }
            }
            settle({ truth: Truth.create(1.0, SOURCE_QUALITY_CONFIDENCE.PEER_AGENT) }, true);
          } else {
            settle({ error: result.error ?? 'Delegation failed' }, true);
          }
        }
      } catch (error) {
        settle({ error: `Delegation result failed: ${errMsg(error)}` }, true);
      }
    });
    ws.on('error', (err) => {
      settle({ error: `WebSocket error: ${err.message}` });
    });
    ws.on('close', () => {
      settle({ error: 'Delegation connection closed' });
    });
  });

/** Delegation peer that executes LM rules using the local NAR's LM service. */
class NARDelegationPeer implements DelegationPeer {
  constructor(private readonly nar: NAR) {}

  async executeTask(delegation: CognitiveTaskDelegation): Promise<CognitiveTaskResult> {
    const { taskId, taskType, narseseContext } = delegation;

    try {
      const processor = this.nar.getProcessor();
      const rule = processor.getModelRule(taskType);

      if (!rule) {
        return { taskId, resultNarsese: [], success: false, error: `Rule ${taskType} not found` };
      }

      if (taskType === 'lm-curiosity-question' && narseseContext.includes('?what')) {
        const answer = await this.nar.ask(narseseContext);
        if (answer?.answer) {
          return {
            taskId,
            resultNarsese: [answer.answer.toString()],
            success: true,
          };
        }
      }

      const { termParser } = await import('@senars/terms');
      const goalTerm = termParser.parse(narseseContext);

      const tasks = await rule.apply(goalTerm);

      if (tasks && tasks.length > 0) {
        const resultTerms = tasks.map((t) => t.term.toString());
        return {
          taskId,
          resultNarsese: resultTerms,
          success: true,
        };
      }

      return { taskId, resultNarsese: [], success: false, error: 'No candidates generated' };
    } catch (error) {
      return {
        taskId,
        resultNarsese: [],
        success: false,
        error: errMsg(error),
      };
    }
  }
}

export type { CreateAgentConfig };

interface NarAgentApi {
  chat(text: string, opts?: ChatOptions): AsyncGenerator<ChatStreamEvent, string>;

  believe(text: string): Promise<void>;

  recall(query?: string, limit?: number): Promise<Array<{ content: string; type?: string }>>;

  know(key: string, value: string): void;

  knowGet(key: string): string | undefined;

  knowList(): Array<{ key: string; value: string }>;

  setThrottle(n: number): void;

  getThrottle(): number;

  getNAR(): NAR | undefined;

  getEpisodicMemory(): EpisodicMemory | undefined;

  getRecentDerivations(): Derivation[];

  delegate(params: {
    target: string;
    task: { type: string; term: string };
    ruleId: string;
  }): Promise<{ truth?: Truth; confidence?: number; error?: string }>;

  start(): Promise<void>;

  stop(): Promise<void>;

  setMacroPipeline(phases: unknown[]): void;

  mount(transport: unknown): Promise<void>;
}

type ExtendedAgent = Agent & NarAgentApi;

/** Minimal agent API for bin layer consumers (excludes core internals). */
export type BinAgentApi = NarAgentApi;

/** Extended agent with NAR-specific methods. */
export type { ExtendedAgent };

type PromptReq = CortexSynthesizeRequest & { workingMemory: unknown[] };

const chainPromptBuilders = (builders: PromptBuilder[]): PromptBuilder | undefined =>
  builders.length === 0
    ? undefined
    : builders.length === 1
      ? builders[0]
      : {
          build: (req: PromptReq) =>
            builders
              .map((b) => b.build(req))
              .filter(Boolean)
              .join('\n'),
        };

const createPersonaPromptBuilder = (
  profile: NonNullable<CreateAgentConfig['profile']>
): PromptBuilder => ({
  build: (req: PromptReq) => {
    void req;
    return [
      'You are a cognitive agent with access to symbolic reasoning engines.',
      `Your name is ${profile.name ?? 'SeNARS'}.`,
      profile.personality ? `Personality: ${profile.personality}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  },
});

const createSkillsPromptBuilder = (
  skills: NonNullable<CreateAgentConfig['skills']>
): PromptBuilder => ({
  build: (req: PromptReq) => {
    void req;
    const blocks = skills
      .filter((s) => s.enabled !== false)
      .map(
        (s) => `## Skill: ${s.id}${s.description ? ` — ${s.description}` : ''}\n${s.instructions}`
      );
    return blocksToPrompt('Available skills (apply when relevant):', blocks);
  },
});

const blocksToPrompt = (header: string, blocks: string[]): string =>
  blocks.length > 0 ? [header, ...blocks].join('\n\n') : '';

/** Helper to assign multiple methods to an object concisely. */
const assignMethods = <T extends object>(target: T, methods: Record<string, unknown>): void => {
  for (const [key, value] of Object.entries(methods)) {
    (target as Record<string, unknown>)[key] = value;
  }
};

function extendAgent(
  agent: Agent,
  config: CreateAgentConfig,
  narInstance: NAR,
  narEngine: NAREngine
): ExtendedAgent {
  let throttle = config.throttle ?? 0;

  const know = new Map<string, string>();

  // Define all extension methods in a single object for cleaner assignment
  const extensions = {
    know: (key: string, value: string) => void know.set(key, value),
    knowGet: (key: string) => know.get(key),
    knowList: () => Array.from(know.entries()).map(([key, value]) => ({ key, value })),
    believe: async (text: string) => {
      await narInstance.believe(text);
    },
    recall: (query?: string, limit?: number) => recallEpisodes(config as any, query, limit),
    setThrottle: (n: number) => {
      throttle = clamp(n, 0, 100);
    },
    getThrottle: () => throttle,
    getNAR: () => narEngine?.nar,
    getEpisodicMemory: () => config.episodicMemory,
    delegate: async (params: {
      target: string;
      task: { type: string; term: string };
      ruleId: string;
    }): Promise<DelegationOutcome> => {
      const { target, task, ruleId } = params;
      const url = new URL(target);
      const host = url.hostname;
      const port = parseInt(url.port) || 8765;
      const wsUrl = `ws://${host}:${port}`;
      const ws = new WebSocket(wsUrl);
      return delegateOverSocket(
        ws,
        { taskId: makeId(), taskType: ruleId, term: task.term, callbackEndpoint: wsUrl },
        task,
        narEngine?.nar
      );
    },
  };

  assignMethods(agent, extensions);

  return agent as ExtendedAgent;
}

/**
 * Create a cognitive agent with the given configuration.
 * This is the main factory function for creating NAR-backed agents.
 */
export async function createAgent(config: CreateAgentConfig = {}): Promise<ExtendedAgent> {
  let log: LogStoreEventLog;
  let logStore: any;
  let logDir: string;
  if (config.persistence) {
    logDir = config.persistence.path;
    logStore = createLogStore({ dir: logDir });
  } else {
    logDir = mkdtempSync(join(tmpdir(), 'senars-agent-log-'));
    logStore = createLogStore({ dir: logDir });
  }
  await logStore.open();
  log = new LogStoreEventLog(logStore);

  const feedbackObserver = new DefaultToolFeedbackObserver();

  const personaBuilder = config.profile ? createPersonaPromptBuilder(config.profile) : undefined;
  const compactionBuilder = config.lmService
    ? createCompactionPromptBuilder(config.lmService, config.conversation)
    : undefined;
  const skillsBuilder = config.skills?.length
    ? createSkillsPromptBuilder(config.skills)
    : undefined;
  const promptBuilder = chainPromptBuilders(
    [config.promptBuilder, personaBuilder, skillsBuilder, compactionBuilder].filter(
      (b): b is NonNullable<typeof b> => Boolean(b)
    )
  );

  const cortex = config.lmService ? createCortexFromLM(config.lmService, promptBuilder) : undefined;

  const pinStore = new Map<string, string>();
  const metta = config.metta;

  let narInstance = config.nar;
  if (!narInstance) {
    const { NAR } = await import('@senars/nar/core');
    const { DEFAULT_CONFIG } = await import('@senars/types/index');
    narInstance = new NAR({
      ...DEFAULT_CONFIG,
      feedbackObserver,
      metta,
      logStore,
      constitution: config.constitution ?? DEFAULT_CONSTITUTION_CLAUSES,
    });
  } else if (config.constitution) {
    narInstance.setConstitutionNarsese(config.constitution);
  }

  // Standing observer (TODO16 §1.3/P5, C55 remainder): tool outcomes are
  // standing evidence — every recorded call also revises the source
  // reputation of `tool:<name>` (looked up dynamically so a later
  // composition-root attachment wins). A default reputation attaches
  // here so stage-5 standing + effect outcomes always have a home.
  if (!narInstance.getSourceReputation?.()) {
    narInstance.setSourceReputation(
      new SourceReputation({ path: cachePath('parameters', 'source-reputation') })
    );
  }
  const recordCall = feedbackObserver.recordCall.bind(feedbackObserver);
  feedbackObserver.recordCall = (name, result, duration) => {
    recordCall(name, result, duration);
    narInstance
      .getSourceReputation?.()
      ?.record(`tool:${name}`, result.success ? 'confirmed' : 'contradicted');
  };

  const groundednessGate = narInstance.getSystemOneGroundednessGate();
  const rawTraceGrader = narInstance.getSystemOneTraceGrader();

  let traceGrader = rawTraceGrader;
  if (rawTraceGrader) {
    const trajectoryStore = new TrajectoryStore(config.trajectoryStorePath);
    await trajectoryStore.load();
    traceGrader = async (trace) => {
      const result = (await rawTraceGrader(trace)) as {
        groundedness?: { score: number; abstained: boolean };
        risks: { command: string; score: number; abstained: boolean }[];
      };
      await trajectoryStore.recordCycle({
        correlationId: trace.correlationId,
        timestamp: Date.now(),
        steps: [
          { timestamp: Date.now(), type: 'narrative', data: trace.narration },
          ...trace.toolCalls.map((c: { command: string; success: boolean }) => ({
            timestamp: Date.now(),
            type: 'tool_call',
            data: { name: c.command, success: c.success },
          })),
        ],
        grades: { groundedness: result.groundedness, risks: result.risks, egress: trace.egress },
      });
      const pair = trajectoryStore.pairForPreference();
      const rlfp = narInstance.getRLFP();
      if (pair && pair.preference !== 'SKIP' && rlfp) {
        const preferred = pair.preference === 'A' ? pair.trajectoryA : pair.trajectoryB;
        const rejected = pair.preference === 'A' ? pair.trajectoryB : pair.trajectoryA;
        const narrationOf = (c: { steps: { type: string; data?: unknown }[] }) =>
          (c.steps.find((s) => s.type === 'narrative')?.data as string | undefined) ?? '';
        const preferredNarration = narrationOf(preferred);
        const rejectedNarration = narrationOf(rejected);
        if (preferredNarration && rejectedNarration) {
          rlfp.addPreference(preferredNarration, rejectedNarration);
        }
      }
      return result;
    };
  }

  const agent = new Agent({
    log,
    cortex,
    commandParser: metta && ((text: string) => metta.parseCommands(text)),
    builtinTools: true,
    episodicMemory: config.episodicMemory,
    mettaExecutor: metta && ((expr: string) => metta.query(expr)),
    pinStore: {
      pin: (key: string, value: string) => void pinStore.set(key, value),
      unpin: (key?: string) => {
        if (key) pinStore.delete(key);
        else pinStore.clear();
      },
      recallAll: () => new Map(pinStore),
    },
    sessionManager: config.sessionManager,
    feedbackObserver,
    groundednessGate,
    traceGrader,
    narrateTier: config.profile?.narrateTier,
    consolidateLearning: (options) => narInstance.consolidateLearning(options),
    consolidation: config.consolidation,
    threadScope: config.threadScope,
    macroPipeline: config.macroPipeline,
    capabilities: {
      drives: !!narInstance.getConfig().driveMetaGoals,
      rlfp: !!narInstance.getRLFP(),
      selfReasoning: !!narInstance.getSelfAnalyzer(),
      autonomyLoop: narInstance.isAutonomyEnabled(),
    },
  });

  const narEngine = new NAREngine(narInstance, agent.emitCognitive.bind(agent));
  if (config.engines?.nar !== false) agent.registerEngine('nar', narEngine);

  await agent.start();

  if (config.transport?.ws) {
    const isServer = config.transport.ws.port != null;
    const wsConfig: ConnectionConfig = {
      id: `ws-${makeId()}`,
      enabled: true,
      type: 'websocket',
      config: {
        name: isServer ? 'Agent WS Server' : 'Agent WS Client',
        host: config.transport.ws.host ?? 'localhost',
        port: config.transport.ws.port ?? 8765,
      },
    };
    const wsLogger = createLogger({ scope: 'agent:ws' });
    const ws = new WSConnection(wsConfig, { emit: () => undefined, logger: wsLogger } as any);
    await agent.mount(ws);
    await ws.connect();
  }

  // Wrap agent.stop to close logStore and clean up temp directory
  const originalStop = agent.stop.bind(agent);
  const isTempDir = !config.persistence;
  agent.stop = async () => {
    await originalStop();
    await logStore.close();
    if (isTempDir) {
      await rm(logDir, { recursive: true, force: true }).catch(() => {});
    }
  };

  return extendAgent(agent, config, narInstance, narEngine);
}
