# ADR 0015: Explicit `esbuild` Transpiler for Workspace Components

## Status
Accepted (P2)

## Context
P0 assumed the existing `typescript` dev dependency could compile agent-authored
TS components at runtime. Inspection showed `typescript@7.1.2` (native compiler)
exports only `version` and `versionMajorMinor` — `transpileModule`,
`createSourceFile`, and the JS compiler API are absent. `esbuild@0.28.2` was
already in the lockfile and used by Vite.

`pnpm install` also failed on two stale `@senars/worlds@workspace:*` references
left by the worlds→games rename; both were corrected to `@senars/games`.

## Decision
- Add `esbuild@^0.28.2` to `@senars/capability` runtime dependencies (the single
  candidate new runtime dependency allowed by TODO.iter.1.md §8).
- `compileComponent` lives in `packages/capability/src/component.ts` alongside
  `inspectComponent` and `validateComponent`, so both `ComponentWorkspace`
  (`@senars/agent/capabilities`) and `register_tool` (`@senars/tools`) share one
  validation path without a dependency cycle.
- Compiled CJS JS runs inside `runBoundedCode` (vm-in-worker); metadata
  inspection uses `mode: 'metadata'` with zero bridge capabilities and a 500 ms
  timeout.

## Consequences
### Positive
- One transpiler, one component contract, no host compiler API assumption.
- `register_tool` compiles shadow-validated tool code and registers an executable
  bounded tool; no more `not-supported` refusal.
- Tool activation, diff, disable, rollback, and sandbox test are available over
  capability-gated `components.*` frames and the Operate Components panel.

### Negative
- A new runtime dependency is required for workspace components (off by
  default; only loaded when components are used).
