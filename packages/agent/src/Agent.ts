import type { EventUnsubscribe } from '@senars/events';
import { Signal } from '@senars/events/signal';
import type { TraceGrader } from '@senars/types/cognitive';
import type { EpisodicMemory } from '@senars/types/episodic-memory';
import type { LMTask } from '@senars/types/llm';
import { incrementCount, mapToRecord } from '@senars/util/collections';
import { errMsg } from '@senars/util/error';
import { generateId, makeId } from '@senars/util/id';
import { createLogger } from '@senars/util/logger';
import { appendTextDelta } from '@senars/util/text';
import type { LLMCortex } from '@senars/cortex/LLMCortex';
import type { CognitiveStimulus, Derivation, Engine } from '@senars/engine/Engine';
import { invokeEngineHook, sweepEngines } from '@senars/engine/sweep';
import { SenarsError } from '@senars/errors/senars-error';
import type { EventLog } from '@senars/log/index';
import { LogStoreEventLog } from '@senars/log/index';
import { MemoryService } from '@senars/memory/index';
import { type PersistableSessionManager, RECALL_WINDOW } from '@senars/memory/types';
import { registerBuiltinTools } from '@senars/motor/builtin-tools';
import { ToolRegistry } from '@senars/motor/ToolRegistry';
import type { AgentCapabilities } from '@senars/protocol/index';
import { NAR_ORIGIN } from '@senars/schemas/event-base';
import { type CognitiveEvent, isDurableEvent, mintCognitiveEvent } from '@senars/schemas/index';
import { ApprovalService } from './ApprovalService';
import type { ChatOptions, ChatStreamEvent } from './chat';
import { PolicyEngine } from './PolicyEngine';
import { type CycleHost, runCycle, runCycleStream } from './phases';
import type { MacroPhase } from './pipeline';
import type { Connection } from './Transport';
import type {
  AgentOptions,
  CorrelationScopeStore,
  HealthStatus,
  ParsedCommand,
  SkillDefinition,
} from './types';

export type {
  AgentOptions,
  HealthStatus,
  ParsedCommand,
  ResolvedAgentOptions,
  SkillDefinition,
} from './types';

const logger = createLogger({ scope: 'agent', level: 'warn' });

export class Agent {
  readonly id: string;
  readonly log: EventLog;
  readonly memory: MemoryService;
  readonly engines: Map<string, Engine> = new Map();
  readonly policy: PolicyEngine;
  readonly motor: ToolRegistry;
  readonly approval: ApprovalService;
  readonly cortex?: LLMCortex;
  readonly episodicMemory?: EpisodicMemory;
  readonly sessionManager?: PersistableSessionManager;
  readonly threadScope?: CorrelationScopeStore;

  readonly #cognitive = new Signal<CognitiveEvent>();
  #transports = new Map<string, Connection>();
  #transportHandlers = new Map<string, (msg: { text: string }) => Promise<void>>();
  #skills = new Map<string, SkillDefinition>();
  #commandParser?: (text: string) => ParsedCommand[];
  #groundednessGate?: (
    narration: string,
    correlationId: string
  ) => Promise<boolean | { grounded: boolean; score?: number }>;
  #traceGrader?: TraceGrader;
  #narrateTier?: LMTask;
  #macroPipeline?: MacroPhase[];
  #consolidateLearning?: (options: { budget?: number }) => Promise<void>;
  #consolidation?: { enabled?: boolean; budget?: number };
  #started = false;
  #cycleCount = 0;
  #engineErrors = new Map<string, number>();
  #engineErrorCount = 0;
  #lastCycleTime = 0;
  #lastResponse = '';
  #host?: CycleHost;
  #durableTail: Promise<unknown> = Promise.resolve();
  readonly #capabilities: Partial<AgentCapabilities['supports']>;

  constructor(opts: AgentOptions = {}) {
    this.id = opts.id ?? generateId('agent');
    if (opts.log) {
      this.log = opts.log;
    } else if (opts.logStore) {
      this.log = new LogStoreEventLog(opts.logStore);
    } else {
      throw new SenarsError(
        'Either log or logStore must be provided in AgentOptions',
        'VALIDATION_ERROR'
      );
    }
    this.memory = new MemoryService();
    this.policy = new PolicyEngine();
    this.motor = new ToolRegistry(opts.feedbackObserver);
    this.cortex = opts.cortex;
    this.episodicMemory = opts.episodicMemory;
    this.sessionManager = opts.sessionManager;
    this.#commandParser = opts.commandParser;
    this.#groundednessGate = opts.groundednessGate;
    this.#traceGrader = opts.traceGrader;
    this.#narrateTier = opts.narrateTier;
    this.#macroPipeline = opts.macroPipeline;
    this.#consolidateLearning = opts.consolidateLearning;
    this.#consolidation = opts.consolidation;
    this.threadScope = opts.threadScope;
    this.#capabilities = opts.capabilities ?? {};

    this.memory.connectLog(this.log);
    this.memory.connectEngines(this.engines);
    this.memory.connectMotor(this.motor);

    const approvalService = new ApprovalService();
    this.approval = approvalService;

    if (opts.builtinTools !== false) {
      registerBuiltinTools(this.motor, approvalService, {
        episodic: this.episodicMemory,
        metta: opts.mettaExecutor,
        pins: opts.pinStore,
      });
    }
  }

  registerEngine(id: string, engine: Engine): void {
    this.engines.set(id, engine);
    this.memory.connectEngines(this.engines);
  }

  async cycle(stimulus: CognitiveStimulus): Promise<string> {
    this.#cycleCount++;
    this.#lastCycleTime = Date.now();
    return runCycle(this.#cycleHost(), stimulus);
  }

  submit(input: string, correlationId: string): void {
    this.#emitCognitive(
      mintCognitiveEvent('input.user', {
        engine: NAR_ORIGIN,
        correlationId,
        payload: { text: input, source: 'transport' },
      })
    );
  }

  mount(transport: Connection): void {
    const handler = async (message: { text: string }) => {
      // Peer delegation (§1.11): a `cognitive-delegation` envelope is a task
      // for this agent's NAR, answered on the same transport — never chat.
      if (await this.answerDelegation(message, transport)) return;
      const correlationId = makeId();
      this.submit(message.text, correlationId);
    };
    transport.onMessage(handler);
    this.#transportHandlers.set(transport.id, handler);
    this.#transports.set(transport.id, transport);
  }

  /**
   * Answer a peer delegation envelope if `message` is one. The requesting
   * agent caps what it accepts at the PEER_AGENT ceiling on its side; here we
   * simply answer from local memory (the sandboxed-admission leg is the
   * requester's judge, §1.2). Returns false when the message is not a delegation.
   */
  private async answerDelegation(
    message: { text: string },
    transport: Connection
  ): Promise<boolean> {
    let parsed: { type?: string; delegation?: { narseseContext?: string } };
    try {
      parsed = JSON.parse(message.text) as typeof parsed;
    } catch {
      return false;
    }
    if (parsed?.type !== 'cognitive-delegation' || !parsed.delegation?.narseseContext) {
      return false;
    }
    const reply = async (result: Record<string, unknown>): Promise<void> => {
      // `sender` is the requesting client id on WS transports (source is the connection id).
      const target = (message as { sender?: string }).sender ?? 'broadcast';
      await transport.send(target, JSON.stringify({ type: 'cognitive-delegation-result', result }));
    };
    const nar = (this as { getNAR?: () => unknown }).getNAR?.() as
      | {
          ask?: (
            term: string
          ) => Promise<
            | { answer?: string; term?: { toString(): string }; truth: { f: number; c: number } }
            | undefined
          >;
        }
      | undefined;
    if (!nar?.ask) {
      await reply({ success: false, error: 'no nar' });
      return true;
    }
    try {
      const answer = await nar.ask(parsed.delegation.narseseContext);
      const answeredTerm = answer?.answer ?? answer?.term?.toString();
      if (!answer || !answeredTerm) {
        await reply({ success: false, error: 'no answer' });
        return true;
      }
      await reply({
        success: true,
        resultNarsese: [`${answeredTerm}. %${answer.truth.f};${answer.truth.c}%`],
      });
    } catch (error) {
      await reply({ success: false, error: error instanceof Error ? error.message : String(error) });
    }
    return true;
  }

  unmount(idOrTransport: string | Connection): void {
    const id = typeof idOrTransport === 'string' ? idOrTransport : idOrTransport.id;
    const transport = this.#transports.get(id);
    if (!transport) return;
    const handler = this.#transportHandlers.get(id);
    if (handler) {
      transport.removeMessageHandler(handler);
      this.#transportHandlers.delete(id);
    }
    this.#transports.delete(id);
  }

  on(_event: string | '*', handler: (e: CognitiveEvent) => void): EventUnsubscribe {
    return this.#cognitive.on(handler);
  }

  /**
   * Live-tail the durable log (C55): replay-then-stream over the persisted
   * event families. This is the one subscription mechanism for durable
   * state; `on()` above remains notification-only (ephemeral, never state).
   */
  subscribeLog(options?: {
    filter?: (event: CognitiveEvent) => boolean;
    fromId?: string;
    types?: string[];
  }): AsyncIterable<CognitiveEvent> {
    return this.log.subscribe(options);
  }

  off(_event: string | '*', handler: (e: CognitiveEvent) => void): void {
    this.#cognitive.off(handler);
  }

  emitCognitive(event: CognitiveEvent): void {
    this.#emitCognitive(event);
  }

  registerSkill(name: string, def: { execute(...args: unknown[]): unknown }): void {
    this.#skills.set(name, { name, ...def });
  }

  capabilities(): AgentCapabilities {
    return {
      engine: 'nar',
      supports: {
        chat: true,
        beliefs: true,
        drives: false,
        skills: true,
        ltm: true,
        rlfp: false,
        selfReasoning: false,
        autonomyLoop: false,
        ...this.#capabilities,
      },
    };
  }

  health(): HealthStatus {
    const byEngine = mapToRecord(this.#engineErrors);
    return {
      status: this.#started ? 'healthy' : 'stuck',
      lastCycle: this.#lastCycleTime,
      cycleCount: this.#cycleCount,
      errorRate: this.#cycleCount ? this.#engineErrorCount / this.#cycleCount : 0,
      byEngine,
    };
  }

  /** Per-engine fault tally for `health()`; a cycle with no faults reports zero. */
  onEngineError(engineId: string): void {
    this.#engineErrorCount++;
    incrementCount(this.#engineErrors, engineId);
  }

  async start(): Promise<void> {
    if (this.#started) return;
    this.#started = true;
    await sweepEngines(this.engines, (engine) => invokeEngineHook(engine, 'initialize'));
    await this.memory.load();
    await this.sessionManager?.restore();
  }

  async stop(): Promise<void> {
    if (!this.#started) return;
    this.#started = false;
    await this.flushDurable();
    await this.sessionManager?.snapshot();
    await this.memory.persist();
    for (const [id, transport] of this.#transports) {
      this.unmount(id);
      await transport.disconnect('agent stopping');
    }
    await sweepEngines(this.engines, (engine) => invokeEngineHook(engine, 'shutdown'));
    await this.log.close();
  }

  async *chat(input: string, opts?: ChatOptions): AsyncGenerator<ChatStreamEvent, string> {
    const correlationId = makeId();
    const stimulus: CognitiveStimulus = {
      text: input,
      source: 'chat',
      timestamp: Date.now(),
      correlationId,
    };
    if (opts?.signal?.aborted) {
      yield { kind: 'aborted' };
      return '';
    }

    let finalText = '';
    for await (const evt of runCycleStream(this.#cycleHost(), stimulus, opts)) {
      yield evt;
      finalText = appendTextDelta(finalText, evt);
    }
    if (!finalText) {
      finalText = `[agent] ${input}`;
      yield { kind: 'text-delta', text: finalText };
    }
    yield { kind: 'finish', text: finalText };
    return finalText;
  }

  getRecentDerivations(): Derivation[] {
    return this.memory
      .recent(RECALL_WINDOW)
      .filter((e) => e.type === 'derivation')
      .map((e) => e.payload as Derivation);
  }

  /**
   * The cycle's view of this agent, built once.
   *
   * Every field is `readonly` or read through a closure over `this`, so the record
   * stays correct for the agent's lifetime — and it was previously rebuilt as a
   * twenty-field object with five fresh closures on *every* cycle and every chat
   * turn, two of which are the hottest entry points in the package. The one field
   * a caller can replace afterwards is `macroPipeline`, so that setter drops it.
   */
  #cycleHost(): CycleHost {
    this.#host ??= {
      log: this.log,
      memory: this.memory,
      engines: this.engines,
      policy: this.policy,
      motor: this.motor,
      cortex: this.cortex,
      episodicMemory: this.episodicMemory,
      commandParser: this.#commandParser,
      groundednessGate: this.#groundednessGate,
      traceGrader: this.#traceGrader,
      narrateTier: this.#narrateTier,
      macroPipeline: this.#macroPipeline,
      consolidateLearning: this.#consolidateLearning,
      consolidation: this.#consolidation,
      threadScope: this.threadScope,
      emit: (e) => this.#emitCognitive(e),
      onEngineError: (engineId) => this.onEngineError(engineId),
      getLastResponse: () => this.#lastResponse,
      setLastResponse: (v) => {
        this.#lastResponse = v;
      },
    };
    return this.#host;
  }

  #emitCognitive(event: CognitiveEvent): void {
    this.#cognitive.emit(event);
    this.#persistDurable(event);
  }

  /**
   * Fold the single emit funnel into the durable log (D11). The append is
   * serialized on one tail so the log keeps emit order, and a failure is logged
   * rather than swallowed — durability is not a no-op. Only the declared families
   * are kept; the family sets live in `eventlog/durability.ts`.
   */
  #persistDurable(event: CognitiveEvent): void {
    if (!isDurableEvent(event)) return;
    this.#durableTail = this.#durableTail
      .then(() => this.log.append(event))
      .catch((error: unknown) => {
        logger.warn('durable append failed', { type: event.type, error: errMsg(error) });
      });
  }

  /** Await every in-flight durable append. Tests and shutdown use this to read the settled log. */
  async flushDurable(): Promise<void> {
    await this.#durableTail;
  }

  /** Phase A (REFACTOR.todo1): install a custom macro pipeline (e.g. dialogue Capture phase). */
  setMacroPipeline(phases: MacroPhase[]): void {
    this.#macroPipeline = phases;
    this.#host = undefined;
  }

  /** Get the current macro pipeline (for composition). */
  getMacroPipeline(): readonly MacroPhase[] {
    return this.#macroPipeline ?? [];
  }
}
