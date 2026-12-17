/**
 * Budget — budget management (migrated from @senars/budget).
 */

export { BUDGET_TYPES, BUDGET_TYPES_MAP, BudgetTypeSchema } from '@senars/schemas/reasoning-budget';
export {
  type AIKRBudget,
  type BudgetAllocation,
  type BudgetEventBus,
  type BudgetSlice,
  type BudgetSliceOptions,
  type ReasoningBudget,
  budgetAffords,
  budgetLimit,
  budgetLimitsOf,
  budgetPressure,
  budgetRefusal,
  budgetRemaining,
  chargeAllocation,
  chargeBudget,
  consume,
  consumeCycles,
  consumeDepth,
  consumeLMCalls,
  consumeMemoryOps,
  createBudget,
  createBudgetSlice,
  freshBudget,
  isCapacityExhausted,
  isExhausted,
  mergeConsumed,
  mergeConsumption,
  pressure,
  remainingAll,
  remainingCycles,
  resolveAllocation,
  sliceBudget,
  sliceConsumedPayload,
  sliceCreatedPayload,
  sliceExhaustedPayload,
  sliceMergedPayload,
  snapshotBudget,
  zeroConsumed,
} from './budget';
export type { BudgetEventMap } from './budget-events';
export { announceBudgetTrace } from './budget-otel';
export {
  ALL_RESOURCES,
  BUDGET_RESOURCES,
  type BudgetLimits,
  type BudgetResource,
  type ConsumedBudget,
  traceDimensions,
} from './budget-resources';
