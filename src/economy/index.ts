/**
 * Economy — the one task economy.
 *
 * Pure functions operating on EconomyState. No mutation, no event bus, deterministic.
 */

export * from './aging';
export * from './learning';
export * from './overlays-drives';
export * from './scheduler';
export type { PickRecord } from './types';
export * from './types';
export * from './utility-voi';

import {
  applyAging,
  calculateAgedPriority,
  getAgingPolicyForKind,
  getTasksForReview,
  isStale,
} from './aging';
import {
  calculateMetareasoningBudget,
  evaluateMetareasoningOutcome,
  type GeneratedSuccessor,
  generateSuccessors,
  metareason,
  type SuccessorContext,
} from './learning/';
import {
  applyOverlays,
  calculateEffectiveWeight,
  createCrisisOverlay,
  createExplorationOverlay,
  createLearningOverlay,
  createMaintenanceOverlay,
  createOverlay,
  createTimePressureOverlay,
  DEFAULT_DRIVES,
  type Drive,
  type DriveType,
  getBuiltinOverlays,
  getDriveContribution,
  mergeOverlays,
} from './overlays-drives';
import {
  activateOverlay,
  addTask,
  createEconomyState,
  createEconomyStateFromEnv,
  createInitialState,
  deactivateOverlay,
  defaultEconomyState,
  type FairnessCheck,
  type FairnessViolation,
  getAllTasks,
  getPickHistory,
  getStats,
  getTask,
  getTasksByKind,
  removeTask,
  type SchedulerResult,
  schedule,
  setSeed,
  updateTask,
} from './scheduler';
import type { EconomyState, EconomyTask, SchedulerConfig, Successor } from './types';
import {
  calculateDetailedVoI,
  calculateTaskUtility,
  calculateTotalUtility,
  calculateVoI,
  rankByVoI,
  rankTasksByUtility,
  selectByVoI,
  type VoIBreakdown,
  type VoIContext,
} from './utility-voi';
