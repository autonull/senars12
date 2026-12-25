# Gate Audit — generated from code (TODO15 S0.4)

**Generated:** from code by `pnpm gate:audit` (`scripts/gate-audit.ts`)
**Scope:** `src/` — kernel gates, stage ports, log writers

## Executive summary

- **4 gate implementations** in `src/governance/gates/` (L2 registrations behind kernel stage ports).
- **5 kernel ports** declared in `packages/kernel/src/`.
- **119 log-writer files** (261 mint/emit/record call sites) — the event surface the audit enumerates below.
- Admission is fail-closed at the proposal judge (§1.2 stages 0–7); gates record decisions, the log is the audit truth.

## 1. Gate implementations

| Gate class | File | Recorded gate names |
| --- | --- | --- |
| `KernelActionGate` | `packages/governance/src/gates/KernelActionGate.ts` | `action` |
| `KernelBudgetGate` | `packages/governance/src/gates/KernelBudgetGate.ts` | `budget` |
| `KernelPerceptionGate` | `packages/governance/src/gates/KernelPerceptionGate.ts` | `perception` |
| `KernelRewardGate` | `packages/governance/src/gates/KernelRewardGate.ts` | `reward` |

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
| `packages/ui-components/src/core/preset.ts` | 11 | .record( 11 |
| `packages/agent/src/phases.ts` | 9 | mintCognitiveEvent( 4; .append( 5 |
| `packages/oracles/src/oracle-spec-schemas.ts` | 9 | .record( 9 |
| `packages/lm/src/rule/LMRule.ts` | 8 | emitEvent( 8 |
| `packages/lm/src/system-one/label-sources.ts` | 8 | .record( 8 |
| `packages/contract/src/schemas.ts` | 7 | .record( 7 |
| `packages/server/src/routes/lenses.ts` | 7 | .record( 7 |
| `packages/loop/src/contracts/schemas.ts` | 6 | .record( 6 |
| `packages/server/src/routes/economy.ts` | 6 | .record( 6 |
| `packages/server/src/routes/focus.ts` | 6 | .record( 6 |
| `packages/capability/src/space.ts` | 5 | .record( 5 |
| `packages/mining/src/schema-mining.ts` | 5 | emitEvent( 5 |
| `packages/schemas/src/genome/schemas/oracle.ts` | 5 | .record( 5 |
| `packages/server/src/routes/config.ts` | 5 | .record( 5 |
| `packages/server/src/routes/worlds.ts` | 5 | .record( 5 |
| `packages/governance/src/gates/gate-base.ts` | 4 | mintCognitiveEvent( 1; emitEvent( 2; recordGateDecision( 1 |
| `packages/governance/src/gates/KernelPerceptionGate.ts` | 4 | mintCognitiveEvent( 1; emitEvent( 3 |
| `packages/kernel/src/measurement.ts` | 4 | recordGateDecision( 3; .record( 1 |
| `packages/schemas/src/genome/schemas/events/nar.ts` | 4 | .record( 4 |
| `packages/server/src/routes/federation.ts` | 4 | .record( 4 |
| `packages/server/src/routes/replay.ts` | 4 | .record( 4 |
| `packages/contract/src/routes-initialize.ts` | 3 | .record( 3 |
| `packages/focus/src/game-focus-stages.ts` | 3 | .record( 3 |
| `packages/log/src/topics.ts` | 3 | .append( 3 |
| `packages/proposal/src/lifecycle.ts` | 3 | .record( 3 |
| `packages/protocol/src/sync.ts` | 3 | .record( 3 |
| `packages/server/src/routes/cortex.ts` | 3 | .record( 3 |
| `packages/server/src/routes/imagination.ts` | 3 | .record( 3 |
| `packages/tools/src/adapters/test-gen.ts` | 3 | .record( 3 |
| `packages/admit/src/admission-machinery.ts` | 2 | .record( 2 |
| `packages/agent/src/Agent.ts` | 2 | mintCognitiveEvent( 1; .append( 1 |
| `packages/bin/src/bot/runtime.ts` | 2 | .record( 2 |
| `packages/dialogue/src/impls/DialogueTextStore.ts` | 2 | .append( 2 |
| `packages/dialogue/src/impls/retrospect.ts` | 2 | .record( 1; .append( 1 |
| `packages/governance/src/gates/KernelBudgetGate.ts` | 2 | mintCognitiveEvent( 1; emitEvent( 1 |
| `packages/governance/src/telemetry.ts` | 2 | recordGateDecision( 2 |
| `packages/lm/src/provider-runtime.ts` | 2 | .record( 1; .append( 1 |
| `packages/lm/src/system-one/distill.ts` | 2 | .record( 1; .append( 1 |
| `packages/lm/src/system-one/telemetry.ts` | 2 | mintCognitiveEvent( 1; emitEvent( 1 |
| `packages/loop/src/contracts/appraisal-schemas.ts` | 2 | .record( 2 |
| `packages/memory/src/EpisodicMemory.ts` | 2 | .record( 1; .append( 1 |
| `packages/memory/src/SessionManager.ts` | 2 | .record( 1; .append( 1 |
| `packages/rlfp/src/RLFPLearner.ts` | 2 | .record( 1; .append( 1 |
| `packages/rules/src/impls/processor.ts` | 2 | .record( 2 |
| `packages/server/src/routes/tools.ts` | 2 | .record( 2 |
| `packages/ui-components/src/capabilities/internationalizing.ts` | 2 | .record( 2 |
| `packages/ui-components/src/capabilities/layouting.ts` | 2 | .record( 2 |
| `packages/ui-components/src/components/graph.ts` | 2 | .record( 2 |
| `packages/ui-components/src/components/lens.ts` | 2 | .record( 2 |
| `packages/util/src/circuit-breaker.ts` | 2 | .record( 2 |
| `packages/admit/src/credit-pipeline.ts` | 1 | .record( 1 |
| `packages/agent/src/create-agent.ts` | 1 | .record( 1 |
| `packages/bin/src/commands/dialogue/react.ts` | 1 | .record( 1 |
| `packages/bin/src/lib/health.ts` | 1 | .append( 1 |
| `packages/bin/src/lib/mcp/observe-bundle-tools.ts` | 1 | .record( 1 |
| `packages/bin/src/lib/mcp/observe-run-tools.ts` | 1 | .record( 1 |
| `packages/config/src/lm-schema.ts` | 1 | .record( 1 |
| `packages/config/src/parameter-ledger.ts` | 1 | .append( 1 |
| `packages/config/src/parameter-table.ts` | 1 | .record( 1 |
| `packages/config/src/system-one.ts` | 1 | .record( 1 |
| `packages/contract/src/client.ts` | 1 | .append( 1 |
| `packages/contract/src/routes-core.ts` | 1 | .record( 1 |
| `packages/contract/src/routes-persistence.ts` | 1 | .record( 1 |
| `packages/dialogue/src/impls/consumers/adapt.ts` | 1 | .record( 1 |
| `packages/dialogue/src/impls/consumers/reconsolidate.ts` | 1 | .append( 1 |
| `packages/faculties/src/judgment/calibration-manager.ts` | 1 | .record( 1 |
| `packages/faculties/src/judgment/stages.ts` | 1 | .record( 1 |
| `packages/feedback/src/ToolFeedbackObserver.ts` | 1 | .record( 1 |
| `packages/focus/src/game-focus-trace.ts` | 1 | .append( 1 |
| `packages/governance/src/gates/KernelActionGate.ts` | 1 | mintCognitiveEvent( 1 |
| `packages/kernel/src/source-reputation.ts` | 1 | .append( 1 |
| `packages/lm/src/admit.ts` | 1 | mintCognitiveEvent( 1 |
| `packages/lm/src/rule-templates/schemas.ts` | 1 | .record( 1 |
| `packages/lm/src/service/accounting.ts` | 1 | .record( 1 |
| `packages/lm/src/system-one/lm-reflex.ts` | 1 | .record( 1 |
| `packages/lm/src/system-one/manifold-reflex.ts` | 1 | .record( 1 |
| `packages/lm/src/system-one/manifold.ts` | 1 | .record( 1 |
| `packages/lm/src/system-one/mc-return.ts` | 1 | .record( 1 |
| `packages/lm/src/system-one/reflex-label-source.ts` | 1 | .record( 1 |
| `packages/lm/src/system-one/trace-grader.ts` | 1 | .record( 1 |
| `packages/lm/src/system-one/wake-gate.ts` | 1 | .record( 1 |
| `packages/log/src/EventLogAdapter.ts` | 1 | .append( 1 |
| `packages/loop/src/contracts/contract-schemas.ts` | 1 | .record( 1 |
| `packages/loop/src/contracts/judgment-schemas.ts` | 1 | .record( 1 |
| `packages/loop/src/contracts/repair-schemas.ts` | 1 | .record( 1 |
| `packages/loop/src/contracts/selection-schemas.ts` | 1 | .record( 1 |
| `packages/loop/src/log-adapter.ts` | 1 | .append( 1 |
| `packages/memory/src/memory.ts` | 1 | .record( 1 |
| `packages/nar/src/nar-proposal-setup.ts` | 1 | .record( 1 |
| `packages/nl/src/understanding.ts` | 1 | .record( 1 |
| `packages/oracles/src/distillation.ts` | 1 | .record( 1 |
| `packages/otel/src/index.ts` | 1 | emitEvent( 1 |
| `packages/protocol/src/backend.ts` | 1 | .record( 1 |
| `packages/protocol/src/capabilities.ts` | 1 | .record( 1 |
| `packages/protocol/src/chat.ts` | 1 | .record( 1 |
| `packages/protocol/src/components.ts` | 1 | .record( 1 |
| `packages/protocol/src/config.ts` | 1 | .record( 1 |
| `packages/protocol/src/error.ts` | 1 | .record( 1 |
| `packages/protocol/src/ui-command.ts` | 1 | .record( 1 |
| `packages/rules/src/impls/model-rules.ts` | 1 | .record( 1 |
| `packages/schemas/src/genome/schemas/gates.ts` | 1 | .record( 1 |
| `packages/schemas/src/genome/schemas/governance.ts` | 1 | .record( 1 |
| `packages/server/src/mcp/shared.ts` | 1 | .record( 1 |
| `packages/server/src/routes/game.ts` | 1 | .record( 1 |
| `packages/server/src/routes/learning.ts` | 1 | .record( 1 |
| `packages/server/src/routes/persistence.ts` | 1 | .record( 1 |
| `packages/surface/src/genome/generators.ts` | 1 | .record( 1 |
| `packages/surface/src/genome/zod-converters.ts` | 1 | .record( 1 |
| `packages/tools/src/adapters/self/register-tool.ts` | 1 | .record( 1 |
| `packages/tools/src/adapters/self/scaffold-capability.ts` | 1 | .record( 1 |
| `packages/tools/src/schemas.ts` | 1 | .record( 1 |
| `packages/ui-components/src/capabilities/data-driven.ts` | 1 | .record( 1 |
| `packages/ui-components/src/capabilities/interactive.ts` | 1 | .record( 1 |
| `packages/ui-components/src/capabilities/schema.ts` | 1 | .record( 1 |
| `packages/ui-components/src/capabilities/theming.ts` | 1 | .record( 1 |
| `packages/ui-components/src/components/tree.ts` | 1 | .record( 1 |
| `packages/ui-components/src/core/registry.ts` | 1 | .append( 1 |
| `packages/ui-components/src/core/renderer.ts` | 1 | .record( 1 |
| `packages/ui-components/src/core/schema.ts` | 1 | .record( 1 |

---

Regenerate: `pnpm gate:audit`. Hand edits are overwritten.
