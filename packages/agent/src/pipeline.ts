import { PushQueue } from '@senars/events/push-queue';
import type {
  CognitiveStimulus,
  Context,
  Derivation,
  EgressVerdict,
  GroundednessGate,
  TraceGrader,
} from '@senars/types/cognitive';
import type { Engine, ToolResult } from '@senars/types/engine';
import type { EpisodicMemory } from '@senars/types/episodic-memory';
import type { LMTask } from '@senars/types/llm';
import type { Middleware } from '@senars/util/middleware';
import type { LLMCortex } from '@senars/cortex/LLMCortex';
import type { EventLog } from '@senars/log/index';
import type { MemoryService } from '@senars/memory/MemoryService';
import type { ToolRegistry } from '@senars/motor/ToolRegistry';
import { motorToToolSet } from '@senars/motor/toToolSet';
import type { CognitiveEvent } from '@senars/schemas/index';
import type { ChatOptions, ChatStreamEvent } from './chat';
import type { CorrelationScopeStore } from './correlation-scope';
import type { PolicyEngine } from './PolicyEngine';
import type { ParsedCommand } from './types';

/**
 * Shared macro-cycle pipeline (REFACTOR.todo1 Phase A).
 * The Agent macro-cycle uses an onion shape adapted for the `CycleHost` context: ordered
 * `MacroPhase`s with cooperative `next()` dispatch, streamed narration
 * preserved via the middleware chain.
 */

export interface CycleHost {
  readonly log: EventLog;
  readonly memory: MemoryService;
  readonly engines: Map<string, Engine>;
  readonly policy: PolicyEngine;
  readonly motor: ToolRegistry;
  readonly cortex?: LLMCortex;
  readonly episodicMemory?: EpisodicMemory;
  readonly commandParser?: (text: string) => ParsedCommand[];
  /** System One egress gate (§7.4): returns true (or `{grounded, score}`) when the narration is grounded enough to emit. */
  readonly groundednessGate?: GroundednessGate;
  /** E4: grades the completed cycle (narration + executed tools) into the distillation dataset. */
  readonly traceGrader?: TraceGrader;
  /** H2: default narration tier when the caller passes none. */
  readonly narrateTier?: LMTask;
  /** Phase A: custom macro-cycle phase list; default is `DEFAULT_MACRO_PIPELINE`. */
  readonly macroPipeline?: readonly MacroPhase[];
  /** Phase A (REFACTOR.todo2): end-of-cycle learning consolidation — pressure-gated, inert below threshold. */
  readonly consolidateLearning?: (options: { budget?: number }) => Promise<void>;
  /** Consolidation config: default enabled, optional per-invocation budget. */
  readonly consolidation?: { enabled?: boolean; budget?: number };
  /** Phase A (REFACTOR.todo4): per-correlationId scope for ContrastiveMemory isolation. */
  readonly threadScope?: CorrelationScopeStore;

  emit(event: CognitiveEvent): void;

  /** An engine or tool-absorb step faulted inside the cycle. Optional: a host that
   *  does not tally simply keeps no per-engine error count. */
  onEngineError?(engineId: string, error: string): void;

  getLastResponse(): string;

  setLastResponse(value: string): void;
}

export type NarrationTier = NonNullable<ChatOptions['tier']>;

export interface MacroCycleState {
  cid?: { id?: string };
  context?: Context;
  derivations: Derivation[];
  narrativeText: string;
  egress?: EgressVerdict;
  toolResults: Array<{ command: string; result: ToolResult }>;
}

export interface MacroContext {
  readonly host: CycleHost;
  readonly stimulus: CognitiveStimulus;
  readonly opts?: { signal?: AbortSignal; tier?: NarrationTier; surfaceEgressVerdict?: boolean };
  /** Streamed narration events, drained by `runCycleStream` while phases dispatch. */
  readonly stream: PushQueue<ChatStreamEvent>;
  readonly state: MacroCycleState;
}

export type MacroPhase = Middleware<MacroContext>;

export const createMacroContext = (
  host: CycleHost,
  stimulus: CognitiveStimulus,
  opts?: { signal?: AbortSignal; tier?: NarrationTier; surfaceEgressVerdict?: boolean }
): MacroContext => ({
  host,
  stimulus,
  opts,
  stream: new PushQueue<ChatStreamEvent>(),
  state: { derivations: [], narrativeText: '', toolResults: [] },
});

export const motorTools = (host: CycleHost) => motorToToolSet(host.motor);

/** Opt-in phase: promotes an exchange to dialogue capture (replaces fire-and-forget bot hooks). */
export interface ExchangeCapture {
  onExchange(input: {
    correlationId: string;
    utterance: string;
    response: string;
    at: number;
  }): Promise<unknown>;
}

/**
 * A phase whose own work is best-effort: whatever it does may fail without
 * disrupting the cycle, so the failure is swallowed and the chain continues.
 * Capture (I5) and reflection are both that, and the try/catch-next pair is the
 * only thing they share — the work itself is not a parameter of the rule, it is
 * the whole of each stage.
 */
const bestEffort =
  (work: (ctx: MacroContext) => Promise<unknown>): MacroPhase =>
  async (ctx, next) => {
    try {
      await work(ctx);
    } catch {
      /* best-effort — never disrupts the cycle */
    }
    await next();
  };

export const createCapturePhase = (capture: ExchangeCapture): MacroPhase =>
  bestEffort((ctx) =>
    capture.onExchange({
      correlationId: ctx.stimulus.correlationId,
      utterance: ctx.stimulus.text,
      response: ctx.state.narrativeText || ctx.host.getLastResponse(),
      at: ctx.stimulus.timestamp,
    })
  );

/** Opt-in phase: metacognitive reflection over the completed cycle. */
export const createReflectPhase = (
  reflect: (host: CycleHost, stimulus: CognitiveStimulus) => Promise<unknown>
): MacroPhase => bestEffort((ctx) => reflect(ctx.host, ctx.stimulus));
