# SelfMetaGame Safety Boundary

## Overview

This document defines the safety boundary for the `SelfMetaGame` — the component that enables autonomous self-modification in SenARS. The boundary ensures that self-modification is restricted to **safe, bounded operations** while **code-modifying capabilities require explicit governance approval**.

## Safety Model

### Threat Model

The self-improvement loop (M3/M5) gives the system the ability to:

1. Observe its own performance (via MetaFocus)
2. Reason about improvements (via meta-rules)
3. Execute improvements (via tools)

**Risk**: If the system can directly execute code-modifying tools (codemods, shadow test runs, capability scaffolding), it could:

- Introduce bugs that propagate to production
- Bypass security controls
- Modify its own safety constraints
- Perform unauthorized file system / network / process operations

### Defense in Depth

```
┌─────────────────────────────────────────────────────────────────┐
│                    GOVERNANCE LAYER (Human)                     │
│  ProposalRouter → Validation Queue → Approval Queue → Merge    │
└─────────────────────────────────────────────────────────────────┘
                              ▲
                              │ Proposals (not direct execution)
┌─────────────────────────────────────────────────────────────────┐
│                    SELF-META-GAME BOUNDARY                      │
│  Safe Actions Only: focus-weight, knob, knobs, disableReflex   │
│  Runtime Guard: MetaFocus.assertToolAllowed()                  │
│  Type Guard: isSafeSelfAction()                                 │
└─────────────────────────────────────────────────────────────────┘
                              ▲
                              │ Reports / Metrics
┌─────────────────────────────────────────────────────────────────┐
│                         META-FOCUS                              │
│  Observes focus reports, drives self-reasoning                 │
│  CANNOT directly execute tools                                 │
└─────────────────────────────────────────────────────────────────┘
```

## Allowed Actions (Safe Self-Modification)

The `SelfMetaGame` interface exposes only these safe operations:

| Action          | Type                     | Description                       | Bounds                                 |
| --------------- | ------------------------ | --------------------------------- | -------------------------------------- |
| `focus-weight`  | `SelfModificationAction` | Adjust focus priority weight      | Clamped to [0, 1]                      |
| `knob`          | `KnobAction`             | Tune a single cognitive parameter | Within `cognitiveBound` range          |
| `knobs`         | `KnobsAction`            | Batch tune multiple parameters    | Each within bounds, single validation  |
| `disableReflex` | (method)                 | Disable a reflex in a focus       | Focus must exist, reflex must be bound |

### Explicitly Excluded (Require Governance)

| Tool                  | Category          | Why Excluded                                  |
| --------------------- | ----------------- | --------------------------------------------- |
| `apply_fix`           | Codemod           | Direct source code modification               |
| `run_tests_shadow`    | Shadow execution  | Runs arbitrary code in isolated worktree      |
| `run_scenario_shadow` | Shadow execution  | Runs arbitrary scenarios in isolated worktree |
| `scaffold_capability` | Code generation   | Generates new tool/rule templates             |
| `register_rule`       | Rule registration | Modifies inference rule table                 |
| `register_tool`       | Tool registration | Adds new executable tools                     |

## Runtime Guard: MetaFocus

The `MetaFocus` class enforces the safety boundary at runtime:

```typescript
// Only these tools are allowed for MetaFocus
const ALLOWED_TOOL_NAMES = new Set(['tune_knob', 'switch_strategy']);

// These are explicitly forbidden
const FORBIDDEN_TOOL_NAMES = new Set([
  'apply_fix',
  'run_tests_shadow',
  'run_scenario_shadow',
  'scaffold_capability',
  'register_rule',
  'register_tool',
]);

// Runtime assertion (throws on violation)
metaFocus.assertToolAllowed('apply_fix'); // Throws: GATE_DENIED
metaFocus.assertToolAllowed('tune_knob'); // OK
```

### Error Code

Violations throw `SenarsError` with code `GATE_DENIED` and context:

```typescript
{
  toolName: 'apply_fix',
  allowed: ['tune_knob', 'switch_strategy']
}
```

## Static Verification (Type-Level)

The `SafeSelfAction` union type provides compile-time guarantees:

```typescript
// This type ONLY includes safe actions
type SafeSelfAction =
  | SelfModificationAction // focus-weight
  | KnobAction // knob
  | KnobsAction; // knobs

// Type guard for runtime validation
function isSafeSelfAction(action: unknown): action is SafeSelfAction;
```

**No path exists** from `SelfMetaGame` → codemod/shadow tools because:

1. `SelfMetaGame` interface does not expose tool execution methods
2. `SelfMetaGameImpl` does not hold a reference to `ToolManager`
3. `MetaFocus` only holds `SelfMetaGameImpl`, not the full NAR
4. Meta-rules that produce dangerous tool goals (`apply_fix`, `scaffold_capability`) are executed by the **main NAR execution loop**, not by MetaFocus

## Architecture: How the Boundary Works

### SelfMetaGame (Safe Layer)

```
SelfMetaGameImpl
├── parameterTable (system scope knobs)
├── focusBag (focus weights)
├── gameFocuses (reflex binding)
├── proposalRouter (governance pipeline)
└── Methods: setFocusWeight, setKnob, setKnobs, disableReflex
     + applySafeAction, applySafeActions (typed safe actions)
```

### MetaFocus (Observation Layer)

```
MetaFocus extends Focus
├── selfMetaGame: SelfMetaGameImpl  // Only safe operations accessible
├── assertToolAllowed(toolName)     // Runtime guard
├── executeSafeAction(action)       // Typed safe execution
└── step()                          // Observes, reports, cannot execute
```

### Governance Pipeline (Approval Layer)

```
SelfRewardGate.drain() → ProposalBag → ProposalRouter
                                         │
                    ┌────────────────────┼────────────────────┐
                    ▼                    ▼                    ▼
            Validation Queue      Approval Queue          Applied
            (automated checks)    (human review)          (if approved)
```

Only the **Governance Pipeline** can execute dangerous tools, and only after:

1. Proposal created by self-improvement loop
2. Automated validation passes
3. Human approval (for non-low-risk proposals)

## Verification Checklist

### For Security Review

- [ ] `SelfMetaGame` interface has no tool execution methods
- [ ] `SelfMetaGameImpl` has no `ToolManager` reference
- [ ] `MetaFocus` only references `SelfMetaGameImpl`, not NAR core
- [ ] `FORBIDDEN_TOOL_NAMES` includes all code-modifying tools
- [ ] `ALLOWED_TOOL_NAMES` only includes parameter/strategy tools
- [ ] `assertToolAllowed` throws on forbidden tools
- [ ] `SafeSelfAction` union excludes all dangerous action types
- [ ] Meta-rules producing dangerous goals are executed by main NAR, not MetaFocus
- [ ] Governance pipeline is the ONLY path to dangerous tool execution

### For CI/CD

- [ ] `pnpm typecheck` passes (validates type-level guarantees)
- [ ] `tests/nar/rl/contract/no-bypass.test.ts` verifies no hidden paths
- [ ] Integration tests confirm MetaFocus cannot execute forbidden tools

## Related Files

| File                                      | Purpose                                             |
| ----------------------------------------- | --------------------------------------------------- |
| `src/game/Game.ts`                        | `SelfMetaGame` interface, `SafeSelfAction` types    |
| `src/game/impls/SelfMetaGame.ts`          | Implementation with safe action methods             |
| `src/focus/MetaFocus.ts`                  | Runtime guard (`assertToolAllowed`), safe execution |
| `src/governance/proposal-router-port.ts`  | Governance pipeline interface                       |
| `tests/nar/rl/contract/no-bypass.test.ts` | No-bypass verification tests                        |

## Future Extensions

When adding new self-modification capabilities:

1. Add to `SafeSelfAction` union in `Game.ts`
2. Add handler in `SelfMetaGameImpl.applySafeAction`
3. **Never** add direct tool execution to `SelfMetaGame`
4. If capability requires code modification → route through `ProposalRouter`
5. Update this document and `FORBIDDEN_TOOL_NAMES` / `ALLOWED_TOOL_NAMES`
