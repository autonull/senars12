/**
 * Gate implementations (L2) — the four kernel gate stages as population-side
 * registrations behind the kernel admission pipeline ports (TODO15 §1.1 D12).
 * The kernel machinery (pipeline, class engine, budget arithmetic port) lives
 * in `@senars/kernel`; concrete gates live here.
 */
export { KernelActionGate } from './KernelActionGate';
export type { KernelActionGateConfig } from './KernelActionGate';
export { createDefaultReasoningBudget, KernelBudgetGate } from './KernelBudgetGate';
export type { KernelBudgetGateConfig } from './KernelBudgetGate';
export { KernelPerceptionGate } from './KernelPerceptionGate';
export type { KernelPerceptionGateConfig } from './KernelPerceptionGate';
export {
  EpistemicFirewallViolation,
  ExternalRewardGate,
  KernelRewardGate,
  SelfRewardGate,
} from './KernelRewardGate';
export type { KernelRewardGateConfig } from './KernelRewardGate';
export { KernelGate, projectOutcome } from './gate-base';
export { createGateRegistry, GateRegistry } from './GateRegistry';
export type { GateRegistryInit, IGateRegistry } from './GateRegistry';
export type {
  GateEventLog,
  IActionGate,
  IBudgetGate,
  IPerceptionGate,
  IRewardGate,
} from './interfaces';
