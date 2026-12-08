/**
 * NAR Kernel — core kernel components (re-exported from @senars/kernel).
 */

export { UNBUDGETED, ControlBudgets, type BudgetGatePort, type ControlBudgetPort, type ControlBudgetOverrides } from '@senars/kernel/control-budgets';
export { driveCycles, type AutonomyClock } from '@senars/kernel/cycle-driver';
export { GateRegistry, createGateRegistry, type GateLogEntry, type GateRegistryInit, type IGateRegistry } from '@senars/kernel/GateRegistry';
export { KernelActionGate, type KernelActionGateConfig } from '@senars/kernel/KernelActionGate';
export { createDefaultReasoningBudget, KernelBudgetGate, type KernelBudgetGateConfig } from '@senars/kernel/KernelBudgetGate';
export { KernelPerceptionGate, type KernelPerceptionGateConfig } from '@senars/kernel/KernelPerceptionGate';
export { EpistemicFirewallViolation, KernelRewardGate, ExternalRewardGate, SelfRewardGate, type KernelRewardGateConfig } from '@senars/kernel/KernelRewardGate';
export { DEFAULT_REPUTATION_CAPACITY, SourceReputation, type ReputationEntry, type SourceReputationOptions, type ReputationDeltaEntry } from '@senars/kernel/source-reputation';
