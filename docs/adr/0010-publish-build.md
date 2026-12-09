# ADR 0010: Publish Build — One Per-Module Emit Mechanism
## Status
Accepted
## Context
TODO16 §1.2/R3: tsdown emitted single-entry `index.mjs/.d.mts` while
packages declared per-module `./dist/*.js` subpaths that never existed;
the worktree reverted exports to `src` form (workspace resolution,
the repo norm). The publishable set is declared once in
`scripts/lib/publishable.ts` (19 packages incl. `@senars/ui`);
`exports:check` coverage derives from it. One mechanism must be
chosen per the plan — no per-package improvisation.
## Decision
Libraries (18 `@senars/*` packages): **per-module `tsc` emit**
preserving `src/` structure (`.js` + `.d.ts` per module, `module: NodeNext`-style
sibling types), driven from the publishable-set declaration. Exports
flip `src→dist` only where emitted files match the declared subpaths;
the scratch-consumer matrix (pack all, clean install, import every
subpath runtime+types, bin lifecycle vs tarball) is the verifier.
`@senars/ui`: application, not library — client entries ship `src`;
the server entry builds via the existing `ui/tsup.config.ts`, wired
into its `build` script at P2 execution (or the config is deleted
then). Vite stays app-only. `@senars/bin` joins the publishable set
(drops `private`) in the same change that proves `npx senars`.
## Consequences
### Positive
- Declared subpaths become resolvable files by construction; the
  consumer matrix, not hope, flips exports
- Mechanism reviewed once, applied by generator
### Negative
- `tsc` emit over 18 packages is slower than bundlers; accepted —
  correctness of the subpath surface outranks build speed here
## Amendment (2026-12-09, TODO16 P2 execution)
The publishable set is the **dependency closure** of the declared roots:
several roots depend on then-private packages (`@senars/admit` ->
governance/proposal/rlfp/rules/verification, `@senars/config` ->
autonomy/bag, ...), and a tarball whose dependencies cannot be
installed is not publishable. `scripts/lib/publishable.ts` therefore
declares 79 packages (19 roots + 24 closure members, `private`
dropped); membership stays closed under dependencies by construction.
Workspace-internal resolution remains source-form; the dist exports
form is generated only in the publish staging area
(`scripts/build-publish.ts`) and verified by the scratch-consumer
matrix (`scripts/consumer-matrix.ts`). `@senars/ui` stages client
`src` plus the tsup-built server entry (`ui` `build:server`).
## References
- TODO16 §1.2, P2; `scripts/lib/publishable.ts`; `scripts/verify-exports.ts`
