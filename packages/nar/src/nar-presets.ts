/**
 * Kernel-level NAR construction for tests/benches that need a bare `NAR`.
 * Agent assembly goes through `NARBuilder` (`nar/src/agent/builder.ts`) — TODO19 F1.
 */

import type { CognitiveRegistry } from '@senars/cognitive';
import {
  createLazySeNARSRegistry,
  createLMService,
  createSeNARSRegistry,
  type SeNARSRegistry,
} from '@senars/lm';
import type { LMService } from '@senars/lm/lm-service';
import { createLogStore } from '@senars/log/store';
import type { NARConfig, SystemOneConfig } from './config';
import { NAR } from './core';
import type { DecisionPort } from '@senars/ports/decision';
import type { CoreConfig } from '@senars/types';
import { DEFAULT_CONFIG, NarEventBus } from '@senars/types';

export interface SeNARSOptions {
  core?: Partial<CoreConfig>;
  lmService?: LMService;
  /**
   * TODO29.a §5.11, A11: the decision layer's port into the cycle. Optional, and
   * optional *per call site* — an absent port is the "no J, no P" configuration
   * rather than a NAR that tries and gets nothing.
   */
  decision?: DecisionPort;
  providerRegistry?: SeNARSRegistry;
  eventBus?: NarEventBus;
  // Feature flags / config forwarded to NARConfig
  enableTools?: boolean;
  enableSelf?: boolean;
  enableRLFP?: boolean;
  rlfp?: NARConfig['rlfp'];
  persistState?: boolean;
  statePath?: string;
  logStore?: NARConfig['logStore'];
  maxConcepts?: number;
  maxTasks?: number;
  cognitiveParams?: NARConfig['cognitiveParams'];
  strategyRegistry?: CognitiveRegistry;
  // System One configuration
  systemOne?: Partial<SystemOneConfig>;
  // MeTTa engine seam
  metta?: import('@senars/agent').MettaPort;
  /** Injectable RNG for deterministic replay (CORE.19 C4.1). */
  rng?: NARConfig['rng'];
}

const MINIMAL_CONFIG: CoreConfig = {
  ...DEFAULT_CONFIG,
  maxConcepts: 100,
  cpuThrottleMs: 0,
  maxDerivationsPerStep: 100,
};
const BOT_CONFIG: CoreConfig = { ...DEFAULT_CONFIG };
const TEST_CONFIG: CoreConfig = {
  ...DEFAULT_CONFIG,
  maxConcepts: 100,
  activationDecayRate: 0,
  consolidationInterval: 1000,
  cpuThrottleMs: 0,
  maxDerivationDepth: 20,
};

/** Default kernel: LM rules on, isolated provider registry/event bus. */
export function createNAR(options: SeNARSOptions = {}): NAR {
  // Auto-create logStore when persistState is true and statePath is provided but no logStore given
  let logStore = options.logStore;
  if (options.persistState && options.statePath && !logStore) {
    logStore = createLogStore({ dir: options.statePath });
  }
  const config = {
    ...DEFAULT_CONFIG,
    ...options.core,
    // Forward feature flags only when explicitly provided (so CoreConfig defaults hold).
    ...(options.enableTools !== undefined ? { enableTools: options.enableTools } : {}),
    ...(options.enableSelf !== undefined ? { enableSelf: options.enableSelf } : {}),
    ...(options.enableRLFP !== undefined ? { enableRLFP: options.enableRLFP } : {}),
    ...(options.rlfp !== undefined ? { rlfp: options.rlfp } : {}),
    ...(options.persistState !== undefined ? { persistState: options.persistState } : {}),
    ...(options.statePath !== undefined ? { statePath: options.statePath } : {}),
    ...(logStore !== undefined ? { logStore } : {}),
    ...(options.maxConcepts !== undefined ? { maxConcepts: options.maxConcepts } : {}),
    ...(options.maxTasks !== undefined ? { maxTasks: options.maxTasks } : {}),
    ...(options.cognitiveParams !== undefined ? { cognitiveParams: options.cognitiveParams } : {}),
    ...(options.strategyRegistry !== undefined
      ? { strategyRegistry: options.strategyRegistry }
      : {}),
    ...(options.systemOne !== undefined ? { systemOne: options.systemOne } : {}),
    ...(options.decision !== undefined ? { decision: options.decision } : {}),
    ...(options.metta !== undefined ? { metta: options.metta } : {}),
    ...(options.rng !== undefined ? { rng: options.rng } : {}),
    lmService: options.lmService ?? createLMService(),
    providerRegistry: options.providerRegistry ?? createLazySeNARSRegistry(),
    eventBus: options.eventBus ?? new NarEventBus(),
  } as NARConfig;
  return new NAR(config);
}

/** Bot kernel: no LM wired, default limits. */
export function createBotNAR(options?: { maxConcepts?: number }): NAR {
  return new NAR({ ...BOT_CONFIG, maxConcepts: options?.maxConcepts ?? BOT_CONFIG.maxConcepts });
}

/** Minimal kernel: tiny budgets, no throttle. */
export function createMinimalNAR(): NAR {
  return new NAR(MINIMAL_CONFIG);
}

/** Deterministic test kernel: decay off, small depth, optional LM. */
export function createTestNAR(options?: { maxConcepts?: number; lmService?: LMService }): NAR {
  return new NAR({
    ...TEST_CONFIG,
    maxConcepts: options?.maxConcepts ?? TEST_CONFIG.maxConcepts,
    ...(options?.lmService ? { lmService: options.lmService } : {}),
    providerRegistry: createLazySeNARSRegistry(),
  });
}
