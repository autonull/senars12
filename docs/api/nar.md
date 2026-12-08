# @senars/nar — public API

## `.`

_Re-export barrel._

## `./config`

- `RLFPConfig`

- `SystemOneFileConfig` — File-validated System One config (zod-inferred, single source of truth — G6).

- `SystemOneRuntimeConfig` — Runtime config extending the file config with injected runtime objects.

- `SystemOneConfig` — Back-compat alias for the runtime config.

- `NARConfig`

- `validateNarConfig`

- `resolveRng` — Normalize an injected RNG to its draw function, remembering any stateful handle.

- `rngBoundaryPort` — The boundary ports for the owned RNG: position round-trip, or an honest no-op.

## `./config.js`

- `RLFPConfig`

- `SystemOneFileConfig` — File-validated System One config (zod-inferred, single source of truth — G6).

- `SystemOneRuntimeConfig` — Runtime config extending the file config with injected runtime objects.

- `SystemOneConfig` — Back-compat alias for the runtime config.

- `NARConfig`

- `validateNarConfig`

- `resolveRng` — Normalize an injected RNG to its draw function, remembering any stateful handle.

- `rngBoundaryPort` — The boundary ports for the owned RNG: position round-trip, or an honest no-op.

## `./core`

- `NAR`

- `NarEventBus`

## `./core.js`

- `NAR`

- `NarEventBus`

## `./kernel`

- `UNBUDGETED`

- `ControlBudgets`

- `type BudgetGatePort`

- `type ControlBudgetPort`

- `type ControlBudgetOverrides`

- `driveCycles`

- `type AutonomyClock`

- `GateRegistry`

- `createGateRegistry`

- `type GateLogEntry`

- `type GateRegistryInit`

- `type IGateRegistry`

- `KernelActionGate`

- `type KernelActionGateConfig`

- `createDefaultReasoningBudget`

- `KernelBudgetGate`

- `type KernelBudgetGateConfig`

- `KernelPerceptionGate`

- `type KernelPerceptionGateConfig`

- `EpistemicFirewallViolation`

- `KernelRewardGate`

- `ExternalRewardGate`

- `SelfRewardGate`

- `type KernelRewardGateConfig`

- `DEFAULT_REPUTATION_CAPACITY`

- `SourceReputation`

- `type ReputationEntry`

- `type SourceReputationOptions`

- `type ReputationDeltaEntry`

## `./kernel.js`

- `UNBUDGETED`

- `ControlBudgets`

- `type BudgetGatePort`

- `type ControlBudgetPort`

- `type ControlBudgetOverrides`

- `driveCycles`

- `type AutonomyClock`

- `GateRegistry`

- `createGateRegistry`

- `type GateLogEntry`

- `type GateRegistryInit`

- `type IGateRegistry`

- `KernelActionGate`

- `type KernelActionGateConfig`

- `createDefaultReasoningBudget`

- `KernelBudgetGate`

- `type KernelBudgetGateConfig`

- `KernelPerceptionGate`

- `type KernelPerceptionGateConfig`

- `EpistemicFirewallViolation`

- `KernelRewardGate`

- `ExternalRewardGate`

- `SelfRewardGate`

- `type KernelRewardGateConfig`

- `DEFAULT_REPUTATION_CAPACITY`

- `SourceReputation`

- `type ReputationEntry`

- `type SourceReputationOptions`

- `type ReputationDeltaEntry`

## `./memory/*`

_Dynamic subpath (no single entry file)._

## `./rules/*`

_Dynamic subpath (no single entry file)._

## `./terms/*`

_Dynamic subpath (no single entry file)._

## `./tools/*`

_Dynamic subpath (no single entry file)._

## `./lm/*`

_Dynamic subpath (no single entry file)._

## `./kernel/*`

_Dynamic subpath (no single entry file)._

## `./*.js`

_Dynamic subpath (no single entry file)._
