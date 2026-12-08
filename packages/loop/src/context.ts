/**
 * Loop Context — creates and manages the loop execution context.
 */

import {
  activateOverlay,
  addTask,
  createEconomyState,
  createEconomyStateFromEnv,
  deactivateOverlay,
  type EconomyState,
  getAllTasks,
  getPickHistory,
  getStats,
  getTask,
  getTasksByKind,
  type Overlay,
  removeTask,
  schedule,
  setSeed,
  updateTask,
} from '@senars/economy/index';
import type { FacultyRegistry } from '@senars/faculties/specs';
import type { Clock, Env, RNG } from '@senars/kernel/env';
import type { OracleRegistry } from '@senars/oracles/oracle';
import { type ContractRegistry, createContractRegistry } from './contract';
import { createLoopRecorder, type LoopRecorder } from './record';
import {
  type AnomalyDetector,
  createRepairLoop,
  type RepairLoop,
  type RepairLoopConfig,
  type RepairPolicy,
} from './repair';
import { type ActionSelector, createActionSelector } from './select';
import { createSelfModelManager, type SelfModelManager } from './self-model';
import type {
  FacultyInput,
  FacultyInvoker,
  FacultyOutput,
  FacultySpec,
  LoopConfig,
  LoopContext,
} from './types';
import { defaultLoopConfig } from './types';

/** Creates the loop context with all dependencies. */
export function createLoopContext(
  env: Env,
  _economy: unknown,
  _scheduler: unknown,
  faculties: FacultyRegistry,
  oracles: OracleRegistry,
  config: Partial<LoopConfig> = {}
): LoopContext {
  const mergedConfig = { ...defaultLoopConfig, ...config };
  const correlationId = mergedConfig.correlationId ?? env.ids.uuid();

  const economyState = createEconomyStateFromEnv(env, {});

  const recorder = mergedConfig.recordEnabled
    ? createLoopRecorder(undefined, correlationId, { clock: env.clock, ids: env.ids })
    : undefined;
  const selfModel = mergedConfig.selfModelEnabled
    ? createSelfModelManager(undefined, { clock: env.clock })
    : undefined;
  const selector = createActionSelector(undefined, { rng: env.rng, clock: env.clock });
  const repair = mergedConfig.repairEnabled
    ? createRepairLoop({
        clock: env.clock,
        maxAttempts: 3,
        policies: [],
        detectors: [],
      } satisfies RepairLoopConfig)
    : undefined;

  return {
    iteration: 0,
    env,
    economyState,
    schedule,
    economy: {
      addTask,
      removeTask,
      updateTask,
      getTask,
      getTasksByKind,
      getAllTasks,
      activateOverlay,
      deactivateOverlay,
      getStats,
      getPickHistory,
      setSeed,
    },
    faculties,
    oracles,
    contracts: mergedConfig.contractsEnabled ? createContractRegistry() : undefined,
    repair,
    recorder,
    selfModel,
    selector,
    config: mergedConfig,
    correlationId,
  };
}

/** Initializes faculty invokers from the faculty registry. */
export function initializeFacultyInvokers(faculties: FacultyRegistry): Map<string, FacultyInvoker> {
  const invokers = new Map<string, FacultyInvoker>();

  // Access specs via the public getAll() method
  for (const spec of faculties.getAll()) {
    invokers.set(spec.name, {
      spec,
      invoke: async (input: FacultyInput): Promise<FacultyOutput> => {
        // Try fallback first
        try {
          const fallbackResult = await spec.fallback(input);
          if (fallbackResult) return fallbackResult;
        } catch {
          // Fallback failed, would try oracle in full implementation
        }

        // Default fallback output
        return {
          faculty: spec.name,
          result: null,
          confidence: 0.5,
          durationMs: 0,
        };
      },
    });
  }

  return invokers;
}
