# Gate Audit — generated from code (TODO15 S0.4)

**Generated:** 2026-12-08 by `pnpm gate:audit` (`scripts/gate-audit.ts`)
**Scope:** `src/` — kernel gates, stage ports, log writers

## Executive summary

- **4 gate implementations** in `src/governance/gates/` (L2 registrations behind kernel stage ports).
- **5 kernel ports** declared in `packages/kernel/src/`.
- **71 log-writer files** (161 mint/emit/record call sites) — the event surface the audit enumerates below.
- Admission is fail-closed at the proposal judge (§1.2 stages 0–7); gates record decisions, the log is the audit truth.

## 1. Gate implementations

| Gate class | File | Recorded gate names |
| --- | --- | --- |
| `KernelActionGate` | `src/governance/gates/KernelActionGate.ts` | `action` |
| `KernelBudgetGate` | `src/governance/gates/KernelBudgetGate.ts` | `budget` |
| `KernelPerceptionGate` | `src/governance/gates/KernelPerceptionGate.ts` | `perception` |
| `KernelRewardGate` | `src/governance/gates/KernelRewardGate.ts` | `reward` |

## 2. Kernel stage ports

| File | Ports |
| --- | --- |
| `packages/kernel/src/admission.ts` | `EffectExecutorPort` |
| `packages/kernel/src/control-budgets.ts` | `BudgetGatePort`, `ControlBudgetPort` |
| `packages/kernel/src/measurement.ts` | `MeasurementPort` |
| `packages/kernel/src/pin-store.ts` | `PinStorePort` |

## 3. Log writers (mint / emit / record call sites, descending)

| File | Calls | Breakdown |
| --- | --- | --- |
| `src/agent/phases.ts` | 9 | mintCognitiveEvent( 4; .append( 5 |
| `src/oracles/OracleSpec.ts` | 9 | .record( 9 |
| `src/lm/rule/LMRule.ts` | 8 | emitEvent( 8 |
| `src/lm/system-one/label-sources.ts` | 8 | .record( 8 |
| `src/loop/contracts/iteration-schemas.ts` | 6 | .record( 6 |
| `src/loop/contracts/schemas.ts` | 6 | .record( 6 |
| `src/observability/metrics/instruments.ts` | 6 | .record( 6 |
| `src/capability/space.ts` | 5 | .record( 5 |
| `src/formats/genome/schemas/oracle.ts` | 5 | .record( 5 |
| `src/mining/schema-mining.ts` | 5 | emitEvent( 5 |
| `src/formats/genome/schemas/events/nar.ts` | 4 | .record( 4 |
| `src/governance/gates/gate-base.ts` | 4 | mintCognitiveEvent( 1; emitEvent( 2; recordGateDecision( 1 |
| `src/governance/gates/KernelPerceptionGate.ts` | 4 | mintCognitiveEvent( 1; emitEvent( 3 |
| `src/log/topics.ts` | 3 | .append( 3 |
| `src/proposal/lifecycle.ts` | 3 | .record( 3 |
| `src/protocol/sync.ts` | 3 | .record( 3 |
| `src/rules/impls/processor.ts` | 3 | .record( 3 |
| `src/tools/adapters/test-gen.ts` | 3 | .record( 3 |
| `src/agent/Agent.ts` | 2 | mintCognitiveEvent( 1; .append( 1 |
| `src/bin/bot/runtime.ts` | 2 | .record( 2 |
| `src/bin/lib/mcp/tools.ts` | 2 | .record( 2 |
| `src/dialogue/impls/DialogueTextStore.ts` | 2 | .append( 2 |
| `src/dialogue/impls/retrospect.ts` | 2 | .record( 1; .append( 1 |
| `src/genome/index.ts` | 2 | .record( 2 |
| `src/governance/gates/KernelBudgetGate.ts` | 2 | mintCognitiveEvent( 1; emitEvent( 1 |
| `src/lm/provider-runtime.ts` | 2 | .record( 1; .append( 1 |
| `src/lm/system-one/distill.ts` | 2 | .record( 1; .append( 1 |
| `src/lm/system-one/telemetry.ts` | 2 | mintCognitiveEvent( 1; emitEvent( 1 |
| `src/memory/EpisodicMemory.ts` | 2 | .record( 1; .append( 1 |
| `src/memory/SessionManager.ts` | 2 | .record( 1; .append( 1 |
| `src/rlfp/RLFPLearner.ts` | 2 | .record( 1; .append( 1 |
| `src/telemetry/index.ts` | 2 | recordGateDecision( 2 |
| `src/admit/credit-pipeline.ts` | 1 | .record( 1 |
| `src/bin/commands/dialogue/react.ts` | 1 | .record( 1 |
| `src/config/lm-schema.ts` | 1 | .record( 1 |
| `src/config/parameter-ledger.ts` | 1 | .append( 1 |
| `src/config/parameter-table.ts` | 1 | .record( 1 |
| `src/config/system-one.ts` | 1 | .record( 1 |
| `src/dialogue/impls/consumers/adapt.ts` | 1 | .record( 1 |
| `src/dialogue/impls/consumers/reconsolidate.ts` | 1 | .append( 1 |
| `src/faculties/judgment/calibration.ts` | 1 | .record( 1 |
| `src/faculties/judgment/cascade.ts` | 1 | .record( 1 |
| `src/feedback/ToolFeedbackObserver.ts` | 1 | .record( 1 |
| `src/focus/GameFocus.ts` | 1 | .append( 1 |
| `src/formats/genome/schemas/gates.ts` | 1 | .record( 1 |
| `src/formats/genome/schemas/governance.ts` | 1 | .record( 1 |
| `src/governance/gates/KernelActionGate.ts` | 1 | mintCognitiveEvent( 1 |
| `src/health/index.ts` | 1 | .append( 1 |
| `src/lm/admit.ts` | 1 | mintCognitiveEvent( 1 |
| `src/lm/rule-templates/schemas.ts` | 1 | .record( 1 |
| `src/lm/service/accounting.ts` | 1 | .record( 1 |
| `src/lm/system-one/lm-reflex.ts` | 1 | .record( 1 |
| `src/lm/system-one/manifold-reflex.ts` | 1 | .record( 1 |
| `src/lm/system-one/manifold.ts` | 1 | .record( 1 |
| `src/lm/system-one/mc-return.ts` | 1 | .record( 1 |
| `src/lm/system-one/reflex-label-source.ts` | 1 | .record( 1 |
| `src/lm/system-one/trace-grader.ts` | 1 | .record( 1 |
| `src/lm/system-one/wake-gate.ts` | 1 | .record( 1 |
| `src/log/EventLogAdapter.ts` | 1 | .append( 1 |
| `src/loop/log-adapter.ts` | 1 | .append( 1 |
| `src/nl/understanding.ts` | 1 | .record( 1 |
| `src/oracles/distillation.ts` | 1 | .record( 1 |
| `src/otel/index.ts` | 1 | emitEvent( 1 |
| `src/protocol/capabilities.ts` | 1 | .record( 1 |
| `src/protocol/chat.ts` | 1 | .record( 1 |
| `src/protocol/config.ts` | 1 | .record( 1 |
| `src/protocol/error.ts` | 1 | .record( 1 |
| `src/protocol/ui-command.ts` | 1 | .record( 1 |
| `src/tools/adapters/self/register-tool.ts` | 1 | .record( 1 |
| `src/tools/adapters/self/scaffold-capability.ts` | 1 | .record( 1 |
| `src/tools/schemas.ts` | 1 | .record( 1 |

---

Regenerate: `pnpm gate:audit`. Hand edits are overwritten.
