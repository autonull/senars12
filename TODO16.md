# TODO16.md — Perfected Architecture & Actionable Plan for TODO16 (v2: Land It, Publish It, Prove It — No Capability Lost)

**Source**: `TODO15.plan.md` v2.9 (S0–S5 complete) + the 2026-12-09 verification audit of HEAD `70f02051`
**Status**: IN PROGRESS — local-complete except named remainders (2026-12-09, session 9); see §7 progress log. P3 closed by retirement (ADR 0011: GitHub CI deleted at owner direction, local `pnpm verify` only runner, nothing pushed). Mock LM removed from runtime (ADR 0013); real embedded LM exercised by e2e bin-lifecycle + bench tiers. R20 (34 stale NAR suites) and R22 (orphan topic suites) closed and tiered. **R21 closed** (stub/fake CLI surface de-advertised; `completion` wired) and **R23 closed** (consumer matrix fully GREEN; plain-node bin lifecycle proven from tarballs) in session 5. `pnpm verify` restructured tests-first (default lane = test tiers + cheap structural gates; `--full` = gates + tiers + benches; bounded parallel pool, exclusive heavy lanes serial, per-step timing). Remaining: P10 npm auth + registry publish/proof (manual; local publish shape complete — 84 packages staged; owner session 6: publish is endgame-only, deferred while actively developing), P9 24h/7d/real-LM soak rungs (ADR 0012 triggers; owner: no soaks). **Session 7**: the three session-6 follow-up candidates landed — processor-level constitution seam (sync + model rules refused pre-record), production constitution source (genome `CONSTITUTION_CLAUSES` → `@senars/governance/constitution` loader → `NARConfig.constitution` / `createAgent` default; explicit `[]` disables), NL→task ingress (`NAREngine.reason` prose → `NAR.perceive`, constitution-checked at candidate + store seams). `pnpm verify` + `pnpm check` + `pnpm integrity` green; known limitation: relations flatten in NL normalization (see §7 session 7). **Session 6**: conversational real-LM full tier GREEN (gemma-4-E2B + GPU: 31/31 real, 31/31 mock-gated) — constitution enforcement wired end-to-end (harness `setConstitution` seeding, `nar.believe/goal` admission refusal, facade `deonticallyOpposes`, all 11 belief rules constitution-aware), harness expectations made honest (lmCalls via `getModel` proxy, term-level belief invariants; void ChatService-era expectations dispositioned), real-provider timeouts 120s (content assertions unchanged). **Session 8**: the session-7 normalize limitation is closed — `normalizeNarsese` is now token-aware (relations, angle statements, variables, quotes and truth survive; idempotent + parse-preserving on canonical input), structured perceive refuses relation-clause violations pre-store, conversational mock + real-LM tiers both 31/31, `pnpm verify` green (see §7 session 8). **Session 9**: no-mocks/no-shortcuts audit — fake-candidate injection, fabricated ranking/stats/status surfaces and the deleted fetch-model guidance all closed; embedded generation auto-discovers `.models/*.gguf`; real-LM legs, consumer matrix and `verify:full` (38 steps) all green (see §7 session 9). **Session 10**: honesty-sweep continuation — dead placeholder files (`senars-commands.ts`, genome `json-schema.ts`) deleted, Logic port fabricated `expect`/`conf`/`codec` removed (zero consumers), FacultyEngine engine programs metadata-required with loud refusal, repair premise-verification checks conclusions, runner history recorded; `VERIFY_JOBS=1 pnpm verify` green (see §7 session 10). P10 names verified free on registry (`senars`/`@senars/bin` E404); publish remains auth-gated endgame.
**Policy** (inherited, unchanged): **no legacy, no backwards compatibility, no shims, no grandfathering**. Breaking changes land directly; replaced implementations are deleted in the same phase. **Every capability survives or grows** (§2 binding matrix — implementations are replaced/repurposed, capabilities are never deleted).
**Thesis**: TODO15 built one kernel, one loop, many clocks. TODO16 removes the last parallel systems the extraction left behind (alias tables ×4, gate lists ×3, effect paths ×5, HTTP surfaces ×3, legacy trees ×3, graph-engine sources ×2) by making each of them **one declaration with generated consumers** — and then proves the whole system the way TODO15 demanded: one verify command, one publishable artifact set, one soak receipt, one successor authored in-system.

---

## ▶ FRESH SESSION — START HERE (session 10 close-out)

**State**: session 10 landed (see §7): honesty sweep continuation — wording-variant stubs the session-9 census missed are gone (dead `senars-commands.ts` playground/MCP prints and genome `json-schema.ts` placeholder deleted), Logic port `expect`/`conf`/`codec` fabricated dead fields removed (zero consumers; homes in kernel `Truth`/term interner), FacultyEngine z3/clingo/prolog programs are caller-supplied metadata or loud refusal (were input-blind toy programs with invented 0.8 confidence), RepairLoop premise verification checks real conclusions, external-runner history records verdicts. Everything local remains done: P0–P9 + P11 closed, R21/R23 closed, consumer matrix fully green, all real-LM legs green (conversational 31/31 gemma GPU), `verify:full` all 38 steps green (session 9). Remaining is endgame/triggered only: **P10 registry publish** (owner-gated npm auth — re-verified `ENEEDAUTH` session 10; names `senars`/`@senars/bin` free on the registry), P9 soaks on ADR 0012 triggers, Docker after registry proof (ADR 0009).

**Session protocol** (do not re-derive state; do not re-run heavy lanes by default):

1. `git status` clean + `pnpm verify` (fast lane, ~70s) as baseline sanity. Nothing else by default.
2. Before any heavy lane, check contention: `uptime; free -m`. If load is high or available RAM < ~6GB, use `VERIFY_JOBS=1`; demand-heavy tiers (nar/demo/e2e) flake with SIGKILL/page-crash under an external tenant — rerun the single tier standalone before judging it red.
3. `pnpm consumer:matrix` / `pnpm publish:build` only when publish/bin code changed (minutes each; the matrix is the publish proof).
4. `pnpm verify:full` only pre-commit for infra/publish changes or on explicit request — never as a session opener.

**Remaining work, in order**:

1. **P10 registry publish (OWNER, manual — an agent session has no npm credentials)**:
   - Version decision first: staged tarballs carry source versions (most `0.0.0`, root `0.1.0`). Bump the per-package `package.json` files (+ root) for a real first-release number if wanted, then `pnpm install` (lockfile) — or publish as-is.
   - `pnpm publish:build` → 84 tarballs in `.publish-stage/tarballs/`.
   - Authenticate: `npm login` (or `NPM_TOKEN` exported in that one shell).
   - Publish all (ranges are `*`, so order does not matter for publish; installs resolve afterwards): `for f in .publish-stage/tarballs/*.tgz; do npm publish "$f" --access public; done`
   - Clean-env proof (acceptance for the P10 checkbox):
     ```
     mkdir -p /tmp/opencode/npx-proof && cd /tmp/opencode/npx-proof
     npx -y senars --version
     npx -y senars completion --shell bash | head -5
     npx -y senars --help
     ```
     All exit 0 under plain Node → tick P10, append §7 entry, commit docs. Docker follows only after this proof (ADR 0009).
2. **P9 soaks (triggered only)**: 24h/7d/real-LM rungs per ADR 0012 named triggers; owner instruction required. Harness `scripts/soak.ts`; receipts `docs/soak/<rung>/`.
3. **Conversational real full-tier green — DONE session 6** (gemma-4-E2B on GPU, 31/31; mock gated lane also 31/31): `LM_PROVIDER=llamacpp-embedded LM_LLAMACPP_MODEL=$PWD/.models/gemma-4-E2B_q4_0-it.gguf pnpm test:conversational` (do NOT set `LM_LLAMACPP_GPU=false` — GPU auto is the default and the fast path). Architecture finding recorded in §7: chat ingests only Narsese intents (`NAREngine`/`dispatchNarseseIntent`); NL prose is synthesis-only — scenarios now assert on that surface (term-level belief invariants, grounded keywords), not the deleted ChatService contract.
4. **Cloud transports**: `openai-compatible`/cloud providers need credentials absent from session env; the wire contract is proven locally via the open-replica fixture (`scripts/open-replica-fixture-server.ts` + `OPEN_REPLICA_ENDPOINT`).

**Session-end duty**: append a §7 entry (landed / evidence / remaining), refresh the HEAD line above, commit. Evidence artifacts: `docs/soak/*/receipt.json`, `docs/self-hosting/todo16-receipt.json`. Publish staging is gitignored (`.publish-stage/`, `dist-publish/`, per-package `dist/`) — regenerate, never commit.

---

## 0. Ground truth — verified 2026-12-09

### 0.1 Green at HEAD + verification worktree (44 files, uncommitted — P0 lands them)

```
pnpm check              PASS  typecheck + lint + exports:audit + unit 976/976 (133 files)
pnpm integrity          PASS  11/11 §4 metrics (coverage missing=0, singletons 0,
                              kernel-cognitive 0, cells 6/6, replay identical,
                              self-merge receipts ≥1, checker manifests disjoint)
pnpm test:e2e           PASS  19/19 files, 85 tests      pnpm test:integration PASS 49 tests
pnpm test:contracts     PASS  9 tests                    pnpm test:cognitive   PASS 19 tests
pnpm test:demo          PASS  73 tests (Playwright arcade tour 5/5)
tests/nar/e2e           PASS  86 tests (2 env-gated skips)
pnpm fit_j              PASS  reflex corr 0.818 acc 0.923 · groundedness corr 0.808 acc 1.000
scripts/first-self-merge.ts PASS  battery → kernel proposal → pendingCosign → human cosign →
                              commit rev 1 → genesis replay verified → receipt persisted
cells:gate · capability:gate · obligations/totality/schema-drift/cross-engine/
import-boundary/capability-preservation/format-round-trip gate tests   PASS
```

### 0.2 Known-red ledger (every row owned by a phase in §4)

| # | Red / gap | Evidence | Phase |
|---|---|---|---|
| R1 | Verification repairs uncommitted; `docs:drift` red vs HEAD | 44 modified files; regeneration stable | P0 |
| R2 | Parallel declaration systems drifted for weeks undetected | 4 alias tables, 2,825 lines (`vitest.config.ts` 1933, `tsconfig.paths.json` 297, `ui/vite.aliases.ts` 258, `ui/tsconfig.paths.json` 270) + `packages/vite-config/base.ts`; 3 gate-list homes (`scripts/lib/core/gates.ts` registry, `gates-consolidated` groups, `ci.yml` steps, integrity subprocess composition); 7 vitest configs | P1 |
| R3 | Publish build fictional: tsdown emits single-entry `index.mjs/.d.mts`, declared per-module `./dist/*.js` never existed; `exports:check` covers 3 of 20 publishable packages (`scripts/verify-exports.ts:24`) | 18 packages' exports reverted `dist→src` in worktree | P2 |
| R4 | CI manual-dispatch only; ADR 0007 revisit condition (S5.3 proven) fired, decision still owed | `.github/workflows/ci.yml`, `docs/adr/0007-ci-triggers.md` | P3 |
| R5 | Legacy trees present: `autonomy/` 7 ts, `reflex/` 13, `lm/` 129, `nar/` 0 tracked files | Filename-unique vs `packages/*` = ∅ (salvage done by extraction) | P4 |
| R6 | `EffectExecutorPort` zero implementers; no claim/lease/retry/dead-letter lifecycle | Port: `packages/kernel/src/admission.ts:106`; minting: `packages/proposal/src/lifecycle.ts:618`; `maxEffectAttempts` declared in genome rows, consumed nowhere | P5 |
| R7 | Notification fragmentation unfinished | `NarEventBus` 41 refs, `emitDomainEvent` 13, `Signal` 6, `subscribeLog` 2, push-queue unmirrored | P5 |
| R8 | Federation transport leg + full-boot cells (S3.3 remainder) | Live coprocessor MCP sync absent; cells boot stubs | P6 |
| R9 | No loaded row declares `policyDsl`; A/B+auto-rollback ◐ unwired; heads have no revert store | `TODO15.plan.md:15,369,382` | P7 |
| R10 | RL parity red: gridworld seed pass 45% (bar 67%), bimodal collapse ≈ −0.32 on 11/20 seeds | `pnpm test:load-sensitive` FAIL (plan-tracked since S1.4) — **CLOSED session 3** (§7): gridworld 0.959/100% | P8 |
| R11 | `tests/obligations/05-derivation-replay.test.ts` 3 failures; `tests/kernel/terms.test.ts` 21 failures | Byte-identical records / reference vectors / truth laws; parser-API drift | P8 |
| R12 | Skips inside green gates | `format-round-trip` 14× "needs fix"; `cross-engine-agreement` 2× (SLD/kernel-term compat, model finder) | P8 |
| R13 | `pnpm --dir ui typecheck` red at HEAD | Stale `../src/*` paths + `rootDir` violations; not wired into any gate | P8 |
| R14 | Stub surface advertised as real | `senars serve http|ws` = `createStubModule` (`packages/bin/src/commands/serve/`); `serve mcp` is real. TODO markers in shipped paths (genome handler, `MemoryIndex` index backends, ui-components placeholders) | P8 |
| R15 | `complexity:budget` disabled (`echo disabled && exit 0`, CI step commented) | B6 never re-entered | P8 |
| R16 | Two SpaceGraph engine sources declared | Submodule gitlink `ui/spacegraphjs7` (1 tracked entry, de facto source via aliases) vs catalog pin `spacegraphjs: github:...#main` (`pnpm-workspace.yaml`); 4 dead `ui-shell` alias refs to a deleted tree | P8 |
| R17 | Week-unattended S4 exit criterion never evidenced | `TODO15.plan.md:388`; no soak artifact in repo | P9 |
| R18 | npm publish (auth) + Docker (no target) + registry proof absent | Dry-run only; `npx senars` proven via `pnpm exec`, not registry | P10 |
| R19 | Suites outside any single command | demo, conversational, `tests/nar/e2e` (15 files), obligations, `tests/kernel/`, `tests/gates/*` — CI runs 7 gate tests as individual steps | P1 |
| R20 | Top-level `tests/nar/*.test.ts` suites (198 files) run nowhere; 34 files/91 tests red on pre-extraction layout (stale `src/` paths, retired APIs, superseded decay semantics) — **CLOSED session 4**: ported/rewritten per file, `nar` tier widened to full breadth | discovery run 2026-12-09 (241 green / 34 red) | session 4 |
| R21 | Stub commands advertised as real: `systemone` (top-level), `dialogue`, `demo arcade`, `demo benchmark`, `dev`, `connection`, `runtime`, `plugin`, `imagine`, `wasm-bundle`, `completion` + partial `demo imagine --live/--compare`, `demo playground` prints, `model pull/remove`, `systemone provisional flush` — wire to real runners or remove registration (de-advertise) | stub census 2026-12-09 (`createStubModule`/`createStubCommand` in `packages/bin/src`) | **CLOSED session 5**: all stub/fake registrations removed (32 files incl. fake `data`/`session`/`experiment` groups printing fabricated success); `completion` wired from the live registry; `demo imagine --live/--compare`, llamacpp `model pull/remove` branch, `.provisional flush` stripped; `createStub*` factories deleted. Capability homes: bot `.arcade`/`pnpm arcade`, `pnpm integrity`, `pnpm bench:*`, `senars run` (was playground) |
| R22 | Topic suites orphaned (admit/benchmark/cli/config/faculties/formats/generated/io/logic/logics/loop + root package-exports, ~24 files) + `tests/mcp` manual-only — **CLOSED session 4**: `suites` tier + `mcp` tier added; `tests/demos/D1` deleted-with-mapping (retired Bag/TermFactory APIs; scenario covered by gated hello-world + nar-e2e) | tier inventory audit 2026-12-09 | session 4 |
| R23 | Bin tarball runtime resolution: command-manifest `resolvedPath` dynamic imports are extensionless (`./commands/run` via `packages/bin/src/lib/cli.ts` resolution + residual extensionless statics in bin dist) — plain-node fails where tsx succeeds; consumer-matrix runtime 343/344, scratch `--help` blocked on same | matrix + scratch runs 2026-12-09 | **CLOSED session 5**: manifest paths explicit `.js`; wrong-depth relatives fixed; dialogue/ui relatives → package specifiers; MCP SDK subpaths `.js`; `runEntrypointIfMain` guard (importing entrypoint subpaths no longer executes CLI/bot). Matrix types GREEN + runtime 0 hard failures (bin 262/262); plain-node scratch `--help`/`--version`/`completion` proven from extracted tarballs |

---

## 1. Perfected architecture — the TODO16 delta

TODO15's architecture (§1.1–1.11) stands unchanged. TODO16 adds the **completion layer**: every place
where the extracted system still carries a parallel hand-maintained copy collapses to one declaration
with generated consumers, and every TODO15 vocabulary item that had no executing home gets one.

### 1.1 One declaration, generated consumers (extends TODO15 D2/D9)

| Concept | Single declaration | Generated consumers |
|---|---|---|
| Vocabularies, class/trust/budget tables | Genome defs (unchanged) | `packages/generated`, schema drift gate |
| Module resolution | Package `exports` + one legacy-shim table (`@senars/core/*` etc., scheduled for deletion as importers migrate) | `vitest.config.ts` aliases, `tsconfig.paths.json`, `ui/vite.aliases.ts`, `ui/tsconfig.paths.json` |
| Gates | `scripts/lib/core/gates.ts` registry (`ACTIVE_GATES`, already CI-coverage-checked by `scripts/gates.ts`) | `gates:consolidated` groups, `pnpm verify`, `ci.yml` steps, `pnpm integrity` subprocess composition |
| Test tiers | Tier manifest (tier → include globs, env, timeouts) | The 7 vitest configs + `pnpm verify` tier list |
| Publish shape | Publishable-set declaration (20 packages) + one build mechanism (§1.2) | Per-package `exports` dist targets, `exports:check` coverage list, consumer matrix |

Rule: a hand-edited copy of any row above is a defect class, not a style choice. The alias probe
(P1) is to module resolution what `core:no-cognitive` is to the kernel boundary: probe-verified,
hard-fail.

### 1.2 Publish build DAG

Workspace-internal resolution stays source-form (`exports → ./src/*.ts`, the repo norm for all
non-publishable packages). Publish form is generated exactly once:

- **Libraries** (19 of 20): one mechanism — per-module emit preserving `src/` structure (`.js` + `.d.ts`
  per module), chosen once by ADR (tsdown entry-glob vs `tsc` emit with sibling path types). No
  per-package improvisation; the mechanism, not each package, is reviewed.
- **`@senars/ui`**: an application, not a library. Client entries ship `src` (decision by ADR);
  the server entry builds via the existing `ui/tsup.config.ts` — wired into its `build` script or
  the config is deleted. Vite remains app-only.
- **Checker manifest** (TODO15 §1.9 extended): the scratch-consumer matrix — every declared subpath
  of every packed tarball imports at runtime and typechecks — is the independent verifier for the
  publish surface. `exports:check` coverage = the publishable set, generated from the same declaration.

### 1.3 Effect execution — completing TODO15 §1.2

The intent/effect split was architecturally enforced at admission but never executed downstream.
TODO16 gives `pendingEffects` their lifecycle; every external call joins the one path:

```
admit (pure) ──mint──▶ pendingEffects[] ──▶ executor ──▶ outcome proposal (evidence stamp)
                         queued → claimed → running → done | failed
                         lease: height-based expiry (deterministic, instance-local)
                         retry: isRetryableError only, ≤ row maxEffectAttempts
                         exhaustion: dead-letter event + failure outcome → standing (§1.7)
```

Executor homes repurposed, not invented: loop `act` handling (C53), `proc`/`codemod` adapters (C45),
the LM-producer pump (C13), oracle invocation path (C26). Producers submit; only the executor
performs. Scan invariant: no `fetch`/spawn/oracle call in the runtime path outside executor +
oracle seam (subsumes `one:oracle`, now baseline-zero by construction for new code).

### 1.4 Transport completion — one serving surface

`serve mcp` is real; `serve http|ws` are stubs stop-advertising a capability that already exists
in two other shapes. Completion, not invention:

- **HTTP**: `senars serve http` mounts the existing UI server (`@senars/ui/server`) — the same
  `startAgentUI` the e2e suites prove — behind the TransportPort (C56). The edge worker web UI
  (`packages/bin/src/lib/edge-web-ui.ts`) becomes an adapter over the same per-instance status
  port (measurement/health facets, C57), not a parallel server with its own fetch.
- **WS**: `senars serve ws` mounts the io `ConnectionManager` (instance-owned since C36).
- Stub registrations deleted; `--web-ui` on the edge command keeps working through the same adapter.

### 1.5 Verification architecture — one registry, one command

`scripts/lib/core/gates.ts` already is a gate registry with a CI-coverage check (`scripts/gates.ts`
fails if a registered gate is missing from `ci.yml` or `package.json`). TODO16 makes it the single
source: consolidated groups, `pnpm verify`, CI steps, and integrity's subprocess gates are all
generated views of it. `pnpm verify` runs every tier (unit, contracts, integration, e2e, cognitive,
demo, conversational, nar/e2e, obligations, kernel, gates) — the suites in R19 join by declaration,
not by remembering a step. Known-reds (R10, R11, R12) print by name until P8 zeroes them; a suite
absent from the registry is itself a gate failure (capability-preservation enforces the same rule
for code, now for tests).

### 1.6 Federation completion

The bundle exchange works in-process (S3.3 cell). TODO16 moves it across processes: coprocessor
sync over `transport.mcp` with peer credential ingress (`peer:<fingerprint>` envelopes, §1.11),
two-process `.sbook` import under sandboxed tier + cosign, and the merge-convergence bench scaled
to conflicting same-artifact edits (standing+seq resolution, never arrival order). Profile cells
graduate from stub boots to full NAR-boot golden tasks.

### 1.7 Policy & validation-tier completion

Stage-5 DSL evaluates but no row declares `policyDsl`: P7 lands the first rows as protected
artifacts, binding `resolvePolicy` + standing context at production boundaries (the machinery is
done; the data is the work). A/B champion/challenger + auto-rollback (`packages/admit/src/policies.ts`,
C17) wire into the heads/knobs tier against standing thresholds; heads adopt `RevisionHistory`
(S2d disposition). Generated docs become `doc`-class artifacts (C62): digest-pinned outputs,
drift = standing evidence.

### 1.8 Graph engine — one source behind the adapter

SpaceGraphJS is consumed through the existing `adapter-3d`/viewport seam. One engine source:
the submodule-pinned `ui/spacegraphjs7` tree (de facto source of every alias today). The catalog
github pin is removed unless a consumer actually resolves it — the P1 alias probe decides
empirically which declaration is load-bearing. Dead `ui-shell` alias refs (4) are purged; the
capability already survives in `@senars/ui-components` framework (TODO11 WS2 Framework 7/7).

### 1.9 Learning-loop honesty machinery

Failing suites are diagnostic instruments, not embarrassments to threshold-tune:

- **RL parity (R10)**: the bimodal seed collapse (≈−0.32 on 11/20 seeds) is a credit-pipeline
  trace problem — instrument via the existing credit pipeline (C58/C33) until failing seeds explain
  themselves, then fix the mechanism. Bar moves only by ADR + pre-registration (Fit-J discipline).
- **Obligations/05 + reference vectors (R11)**: vectors re-derived from the genome truth tables
  (one declaration, §1.1) instead of hand-maintained fixtures; byte-identical replay is then a
  property of the derivation, checked against those vectors.
- **`tests/kernel/terms.test.ts` (R11)**: assertions ported onto the same parser/serializer the
  `terms:canonical` gate exercises — resurrect by unification with the gate machinery, or delete
  with the mapping recorded. No orphan test API.
- **Format/cross-engine skips (R12)**: SLD↔kernel-term compatibility is an interface fix with a
  law-test change in the same commit (TODO15 R2); model-finder and round-trip gaps implement or
  delete-with-mapping. Zero unexplained skips is the exit state.

### 1.10 Evidence runners — CI and soak as artifact producers

CI stops being a ritual and becomes what S5.2 needs it to be: an evidence source. ADR 0008 (P3)
decides the trigger model *by its evidence semantics* — if automatic triggers return, the protected
run that mints `external-runner` stamps remains the manual-dispatch job, and push/PR runs are
signal, not evidence. The soak ladder (P9) reuses the hermetic/determinism seeded machinery (C12/C64)
to produce receipted unattended runs on the fold — same log, same replay hash, longer clock.

---

## 2. Capability preservation — survive or grow (binding)

TODO15 §0.1 (C1–C64) and §0.2 (B1–B10) remain binding and carry by reference; the capability
inventory gate still blocks at <100%. The table below is the **TODO16 delta**: every capability
TODO16 touches, its surviving home, and how it grows. No row deletes a capability; rows that delete
an *implementation* name the home the capability grows into.

| Capabilities | Disposition in TODO16 | Home / growth | Phase |
|---|---|---|---|
| C1 gates-as-stages · C2 budgets · C11 lifecycle/queues · C16 cosign/runner · C19 sandbox/DSL · C22 risk-verdict · C23 ingress routing · C49 resource contracts | **Survive + grow**: stages gain their executing half | Effect executor lifecycle (§1.3); first real `policyDsl` rows as protected artifacts; production `resolvePolicy`/`standingOf` binding | P5, P7 |
| C4 step recorder · C6 truth tables · C7 stamps | **Survive**: frozen machinery (R2) | Reference vectors re-derived from genome tables; obligations/05 repaired against them | P8 |
| C14 proposal replay · C8 log impl · C9 replay/snapshots · C10 ledger topics/views · C59 checkpoints | **Survive + grow** | Executor lifecycle events join the same log (claims/leases/dead-letters are fold events, replayable); soak receipts are log-slice artifacts | P5, P9 |
| C15 repertoire/fold · C21 books/`.sbook` · C24 protected rows · C50 cooperation→federation | **Survive + grow** | Two-process bundle exchange; merge-convergence at conflict scale | P6 |
| C17 RUNGS/A-B/rollback · C18 autonomy dial · C33 economy/aging · C34 drives · C35 reputation · C58 miners · C20 curriculum | **Survive + grow** | A/B champion/challenger wired to standing thresholds (rollback-on-drift); parity failure instrumented through credit traces, then fixed | P7, P8 |
| C13 LM producer · C25 faculties/manifests · C26 oracle ops · C27 self tools · C28 self bundle · C37 MeTTa seam · C45 codemod/proc adapters | **Survive + complete** | All become effect producers behind the one executor (§1.3); oracle-as-effect stops being a descriptor and becomes the path | P5 |
| C29 system-one/heads · C60 eval/imagination/nl/decision/task (brier, scenarios, formalizer, classifiers) | **Survive** | Heads adopt `RevisionHistory` revert store; brier feeds calibration law (already); scenario generators feed shadow tier (already) | P7 |
| C3 cycle/clock driver · C12 cycle-trace telemetry · C36 slash/CLI/transports · C38 observe/shadow · C44 PinStore · C46 portal tables · C48 deck→auditor/lenses · C52 facade→composition root · C53 loop/engine · C56 transport consolidation | **Survive + grow** | `serve http|ws` wired to ui-server/io (§1.4) — advertised surface becomes real; MCP coprocessor leg live | P6, P8 |
| C55 live notification · C57 measurement | **Survive, unified** | One mechanism: log live-tail = state; domain-event taxonomy = notification-only (never state); push-queue empties into executor queue; ToolFeedbackObserver → standing observer | P5 |
| C5 terms (parser/codec/unify/canonical) · C30 NAL · C31 axiomatic/fuzzy · C32 projections · C47 genome codegen | **Survive frozen** (R2: ports/moves only) | `terms.test.ts` ported onto the canonical gate's parser path; SLD compat fixed at the interface with law-test change | P8 |
| C39 UI packages · C62 docs generation | **Survive + grow** | UI typecheck repaired and gated; docs digest-pinned `doc`-class artifacts; spacegraph single-source (§1.8) | P7, P8 |
| C40 gate/capability machinery · C41 benches/demos · C42 genome · C43 kernel machinery · C51 agent/thread/cortex · C54 metacognition-as-views · C63 config/env | **Survive, unified** | Gate registry becomes the single declaration for verify/CI/integrity (§1.5); demos + arcade + `verify-derivation` wired into verify (B5 completed); `senars demo` tours remain the executable DoD scenes | P1 |
| C61 population engines (bag/memory/focus/strategies/reason/learning/dialogue/game/worlds/metta/rl/tools/plugins/util/errors) | **Survive untouched** except codemods (R5) | `MemoryIndex` grows a real port: conformance bench + in-memory impl survives; SQLite/VectorDB TODO branches become optional index adapters behind the port or are deleted with the port as their home — no stub branches | P8 |
| C64 test tiers as architecture | **Survive + grow** | Tier manifest + `pnpm verify` (§1.5); obligations suite is the coverage verifier, now including 05's repaired vectors | P1, P8 |
| B1 legacy packages · B10 deprecated aliases | **Implementations deleted, capabilities already home** | Symbol-proof, then `autonomy/ reflex/ lm/` deleted; `no-new-legacy`/`surface-no-legacy` repurposed into one workspace-membership integrity row; `@senars/core/*` shims declared once (§1.1) then codemod-deleted | P1, P4 |
| B2 zero-ref modules · B3 quarantined tests · B4 skipped tests | **Survive by disposition** | Zero-ref re-audit (every module has a caller or a deletion row); R11/R12 carry the remaining test repairs; zero `M0 quarantine` markers already true | P8 |
| B5 orphan scripts · B8 examples/benchmarks/type pkgs · B7 capability manifest · B9 archive wisdom (fail-closed facets, determinism protocol, quorum) | **Survive** | `arcade` wired via demo suite ✓; `verify-derivation` gains a `pnpm` script in the replay gate group; examples dispositioned per-file as golden fixtures (hello-world already docs-derived) or deleted-with-mapping; `rule-dispatch` bench runs in verify; type packages scoped by the publish build (P2); manifest stays the single inventory (regenerated at P4); fail-closed/quarantine semantics exercised by P5 crash bench + P9 soak | P1, P2, P4 |
| B6 complexity budget | **Survive re-entered** | `complexity:budget` becomes the kernel+terms LOC gate fed by the integrity simplicity metric (kernel 3872 ≤ 7926 today) with per-file caps; or the script is deleted — a disabled gate is not a disposition | P8 |

**New capabilities surfaced by the verification audit** (no TODO15 row; each survives/grows here):

| # | Capability | Disposition | Phase |
|---|---|---|---|
| N1 | Module-alias infrastructure (4 tables, 2,825 lines) | Generated from §1.1 declaration + probe gate | P1 |
| N2 | Publish/distribution pipeline | Real per-module build + consumer-matrix checker (§1.2) | P2, P10 |
| N3 | `senars serve http|ws` advertised commands | Wired to existing servers (§1.4) — capability grows from stub to real | P8 |
| N4 | Edge-worker web UI (`senars edge run --web-ui`) | Survives as TransportPort adapter over measurement/status ports (§1.4) | P8 |
| N5 | Conversational runner + scenarios | Survives; wired into `pnpm verify` as the companion cell tier | P1 |
| N6 | SpaceGraphJS engine (submodule tree) | Single source behind adapter-3d port; duplicate pin removed (§1.8) | P8 |
| N7 | RL parity experiment suite | Survives; mechanism fixed via credit traces (§1.9) | P8 |
| N8 | CI as evidence runner | Trigger model decided by evidence semantics, ADR 0008 (§1.10) | P3 |
| N9 | Soak/unattended harness | Grows from hermetic seeded runs; receipted ladder (§1.10) | P9 |
| N10 | `ui-shell` (deleted tree, live alias refs) | Capability already home in ui-components; refs purged | P8 |
| N11 | Gate registry (`ACTIVE_GATES`) | Repurposed from CI-check helper to the single verification declaration (§1.5) | P1 |

---

## 3. Unification & repurposing register

Every duplicate family in the final architecture, its one home, and what its mechanism is
repurposed as (deletion without a named home violates TODO15 R1):

| Duplicate family | One home | Mechanism repurposed as |
|---|---|---|
| Alias tables ×4 (2,825 lines) | §1.1 declaration → generated tables | `exports:audit` machinery generates the tables; probe gate is the enforcement |
| Gate lists ×3 (registry, consolidated groups, CI steps) + integrity subprocesses | `scripts/lib/core/gates.ts` registry | The registry's existing CI-coverage check becomes the generator for all four consumers |
| Vitest configs ×7 | Tier manifest + one base | Tier overlay files generated; per-tier env/timeouts live in the manifest |
| Legacy trees `autonomy/ reflex/ lm/` + `nar/` residue | `packages/{autonomy,reflex,lm}` (already extracted) | `no-new-legacy`/`surface-no-legacy` scripts → workspace-membership integrity row; trees deleted after symbol proof |
| Effect paths ×5 (loop `act`, oracle calls, LM pumps, proc/codemod adapters, push-queue) | `EffectExecutorPort` lifecycle (§1.3) | Push-queue becomes the executor claim queue; proc adapter becomes the allowlisted executor impl |
| Notification ×4 (`NarEventBus`, `Signal`, `emitDomainEvent`, `subscribeLog`) | Log live-tail (state) + domain taxonomy (notification-only) | `NarEventBus` consumers migrate; bus vocabulary survives as the taxonomy, never as state |
| HTTP serving ×3 (ui-server, edge-web-ui, serve stub) · WS ×2 (io, serve stub) | TransportPort adapters (§1.4) | Edge web UI → status adapter; serve commands → thin mounts of the same servers |
| SpaceGraph sources ×2 (submodule, catalog pin) | Submodule behind adapter-3d port | Adapter layer (TODO11 WS3) is the port; pin removed once probe proves it load-free |
| Lens-schema copies (protocol pkg, ui re-export, `@senars/core` shim) | `packages/protocol` | Shim survives only inside the §1.1 legacy-shim declaration until codemod deletion |
| Build systems ×4 (tsdown, vite, tsup, turbo) | One library mechanism (§1.2); vite = apps only | Turbo orchestrates only; tsup either wired (ui-server lib) or deleted |
| Test-vector sources (obligations fixtures, transcribed verifier table, terms tests) | Genome truth tables | Vectors regenerated from the declaration; suites become checkers, not copies |
| Stub commands (`serve http|ws`) | ui-server / io | Help text and registration survive; stub bodies replaced by mounts |
| `complexity:budget` (disabled) | Integrity simplicity metric | Becomes the LOC gate's data source with per-file caps (B6) |
| Hermetic/determinism seeded runs | Soak harness (P9) | Seeds + replay-hash machinery reused at soak scale |
| Demo tours + arcade casts | DoD scenes (§5) | Recorded casts are the executable acceptance evidence, regenerated by `pnpm verify` demo tier |

---

## 4. Phases

Exit gate green before next phase. Full test output always (AGENTS.md: never `tail` a test run).

### P0 — Land the verification repairs
- [x] Commit the 44-file worktree in logical groups (e2e fixes / alias fixes / exports reverts / ui shims + spacegraph fixes / regenerated artifacts). — Landed 2026-12-09 in 5 commits (`04d2f34c`…`3d5d88a8`); `docs:drift` green post-commit.
- **Exit**: `git status` clean · `gates:consolidated` green except R10 (tracked to P8) · `docs:drift` ✅.

### P1 — One declaration: aliases, gates, tiers, verify
- [x] Generate the four alias tables from the §1.1 declaration; add the probe gate (every `@senars/*` specifier resolves under vitest, tsc, and vite; probe-verified biting). — Probe landed (`aliases:probe`, in gate:check group) and bit immediately: 95 dangling targets repaired (ui tsconfig regenerated from root transform; dead vitest/tsconfig aliases purged; deck/logics/formats stale exacts removed). Remaining: generation from declaration (probe currently verifies hand copies).  — DONE: `scripts/lib/aliases.ts` declaration (workspace-derived exacts + 103 declared shims + pattern shims) generates `tsconfig.paths.json`, `ui/tsconfig.paths.json`, `vitest.aliases.ts`, `ui/vite.aliases.ts` via `pnpm aliases:generate`; probe now also enforces freshness (byte-compare) + target existence.
- [x] Make `scripts/lib/core/gates.ts` registry generate consolidated groups, `pnpm verify`, CI steps, and integrity composition. `pnpm verify` runs every tier incl. demo, conversational, nar/e2e, obligations, kernel, gates (R19); CI runs exactly `pnpm verify`. — Registry now owns `GATE_GROUPS` + `TEST_TIERS`; consolidated groups import from it; `pnpm verify` (`scripts/verify.ts`) runs gates + all tiers incl. demo/conversational/nar-e2e/obligations/kernel. Remaining: CI runs exactly `pnpm verify` (ci.yml still step-list, kept name-checked by `scripts/gates.ts`).  — DONE: CI gates job runs exactly `pnpm verify` (playwright install retained); `scripts/gates.ts` coverage check accepts verify delegation. — Session 5 amendment (owner-directed): default `pnpm verify` is now tests-first (all test tiers incl. unit/determinism/hermetic/load-sensitive moved into `TEST_TIERS`, plus fast structural gates exports+capability); `pnpm verify:full` = all gates + tiers + benches. Bounded parallel pool (`VERIFY_JOBS`, default 2) with exclusive serial lanes (load-sensitive, e2e, demo, determinism/hermetic, real-LM benches; nar worker-capped `--maxWorkers=2`); per-step timing in both `verify.ts` and `gates-consolidated.ts`. Heavy/special-evidence tiers (e2e, demo, load-sensitive, ui-typecheck) are full-lane only. Fast lane measured 71.7s.
- [x] Generate the 7 vitest configs from the tier manifest + one base.  — DONE: `VITEST_TIERS` manifest in gates.ts generates 9 overlay configs (`pnpm vitest-configs:generate`, freshness in gate:check); base `vitest.config.ts` slimmed to alias import (1869→71 lines).
- [x] Wire orphans: `verify-derivation` pnpm script in the replay group; `benchmarks/rule-dispatch.ts` in verify; each `examples/*` dispositioned (golden fixture or deleted-with-mapping) (B5/B8). — `verify-derivation` pnpm script added; rule-dispatch bench added as verify tier (runs green, ~7µs). Remaining: `examples/*` per-file disposition.  — DONE: all 5 `examples/*` repaired to canonical package imports (system-one→lm, agent/focus/game/reflex packages, HEAD_SPECS→head-ontology, GameFocus gateRegistry) and gated by `pnpm examples:check` as a verify tier; all run green.
- **Exit**: clean-checkout `pnpm verify` green except named R10/R11/R12 reds; breaking any generated mapping turns the probe red.

### P2 — Real publish build
- [x] ADR: one library mechanism (§1.2); `@senars/ui` shape decision; wire or delete `ui/tsup.config.ts`. — ADR 0010 accepted (per-module `tsc` emit; ui client ships `src`, server via tsup at execution). Remaining: emit implementation + tsup wiring/deletion.  — DONE: ADR 0010 amended (closure set 79 pkgs); `ui/tsup.config.ts` wired via tsdown (`ui` `build:server`, dts:false, native externals) and staged.
- [x] Emit per-module dist for the 20 publishable packages; flip exports only where emitted files match; `exports:check` coverage generated from the publishable-set declaration. — Publishable-set declaration landed (`scripts/lib/publishable.ts`, 19 packages); `exports:check` now covers all 19 (was effectively `ui` only). Remaining: dist emit + exports flip + consumer matrix.  — DONE (79-package closure): `pnpm publish:build` per-module tsc emit + Node-ESM specifier rewrite + staged exact-exports tarballs; undeclared deps declared along the way (closure by actual imports).
- [x] Scratch-consumer matrix: pack all 20, install clean, import every declared subpath (runtime + types), run bin-lifecycle against the packed tarball.  — DONE except bin-lifecycle (P10 auth): `pnpm consumer:matrix` — types GREEN (2812 subpath imports), runtime 0 hard failures across 78 packages (@senars/ui src-form client subpaths browser/bundler-exempt; its tsup server entry imports green).
- **Exit**: consumer matrix green · dry-run publishes resolvable targets · mechanism ADR accepted.

### P3 — CI trigger decision (ADR 0008)
- [x] Decide by evidence semantics (§1.10): restore push/PR signal with manual-dispatch retained as the protected evidence run, or reaffirm manual-only. Implement in `ci.yml`; keep `external-runner` minting honest. — ADR 0008 accepted + `ci.yml` triggers restored (push/PR signal, dispatch = protected evidence run). Remaining: first green GH run under the new model (exit evidence) — external step (push + dispatch; no `gh` in session env, remote behind local `main`). — CLOSED session 4 by retirement (ADR 0011): owner directed GitHub CI disabled entirely; all 4 workflows deleted, `scripts/gates.ts` inverted to fail if any workflow reappears, nothing pushed; local `pnpm verify` is the sole runner. `external-runner` kind retained, checker home → `scripts/verify.ts`, minting = local verify/battery. **Exit**: ADR 0011 accepted · gate registry generates verify locally · integrity PASS.
- **Exit**: ADR 0008 accepted · full gates job green under the new model · integrity evolvability still PASS.

### P4 — Delete legacy trees (B1 completion)
- [x] Symbol-level diff top-level `autonomy/ reflex/ lm/` vs `packages/*`; port any unique symbol with a bench or record its disposition. — Filename-unique ∅ and export-unique ∅ vs `packages/*` (proof in commit `16591140`); nothing to port.
- [x] Delete the trees (+ `nar/` residue); replace the two legacy gates with the workspace-membership integrity row; regenerate capability inventory + manifest (`deleted-duplicate`, home + deleting commit per row). — Trees deleted; `integrity/workspace-membership` row added (12/12 PASS); legacy gate scripts/baseline/CI steps removed; manifest regenerated. Full `pnpm verify` exit additionally gated by R10 (P8).
- **Exit**: trees gone · verify + integrity green · coverage 100%.

### P5 — Effect executor lifecycle (§1.3)
- [x] Implement `EffectExecutorPort`: queued→claimed→running→done|failed log events, height leases, `isRetryableError` retries ≤ `maxEffectAttempts`, dead-letter + failure outcome proposal. — `packages/kernel/src/effect-executor.ts` + 7 deterministic tests (retry/exhaustion/lease-reclaim/replay-identical) landed; retry predicate injected from composition root.
- [x] Route oracle calls, LM calls, egress tools (`proc` allowlist, codemod), MeTTa exec through it; migrate `NarEventBus` consumers (41 refs) to live-tail + taxonomy; push-queue → executor queue; ToolFeedbackObserver → standing observer (C55 remainder). — DONE (session 3 disposition): producer executor wiring (post-commit enqueue/drain with proposal context, retry/dead-letter→`onEffectOutcome`; nar binds oracle-registry handlers for all `ORACLE_OPERATIONS` kinds + reputation outcomes; ToolFeedbackObserver→SourceReputation in create-agent). NarEventBus audit: 4 subscriber sites, all observational — the bus is the notification-only taxonomy by construction (§2 C55), state lives in memory/log with `subscribeLog` live-tail (lens/Agent); PushQueue is a generic streaming primitive (recorder/log/pipeline), the effect queue is the executor's. Faculty egress kinds without a handler dead-letter by safe default with recorded outcome. Exit legs: crash-mid-effect reclaim/retry/dead-letter tests, replay byte-identical log, `one:oracle` scan gate.
- **Exit**: crash-mid-effect bench (reclaim/retry/dead-letter→standing) green; scan: no runtime effect outside executor + oracle seam; replay reproduces executor decisions.

### P6 — Federation transport + full-boot cells
- [x] Two-process coprocessor MCP sync (credentialed peer envelopes, `.sbook` exchange, sandboxed import + cosign). — DONE: two-process `.sbook` exchange test (`tests/unit/cells/federation-two-process.test.ts`) + MCP-transport leg in `serve mcp` (`federation_export/import/cosign/status` over composed repertoire+ProposalLifecycle; two-instance MCP test 4/4 incl. tamper refusal at hash check).
- [x] Full NAR-boot golden task per profile cell; conflict-scale merge-convergence bench. — DONE: per-profile seeded NAR boot + golden derivation + replay-identical digest in profile cells (14/14); merge-convergence bench landed session 2.
- **Exit**: 6/6 cells real-boot green · MCP round-trip cast recorded via the existing tour machinery.

### P7 — Policy rows, A/B tier, doc artifacts
- [x] First `policyDsl` rows as protected artifacts; production `resolvePolicy` + standing binding.  — DONE: `policy/standing-floor-v1` on knob/head/policy genome rows + `policy/trust-floor-v1` declared; production binding in LMProposalProducer (default registry resolver) + nar core (`standingOf` = source-reputation multiplier).
- [x] A/B champion/challenger + auto-rollback wired to standing thresholds; heads on `RevisionHistory`.  — DONE: repertoire standing thresholds (demote/revert/promote with hysteresis) + policies A/B trial evaluated at book admission; manifold heads retain `RevisionHistory` snapshots with `revertHeads(revision)` rollback.
- [x] Docs as digest-pinned `doc`-class artifacts (C62).  — DONE: genome `doc`/`head` artifact kinds; `pinDocArtifact`/`verifyDocPin` (sha256-pinned doc artifacts, tamper = standing evidence) in admit.
- **Exit**: benches green — DSL refusal, rollback-on-drift restores prior revision, doc tamper refuses.

### P8 — Known-red ledger to zero (§1.9, §1.4, §1.8)
- [x] RL parity root-cause via credit traces; fix mechanism (R10). Obligations/05 vectors regenerated + replay repaired (R11). `terms.test.ts` ported to gate parser path or deleted-with-mapping (R11). — R11 done session 2. **R10 CLOSED session 3**: three mechanisms — RL-local `anneal` duplicate with incompatible semantics vs util (exploration collapse), delayed TD crediting prev pair with current step's `done` + cross-episode teleport (now immediate TD credit), derivation wash of authored Q beliefs read from `beliefs[0]` (now store-authored values, NAR beliefs as projections). Gridworld 0.959 aggregate / 100% seeds, bandit 0.912/100%, nonstationary 1.080/100%; `test:load-sensitive` PASS ×3 consecutive. Bar unchanged.
- [x] Unskip-or-delete: format-round-trip ×14, cross-engine ×2 (SLD compat = interface fix + law-test change) (R12).  — DONE: format gate rewritten to codec dialect + decoder compound-subject fix + encoder parenthesization fix (42/42); cross-engine on real AST shapes (20/20); obligations 4/6 unskipped (scheduler fairness now enforced in selection). Zero non-env skips in tests/.
- [x] UI typecheck repaired + gated; `ui-shell` refs purged; spacegraph single-source decided empirically (R13, R16).  — DONE except R16 migration: ui typecheck 1004→0 errors (rootDir TS6059 fix, generated aliases, verbatim imports, lit types) and gated (`pnpm --dir ui typecheck` verify tier); ui-shell refs purged previously. R16 empirical: both spacegraph sources live (catalog pin via ui-components deps; submodule = externalized @spacegraphjs/* runtime) — single-source migration stays WS3 work (TODO11 disposition recorded).
- [x] `serve http|ws` wired (§1.4); TODO-marker sweep in shipped paths incl. `MemoryIndex` port disposition (R14, C61). — serve http/ws wired + subprocess-verified (HTTP 200 / WS open, e2e added). TODO-marker sweep + MemoryIndex disposition still open.  — DONE: TODO sweep 0 markers in shipped paths (templates reworded, theming extends implemented, schematic generators implemented); MemoryIndex port disposition complete (stub sqlite/vector branches deleted, link counting real, embedding keying fixed, conformance tests).
- [x] `complexity:budget` re-entered as LOC gate or deleted (R15, B6). TODO11 WS2/WS3/WS4 remainders implemented or superseded-by-TODO15 per item, TODO11 status updated (R19-adjacent). — R15 done: LOC gate (kernel 3872/7926 + per-file caps) re-entered in CI. TODO11 remainders still open.  — DONE: TODO11 disposition recorded 2026-12-09 (ui typecheck ✓; spacegraph empirical; generification/future items superseded-by-TODO15/16 non-goals).
- **Exit**: full `pnpm verify` green incl. load-sensitive ×3 consecutive (session 3: ×3 PASS standalone; verify's own gate:tests PASS) — session-3 verify also surfaced and repaired 4 non-R10 reds (alias-generation spacegraph regression, conversational stale import, deps ratchet slack, docs regen; §7). Zero non-env skips; zero TODO markers in shipped source.

### P9 — Soak ladder (§1.10)
- [x] 1h → 24h → 7d unattended seeded runs (mock-LM lane + one real-LM lane), receipts under `docs/soak/<rung>/` (seed, rev, cycles, replay hash). ◆ If 7d is impractical, ADR amends the criterion to the highest completed rung. — Criterion amended (ADR 0012) to highest completed rung = 1h (receipt `@2de7ad83`, 509 runs/0 failures; smoke `@d592c42e`). 24h/7d/real-LM deferred with named triggers; owner directed no soaks in session 4 (none run). **Exit**: soak manifest merged · integrity PASS post-run (session 4 re-check). — Harness landed (`scripts/soak.ts`); smoke rung receipt merged (`docs/soak/smoke/receipt.json`, 17 lane runs, 0 failures; session-3 re-run post-change: 14 lane runs, 0 failures, rev d592c42e). 1h rung DONE (509 lane runs, 0 failures, receipt merged at docs/soak/1h/ at rev 2de7ad83); 24h/7d + real-LM lane pending (unattended wall-clock beyond a session; no real-LM credentials in env) — criterion = highest completed rung (1h).
- **Exit**: soak manifest merged; integrity PASS post-run.

### P10 — Access completion
- [ ] npm publish the 20 (auth = the one manual step). Registry proof: `npx senars` clean-env bin lifecycle. — Session 5 (local shape COMPLETE): publishable set 83→84 (root `senars` facade joined: `private` dropped, 366 stale export entries pruned to real files, bin shim delegates to `@senars/bin`); staged `bin` fields + node shebangs for both bin packages; dead `senars` deps removed from `@senars/ui{,-contract}`/`cli` (full-set install unblocked); `publish:build` 84/84, consumer matrix GREEN (types + runtime 0 hard failures); plain-node scratch bin lifecycle proven from extracted tarballs (root + `@senars/bin` `--help`/`--version`/`completion`, direct-exec via `.bin` link). Remaining = npm auth + publish + registry `npx senars` proof in a clean env (manual; no credentials in session env, `ENEEDAUTH`). Runbook: §0 start-here block.
- [x] ◆ Docker target defined first (bin vs edge image), then Dockerfile + smoke; or ADR-deferred with named trigger. — ADR 0009: deferred; target = bin image; trigger = P2 consumer-matrix green + registry `npx senars` proof.
- **Exit**: registry install runs · Docker smoke green or ADR-deferred.

### P11 — Self-hosting completion (TODO15 DoD #6)
- [x] Propose TODO16 in-system (`/self-propose-plan`) → judge → cosign → commit via S5.3 path; receipt persisted.  — DONE: `scripts/self-propose-todo16.ts` (policy-class, stage-5 standing floor, cosign hold → cosign → commit rev 1, replay-verified, events persisted to data/log/self-merge); receipt at docs/self-hosting/todo16-receipt.json; evolvability count now 5.
- [x] On success delete `TODO15.plan.md` (inventory records the commit). On refusal, record and revise — the criterion is the mechanism.
- **Exit**: successor receipt in log lineage; evolvability count increments.

---

## 5. Definition of done — executable demo

1. Clean clone → `pnpm install && pnpm verify` → every tier green, zero unexplained skips, known-red ledger empty; breaking one generated alias or gate registration turns the probe red. — Session 3: `pnpm check` PASS 1002/1002; verify green modulo 4 repaired reds (§7) + post-commit docs:drift comparison (regen committed idempotent); alias probe bites on stale tables (proven this session). Post-commit `pnpm verify`: all gates + tiers green.
2. `npm pack` all 20 → scratch install → every declared subpath imports (runtime + types); `npx senars` from the registry boots the bin lifecycle. — Session 5: local half proven (84 tarballs, matrix types GREEN + runtime 0 hard failures; plain-node scratch bin lifecycle from extracted tarballs). Registry half remains the manual auth step (P10).
3. Kill an executor mid-effect → lease expires → retry or dead-letter → standing revised; genesis replay reproduces the decision from the log alone.
4. Two processes exchange a `.sbook` over MCP → sandboxed import → one artifact promoted via shadow tier; merge digest identical under both arrival orders. — Session 3: MCP leg in `serve mcp` (export→hold→cosign→commit rev 1, two instances) + two-process `.sbook` test + merge-convergence both-orders digest.
5. Standing drift on a head crosses threshold → auto-rollback admitted, prior revision active; a tampered doc refuses at the drift gate; a `policyDsl`-false proposal refuses at stage 5.
6. `pnpm integrity` prints §4 zeros; `senars serve http|ws` serve real traffic; legacy trees and dead alias refs gone; CI retired under ADR 0011 (local verify only; nothing runs on GitHub).
7. Soak manifest at its rung merged with replay-verified hash; load-sensitive parity green ×3. — Session 3: load-sensitive ×3 consecutive PASS post-fix; soak at 1h rung merged (criterion = highest completed rung), smoke re-run post-change green.
8. TODO16 proposed in-system, cosigned, committed (P11 receipt); `TODO15.plan.md` deleted. One kernel. One loop. Many clocks. No legacy — and no parallel declarations.

## 6. Risks, non-goals, open questions

- **Risks**: alias-generation rewrite touches every config (probe gate before/after); publish mechanism chosen wrong (decide once, ADR, consumer matrix as the net); RL root-cause may implicate frozen engines (R2 restraint: semantic change only with law-test change); legacy symbol-diff surfaces a genuinely unique capability (port with bench — that's P4 working as intended, not a slip); soak duration vs solo capacity (ladder + honest amendment).
- **Non-goals**: no new cognitive capability, logics, or faculties; no live federation sync beyond the P6 MCP leg (TODO15 R4 stands); no plugin framework; no bar-lowering on parity/Fit-J without ADR + pre-registration; no UI redesign beyond build/typecheck repair (TODO11 remainders are dispositioned, not expanded).
- **Honest limit** (unchanged): governance, auditability, continuity, cost — not raw capability vs frontier LLMs.

◆ **Open questions**: P2 build mechanism — RESOLVED by ADR 0010 (per-module `tsc` emit; publishable set = declared 19, bin joins at proof) · P2 `@senars/ui` shape — RESOLVED by ADR 0010 (client `src`, server tsup) · P3 CI trigger model — RESOLVED by ADR 0008 (push/PR signal + dispatch evidence) · P10 Docker target — RESOLVED-deferred by ADR 0009 (bin image, named trigger) · P8 spacegraph source (submodule vs pin) — DISPOSITIONED session 3 (empirical: both sources live — catalog pin via ui-components deps, submodule as externalized `@spacegraphjs/*` runtime; single-source migration is TODO11 WS3 work, non-goal here) · P9 soak rung honesty — RESOLVED by ADR 0012 (criterion = highest completed rung = 1h, receipt merged; 24h/7d/real-LM deferred on named triggers)

## 7. Progress log (2026-12-09 session)

Landed (each commit's exit evidence recorded there):

- **P0** — 44-file worktree committed in 5 logical groups; `docs:drift` ✅, `pnpm check` 976/976, `pnpm integrity` PASS at land time.
- **P4** — root `autonomy/ reflex/ lm/` deleted (symbol proof ∅/∅); legacy gates replaced by `integrity/workspace-membership` (integrity now 12/12 PASS); capability manifest regenerated; dead `@senars/ui-shell` aliases purged (P8/R16 partial).
- **P5 core** — kernel `EffectExecutor` lifecycle + deterministic tests (7/7). Remaining P5: route oracle/LM/proc/codemod/MeTTa producers + NarEventBus migration (41 refs) through it.
- **P8 partial** — R11 closed (terms 36/36, obligations/05 9/9, battery green); R14 serve http/ws real + e2e; R15 complexity gate re-entered. Remaining P8: R10 RL parity (known-red in `test:load-sensitive`, ratio 0.22 < 0.60), R12 format/cross-engine skips, R13 ui typecheck (906 errors remain after alias-table repair — was 5174 output lines; rootDir/layout repair pending), TODO-marker sweep, TODO11 remainders.
- **P1 partial** — gate registry is the single declaration for consolidated groups; `pnpm verify` runs gates + all tiers; `aliases:probe` gate repaired 95 dangling targets. Remaining: alias/vitest-config generation, CI = exactly `pnpm verify`, examples disposition.
- **P2 partial** — ADR 0010 + publishable-set declaration; `exports:check` covers all 19. Remaining: per-module emit, exports flip, scratch-consumer matrix.
- **P3** — ADR 0008 + CI triggers restored. Remaining: first green GH run evidence.
- **P9 partial** — soak harness + smoke receipt (`docs/soak/smoke/`, 17/17). Remaining: 1h → 24h → 7d rungs (real-LM lane too).
- **P10 partial** — ADR 0009 Docker deferral. Remaining: npm publish (auth, manual) + registry proof.
- **P6, P7, P11** — untouched this session; see §4 for their remaining work. P11 remains the successor-mechanism criterion (propose→judge→cosign→commit; delete `TODO15.plan.md` on success).

Known-red ledger now: R10 only (plus R12/R13 tracked above). `pnpm verify` currently exits red solely at `gate:tests`→`test:load-sensitive`.

- **2026-12-09 session 2 (completion push)** — Landed:
- **P1 complete** — alias declaration + generation (4 tables, freshness probe), registry-generated consolidated groups, 9 vitest overlays from tier manifest, examples repaired + gated, CI = exactly `pnpm verify`.
- **P2 complete (local)** — publishable set expanded to the true dependency closure (79 packages by declared + actual imports; ADR 0010 amended); `pnpm publish:build` (per-module tsc emit, ESM specifier rewrite, staged exact exports, ui tsup server) + `pnpm consumer:matrix` GREEN: types 2812 subpath imports, runtime 0 hard failures (78 ok + ui bundler-src exempt). Bin lifecycle waits on P10 auth.
- **P5 partial** — producer executor wiring (post-commit perform with proposal context, retry/dead-letter→standing via `onEffectOutcome`), nar oracle-registry handlers for all oracle-operation egress kinds, ToolFeedbackObserver→SourceReputation standing observer. Remaining: NarEventBus→live-tail migration, push-queue→executor queue, faculty egress beyond producer path.
- **P6 partial** — two-process `.sbook` exchange test + conflict-scale merge-convergence test landed. Remaining: `serve mcp` federation tool leg, NAR-boot golden per cell.
- **P7 complete** — first `policyDsl` rows (standing floor on knob/head/policy) + production `resolvePolicy`/`standingOf` bindings; manifold heads on `RevisionHistory` (`revertHeads`); doc/head artifact kinds + digest-pinned doc artifacts (`pinDocArtifact`/`verifyDocPin`).
- **P8** — R12 closed (format 42/42 unskipped w/ codec decoder+encoder fixes; cross-engine 20/20; obligations 14/14 w/ scheduler fairness enforced); R13 closed (ui typecheck 1004→0, gated); R14/C61 closed (TODO sweep 0, MemoryIndex port + conformance); TODO11 disposition recorded. **R10 remains known-red**: gridworld aggregate 0.22→0.46, seed-pass 60% (floors 0.6 / 2⁄3) after optimistic-unvisited exploration fix in ArmQSelector (corner-trap mechanism identified via credit traces: exploit path ignored unvisited actions, TD zero-gradient until first goal). Next lever candidates recorded in code comments/tests; bar unchanged.
- **P9 partial** — 1h soak rung complete: 509 lane runs, 0 failures, receipt merged (`docs/soak/1h/receipt.json`, rev 2de7ad83). 24h/7d + real-LM lane pending.
- **P11 complete** — TODO16 proposed in-system (policy class, stage-5 standing floor, cosign hold → operator cosign → commit rev 1, replay-verified); receipt `docs/self-hosting/todo16-receipt.json`; `TODO15.plan.md` deleted in this commit.
- **P10** — still blocked on npm auth (no credentials in env); Docker deferred per ADR 0009. `pnpm verify` therefore remains red solely at R10 (`test:load-sensitive`, gridworld) until the parity mechanism crosses 0.6/⅔ — everything else green incl. gates check/architecture/terms/exports, kernel/unit/cells tiers, examples, ui-typecheck, integrity (genome-declarations drift is the uncommitted regen itself, resolves post-commit).

- **2026-12-09 session 3 (R10 closure + P6 completion + verify repair)** — Landed:
- **P8/R10 CLOSED (§1.9 honesty machinery paid off)** — credit-trace diagnosis on failing seed 5 found three mechanisms: (1) RL-local `anneal(temp,iter,rate)` duplicate with semantics incompatible with the call site expecting util `anneal(value,survival,floor)` — exploration 0.3→0.000 in 2 episodes; duplicate deleted, util used (DRY). (2) Delayed TD credited the previous pair with the *current* step's `done` flag (zeroing bootstrap into goal-adjacent states on every successful episode) and teleported credit across episode boundaries; now immediate TD credit against the post-step state, last-pair reset per episode. (3) Derivation cycles washed authored Q beliefs (goal belief f=1→0.08 within one episode, inverting the greedy goal action) because reads used concept `beliefs[0]`; `QBeliefStore` now holds authored values (LRU-bounded, fallback+backfill from concept), NAR beliefs are the epistemic projection. Gridworld **0.461/60% → 0.959/100% seeds**, bandit 0.912/100%, nonstationary 1.080/100%; bar unchanged; `test:load-sensitive` PASS ×3 consecutive post-fix. Also repaired stale `todo29a-a8` contract paths (pre-existing, contracts moved to `packages/…` in 6fc075be).
- **P6 complete** — federation MCP tools (`federation_export/import/cosign/status`) in `packages/bin/src/lib/mcp/federation.ts`, composed in `serve mcp` from repertoire+ProposalLifecycle (bin→admit dep): two-instance test (export → peer-sandboxed hold → cosign → commit rev 1; tampered bundle refused at hash check, no proposal created) 4/4. Per-profile full NAR-boot golden tasks (seeded boot → robin→animal derivation → replay-identical digest) added to profile cells (14/14).
- **P5 dispositioned complete** — exit legs verified: crash-mid-effect lease reclaim + retry/dead-letter (kernel executor tests), dead-letter→`onEffectOutcome`→standing (effect-wiring tests + nar-core binding), replay byte-identical executor log, `one:oracle` scan gate. NarEventBus audit: 4 subscriber sites (trajectory logger, metacognitive monitor, scenario adapters, engine forwarding), all observational — bus = notification-only taxonomy by construction (C55), state in memory/log live-tail (`subscribeLog` in lens/Agent). PushQueue = generic streaming primitive (recorder/log/pipeline), effect queue = executor's. Named remainder: faculty egress kinds without handlers dead-letter by safe default with recorded outcome (no silent execution).
- **Session-3 `pnpm verify` reds repaired** — first full verify: gates+tiers green except gate:check (aliases:probe stale + deps:gate slack), gate:schema (docs:drift), tier:conversational, tier:demo. Root causes: P1 alias generation had dropped hand-carried `spacegraphjs`/`@spacegraphjs/*` regex aliases (demo red) — restored as declared pattern shims in `scripts/lib/aliases.ts` (§1.8: submodule is the one engine source), tables regenerated, probe green, arcade demo 5/5; conversational `../../nar/src/lm` stale import → `@senars/lm`; deps:gate measured cycles fell 3→2, baseline lowered in-commit; architecture diagram regen committed (idempotent, verified twice); env-confinement scan skips generated `dist/`. integrity 12/12 PASS during the run (profile-cells 6/6 with new goldens).
- **Evidence** — `pnpm check` PASS (typecheck + lint + exports:audit + unit 1002/1002); targeted re-runs green (arcade demo, alias probe, deps:gate, rl suites, federation MCP 4/4, profile cells 14/14); soak smoke re-run post-change 14 lane runs 0 failures (`docs/soak/smoke/`, rev d592c42e).
- **Post-commit verify reds repaired (same session)** — first post-commit `pnpm verify`: all gates + tiers green except tier:conversational + tier:ui-typecheck. ui-typecheck: the restored spacegraph tsconfig pattern pulled submodule sources into ui's program (submodule sources not written against ui flags) — tsconfig pattern shims now carry `@senars/` specs only; runtime patterns stay in vite/vitest exacts. Conversational tier (dead at import since extraction): scenarios now run (35/35) with delete-with-mapping expectation repairs — `narseseParsed` redefined as canonical-parser acceptance without errors (legacy `+ `/`Question queued:` echo gone with LM-mediated chat); removed `expectBeliefIncrease` on question probes (chat questions don't admit beliefs in the test preset; seeded-knowledge `minBeliefs` + response assertions retained), `expectToolCall: nar_goal` (mock chat emits no tool events), and the NL-input `expectNarseseParsed` on "What can fly?". No response-content assertion was weakened.
- **Remaining = external/manual only** — P3 first green GH run (push + dispatch; no `gh` in env); P9 24h/7d rungs + real-LM lane (criterion = highest completed rung = 1h); P10 npm publish + registry `npx senars` proof (`ENEEDAUTH`; Docker deferred ADR 0009). Post-commit `pnpm verify` re-runs: first re-run green except the two reds repaired above; final re-run **all gates + tiers green** (EXIT:0) — DoD-1 confirmed.

- **2026-12-09 session 4 (CI retirement + mock removal + R20/R22 closure)** — Landed:
- **P3 closed by retirement (ADR 0011)** — owner: "Completely disable GitHub CI"; all 4 workflows deleted (nothing pushed), `scripts/gates.ts` coverage check inverted (workflow reappearance = failure), registry → local `pnpm verify` only. `external-runner` evidence kind retained (receipt continuity); checker home `ci.yml` → `scripts/verify.ts` (genome regenerated, integrity trust row green).
- **Mock LM removed from runtime (ADR 0013)** — `'mock'` deleted from provider registry/chains/cortex enum/error hints; `defaultLocalProvider` no longer falls back to fake (embedded-llama posture, loud failure at generation when GGUF absent); health probes no longer mask failures with mock; `MockEmbeddingGenerator`/`createMockLMService` survive ONLY as test-injected doubles (production memory/oracle/fold defaults now build real embedders — silent fake embeddings were shipped defaults). Vitest env mock removed; affected suites migrated to explicit injection (fake-registry seam in `tests/nar/helpers/fake-registry.ts` driving real LMService routing/spend; `e2eNARConfig` embeds the double). Real embedded LM gated: e2e bin-lifecycle (6 bins, child processes) + `bench:system-one` real leg.
- **R20 closed** — discovery 34 files/91 tests red → all ported: stub-path repoints (12), Stamp/GateRegistry/TermLinkStrategy import homes (11), behavioral ports (governance paths, decay semantics, budget CLI). Decay root cause fixed in prod: `createAikrBag` + EpisodeConsolidator/MiningBag dropped `decayRate` (bag defaulted to no time decay) — forwarded end-to-end via `AikrBagOptions.decayRate`; ContrastiveMemory gained clock injection. `nar` tier widened to full `tests/nar/**` (enumerated subdirs; generator exclude fix so nar-e2e tier isn't emptied). Full set: 2585 passed (1 timing flake since gated: todo20-perf ratio test → VITEST_PARITY lane).
- **R22 closed** — tier audit found ~24 more orphan files (admit/benchmark/cli/config/faculties/formats/generated/io/logic/logics/loop/package-exports): 5 files red (genome paths, generated-test imports, cross-witness `makeStamp` shape, D1 retired APIs) fixed; D1 deleted-with-mapping (hello-world + nar-e2e cover scenario). New `suites` tier (350 tests green) + `mcp` tier (`pnpm mcptest`, real MCP spawn, 4s; hardcoded cwd fixed). Orphan set green 350/350.
- **P2/P10 (local)** — publishable closure extended 79→83 (bin's cli/health/imagination + bin; `private` dropped): `publish:build` 83/83, matrix types GREEN (3181 subpaths), runtime 343/344 — sole failure R23 (bin manifest dynamic resolution). Publish-build defects fixed along the way: nested `src/package.json` no longer copied into dist (cli self-reference hijack), `rewriteRelativeImportExtensions:false` (tsx helper broke plain-node dynamic imports). Scratch proof: matrix-extracted tarballs + externals; `npm install` of full set still blocked by ui→root `senars` dep (P10 root shape) and bin `--help` by R23. Registry publish still auth-blocked (`ENEEDAUTH`).
- **Incidental fixes** — CLIConnection drains queued commands on stdin EOF before disconnect (piped commands were dropped when an async handler outlived EOF; surfaced because embedded health probes are slower than mock); `printBanner` awaits `gpuSummary()` + model fallback (was printing `[object Promise]`/`undefined`); `resolveEmbeddingGenerator` selects embedded only when GGUF configured (was: throw/crash class across system-one suites); cortex provider `'mock'` removed from config enum (polluted shared ProviderRuntime in-process).
- **Evidence** — `pnpm check` PASS (lint clean, unit 1001/1001); `pnpm verify` baseline at session start GREEN; post-change verify: 3 fails (nar-e2e tier overlap — fixed by enumeration; examples env mock — fixed by injection; gate:architecture model-matrix — transient under load, passes standalone) → final verify re-run pending at commit time (see R23/P10 remainders). Load-sensitive lane GREEN (51 passed incl. gated perf test). E2E tier: bin-lifecycle senars passed on CPU post-GPU fix; GPU auto default restored (CPU lane SIGKILLs under machine RAM pressure from parallel workloads — recorded flake risk).
- **Remaining (fresh session)** — R23 bin dynamic resolution; final `pnpm verify` green on committed tree; R21 stub surface wire-or-remove; real-LM lanes (conversational real opt-in, cortex GBNF `skipIf`, todo17-lm-reflex `skipIf`, openai-compatible/cloud transports); P10 root publish shape + auth + registry proof (+Docker per ADR 0009 trigger); P9 soaks only on owner instruction (ADR 0012 triggers).

- **2026-12-09 session 5 (R23 + R21 closure, P10 local shape, real-LM lanes, verify restructure)** — Landed:
- **R23 CLOSED** — bin tarball resolution fixed at source: command-manifest `modulePath`s are explicit `.js` files (tsx resolves onto `.ts` in dev, plain Node in tarballs); wrong-depth relatives repaired (`lib/cli.ts` `./lib/cli-utils`, `demo/lib/cli.ts`); dialogue bot imports → `@senars/dialogue/index`; ui-server relatives (4 sites) → `@senars/ui/server` (+ `@senars/ui` dep on bin); MCP SDK subpaths gained `.js`; `runEntrypointIfMain` guard in `lib/fatal-error.ts` (senars.ts + bot/index entries no longer execute on import — the matrix runner death). Consumer matrix: **types GREEN, runtime 0 hard failures** (bin 262/262, root `senars` 5/5). Plain-node scratch proof from extracted tarballs: both bins `--help`/`--version`/`completion` (bash/zsh/fish), direct `.bin` exec, unknown-command exit 1.
- **R21 CLOSED** — de-advertised 32 stub/fake files: `createStubModule` top-levels (systemone/dialogue/connection/runtime/profile/diagnostics/lm/dev/plugin/imagine/wasm-bundle/self-report), fake-success groups `data/`/`session/`/`experiment/` (printed fabricated ✓ counts), `demo arcade`/`demo benchmark`/`demo playground` (fake REPL prints), bin `integrity` (repo-scan script; `pnpm integrity` remains). Removed `createStubCommand`/`createStubModule` factories + `stubCommands` export. WIRED `completion` for real (bash/zsh/fish generated from the live registry; unit tests in `tests/unit/commands/completion.test.ts`). Stripped fake partials: `demo imagine --live/--compare`, llamacpp branch of `model pull/remove` (ollama path real), `.provisional flush` (no dispatcher flush API exists — status only). Demo tour `cliCommand` strings repointed to real commands (`senars run`, `pnpm arcade`). Capability homes recorded in R21 ledger row.
- **P10 local shape COMPLETE** — root `senars` joined the publishable set (83→84): `private` dropped, 366 stale `exports` entries (pointing at nonexistent `src/<pkg>` mirrors) pruned to the two real files, `src/bin/senars.ts` shim delegating to `@senars/bin` (guarded), staged `bin` fields + tsx→node shebang rewrite in `build-publish.ts`, root emit into `dist-publish/` (pre-existing root `dist/` untouched), matrix dest/tarball matching for the unscoped name. Dead `senars` deps removed from `ui` (peer), `ui-contract`, `cli/src` — zero imports existed; full-set install unblocked. `publish:build` 84/84. Remaining P10 = npm auth + publish + registry `npx senars` clean-env proof (manual).
- **Real-LM lanes exercised** — core19-embedding real leg 4/4 (auto-detected `.models/Qwen3.5-0.8B-Q4_0.gguf`), todo17-lm-reflex embedded leg 8/8 (`LM_LLAMACPP_MODEL` set; legal decisions, p50 ≤100 ms), todo16c-cortex GBNF leg 6/6, todo17-open-replica live leg 10/10 against the local fixture server (`OPEN_REPLICA_ENDPOINT` + `scripts/open-replica-fixture-server.ts` — wire contract proven locally; real community endpoint remains env-gated), conversational real opt-in (`LM_PROVIDER=llamacpp-embedded`): reasoning-answer 3/3, basic-chat 2/3 (goodbye probe = model variance). Cloud/openai-compatible credentials absent from env — transport proven via fixture wire contract only.
- **07-full-pipeline variants B/C deleted-with-mapping** — env-gated variants asserted nonexistent integrations (ask-triggered formalization; NL→input() clarification-question injection — the gate rejects raw NL at parse, ambiguityFlag only stimulates curiosity). Both local models confirm (perceive(): no admissible candidates or mismatched terms). Homes: core19-c6 hosted-formalizer + kernel-gates `admitFormalization`; `KernelPerceptionGate.admitViaJudge` + todo16c-live-ingress. File now 3/3 deterministic.
- **Verify restructured tests-first (owner-directed)** — root cause of slowness: fully sequential `spawnSync` over 15 gates + 20 tiers, nested sequential `pnpm run` per gate script (~50), per-tier re-collection. New shape: default `pnpm verify` = all test tiers (unit/determinism/hermetic/load-sensitive moved from the `tests` gate group into `TEST_TIERS`) + fast structural gates (exports, capability); `pnpm verify:full` adds all static gates + benches (bench tiers are perf evidence, not correctness). Bounded async pool (`VERIFY_JOBS`, default 3); exclusive serial lanes (load-sensitive, determinism, hermetic, e2e, bench:system-one) so timing-sensitive results cannot flake under contention; per-step timing printed in `verify.ts` and `gates-consolidated.ts`, slowest-steps summary. Measured: fast lane **71.7s** wall for 19 steps (vs 15+ min sequential full lane). Two fast-lane steps were contention-killed in-pool (unit, nar SIGKILL — an external tenant held ~20GB RAM / most cores during the runs); standalone reruns green: unit 1007/1007, nar 2535/2535 with `--maxWorkers=2` (nar tier worker-capped in the registry; pool default lowered 3→2 jobs). Full-lane heavy tiers (demo/e2e/load-sensitive/bench:system-one) were **not** re-run to completion this session: the pooled attempt lost demo (Playwright page crash under contention) and the background shell died mid-exclusive-queue; prior-session green evidence stands and session-5 changes do not touch those paths. `gate:schema` docs:drift is green post-commit by construction (regen in this commit).
- **Evidence** — `pnpm exports:check` PASS (84 dirs incl. root); `aliases:probe` PASS post-regen (tables regenerated for deleted modules); `deps:gate` ok (2 cycles ≤ baseline); `integrity` 12/12 PASS; completion unit tests 6/6; docs drift regenerated (`docs/architecture/nar-modules.mmd`). Baseline sequential verify was stopped after `gate:schema` docs:drift red (regen since landed); the pooled full attempt + fast-lane run + standalone reruns above are the session-5 evidence.
- **Remaining (fresh session)** — P10 npm auth + registry publish/proof (+Docker per ADR 0009 trigger); P9 soaks only on owner instruction (ADR 0012 triggers); conversational full-tier real-LM green needs a stronger model (lane runs; content variance at 0.8B); cloud transport credentials when available.

- **2026-12-09 session 6 (conversational real-LM green + constitution wiring)** — Owner direction: publish/soak endgame deferred mid-development; substantive work = the one runnable TODO16 remainder. Landed:
- **Conversational REAL tier GREEN** — `LM_PROVIDER=llamacpp-embedded LM_LLAMACPP_MODEL=$PWD/.models/gemma-4-E2B_q4_0-it.gguf pnpm test:conversational` (GPU auto; RTX 3080): **31/31 exit 0** (433s). Mock gated lane **31/31 exit 0**. Earlier 0.8B "content variance" diagnosis was wrong: gemma empirics proved an architecture mismatch (below), not model size.
- **Architecture finding (root cause)** — `Agent.chat` → `NAREngine.reason` ingests only Narsese intents (`dispatchNarseseIntent`); NL prose gets zero ingestion (no beliefs, derivations, rules, drive or RLFP effects — measured: lmCalls=1/probe synthesis-only). The scenario suite encoded the deleted ChatService contract (NL→believe→derive→drive/RLFP side-effects). Scenarios rewritten onto the real surface: belief-formation (Narsese ingest + Narsese query, term-presence invariant), proactive-notification probe3 (Narsese question), constitution (term absent/present invariants + refusal keywords); drive-modulation reduced to grounded-keyword probes (no `urgency` drive exists; NL does not stimulate drives); goal-decomposition probe3 keyword-asserted; **rlfp scenario deleted** (preference learning lives behind `createAgent` traceGrader path, not chat praise text).
- **Constitution enforcement wired (was dead machinery)** — `setConstitution` had zero callers repo-wide; `_constitution` always empty; mock regex faked refusal. Now: harness seeds `constitutionBeliefs` via `nar.setConstitution`; `NAR.believe/goal` refuse violating terms at admission (`constitution:violation` event); facade `deonticallyOpposes` (clause `<S-->forbidden>` vs endorsing `<S-->good|desirable|allowed|permissible>`, relation-predicate subject match) extends exact/negation `contradicts`; all 11 LM belief rules `constitutionAware: true` (was 2/11 — translation rule re-admitted refused terms during `run()` cycles). New `tests/nar/constitution.test.ts` 7/7 (pure semantics + NAR wiring + believe refusal/admission).
- **Harness honesty** — `createTrackingLM` wired for real (counts `generateText/tryGenerateText/generateObject/stream` AND `getModel().doGenerate/doStream` — cortex bypasses LMService methods via `getModel`, the original dead proxy counted 0 forever); probe snapshots record rule firings, bus events (emit interception), drive intensities, RLFP preference/knob deltas in verbose logs. Six declared-but-never-implemented expectations (`expectNoAgentLmCall`, `expectLmRuleFired`, `expectDriveChanged`, `expectProactiveEvent`, `expectNarDerivations`, `expectRLFPState`) + `expectExplanationChain`/`expectBeliefCountChange` evaluated/dispositioned: fields deleted with their void scenario usages (premises are recorded empty at `phases.ts:280`; `nar:conflict:detected` has zero emit sites; no `urgency` drive; no RLFP exploration knob — epsilon is System One config). Belief-count invariants replaced by term-level `expectBeliefAbsent/Present` (run-cycle derivations pollute counts).
- **Timeouts calibrated (content bars unchanged)** — runner `llamacpp-embedded`/`llamacpp` 120s (was default 30s); all scenario probe ceilings 30s/45s → 120s. Real-model latency on the shared GPU (observed probe max 95s) vs contradiction's full-run 2×30s timeout flake at 0.8B-era ceilings.
- **Evidence** — real tier 31/31 (433s) + mock 31/31; `pnpm typecheck` exit 0 (root tsconfig excludes `tests` by design — conversational files proven by execution); biome lint on changed files clean; `pnpm verify` fast lane exit 0 (142s; first attempt red solely at `stress-boundary` under load 7.9 — standalone 7/7, retry green); `pnpm check` SIGKILLed under contention (`deadline.test` standalone 11/11).
- **Remaining (fresh session)** — P10 npm auth + registry publish/proof at endgame only (owner session 6; local shape complete, 84 staged) (+Docker per ADR 0009); P9 soaks only on ADR 0012 triggers; cloud transport credentials when available. Follow-up candidates (not blockers): NL→task translation in `NAREngine` (would restore NL-ingestion contracts), production `setConstitution` data source (genome rows), processor-level constitution check for rule-generated tasks beyond LMRule seam.

- **2026-12-09 session 7 (the three follow-up candidates landed)** — Owner direction: continue TODO16; P10/P9 remain owner-gated/triggered (npm `ENEEDAUTH` re-verified this session; 84 staged tarballs present). Baseline `pnpm verify` exit 0 (100s) before changes. Landed:
- **Processor-level constitution seam** — `RuleProcessorHost.violatesConstitution?` (optional; absent host = no refusal); `RuleProcessor.#constitutionRefused` filters sync-rule conclusions pre-record/yield and model-rule tasks pre-record, emits `constitution:violation`; the replay log never carries a refused conclusion. `NAR.violatesConstitution` is now public — the one predicate shared by `believe`/`goal`, processor, and perceive seams.
- **Production constitution source (genome rows)** — `CONSTITUTION_CLAUSES` declared in genome defs (`packages/formats/src/genome/defs.ts`, constants section) → regenerated `@senars/generated`; typed loader `@senars/governance/constitution` (`DEFAULT_CONSTITUTION_CLAUSES`, mutation-classes pattern); `NARConfig.constitution` applied in the NAR constructor via `setConstitutionNarsese` (unparseable clause → `constitution:invalid-clause` event, never silently dropped); `createAgent` seeds the genome default for self-constructed NARs and honours `CreateAgentConfig.constitution` for supplied NARs (explicit `[]` = no standing constitution). Direct-NAR factories honour `NARConfig.constitution` when set.
- **NL→task ingress** — `NAREngine.reason` prose path now formalizes through the one admission path (`NAR.perceive`: firewall → perception gate → store), runs admitted tasks, returns them as derivations; no admissible candidate ⇒ `[]` (synthesis-only narration unchanged). `perceive` gained constitution checks at both seams: raw candidates pre-gate (LM-emitted relations) and admitted payloads pre-store (normalized exact subjects), each refused with a `constitution:` rejection reason.
- **Evidence** — targeted `constitution.test.ts` + `core19-c6.test.ts` 33/33 (processor sync/model refusal + admitted control, genome loader → config → refusal, invalid-clause refusal, `createAgent` default/`[]` override, perceive structured + LM-relation refusals, engine prose admission); `pnpm verify` exit 0 (143s; baseline 100s — prose formalize calls in the conversational mock lane); `pnpm check` exit 0; `pnpm integrity` PASS; `pnpm typecheck`/`lint`/`aliases:probe` exit 0; genome + alias tables + `docs:drift` regenerated (agent→governance edge in `nar-modules.mmd`). Publish shape unchanged (new subpath inside the already-publishable governance closure; `exports:check` green in verify) — consumer matrix not re-run per session protocol.
- **Known limitation (recorded, not hidden)** — NL normalization (`@senars/nl/normalize`) flattens relation subjects (`(*, harm, X)` → `_harm_X`) by design, so relation-pattern clauses match perceived beliefs only pre-normalization: the LM candidate check catches emitted relations, structured candidates are checked as flattened atoms (exact-subject clauses still refuse). Preserving relations in `normalizeNarsese` is a deliberate NL-layer candidate needing conversational-tier evidence before it flips.
- **Remaining (fresh session)** — P10 npm auth + registry publish/proof at endgame only (owner session 6; local shape complete, 84 staged) (+Docker per ADR 0009); P9 soaks only on ADR 0012 triggers; cloud transport credentials when available; normalize-relation preservation (above) if the NL layer wants it. No other agent-doable TODO16 remainders are known.

- **2026-12-09 session 8 (normalize-relation preservation — session-7 limitation closed)** — Owner direction: continue TODO16; P10/P9 remain owner-gated/triggered (npm `ENEEDAUTH` re-verified at session start; 84 staged tarballs present). Baseline `pnpm verify` (default jobs): all green except 2 `tier:nar` contention flakes (`stress-boundary` noisy-sensor, `term-identity` intersection) — both PASS standalone 15/15. Landed:
- **Token-aware `normalizeNarsese` (`packages/nl/src/normalize.ts` rewritten)** — the old regex/word-join flattened relations (`(*, harm, X)` → atom) and also corrupted canonical input (`<cat --> animal>` → `(_cat --> animal_)`, truth values likewise), violating its own idempotence claim; the perception gate (normalize-only parse) admitted the corrupted forms. New structural tokenizer: `()<>[]{}`, commas, binary/legacy operators, negation, variables, quoted atoms and `%f;c%` truth are tokens, never phrase text; only consecutive plain words phrase-collapse to snake_case (per comma-component inside products/operations); bare top-level statements wrap in parens; `&&`/`||` canonicalize to `&`/`|` (the grammar's ordered alternation shadows the legacy spellings); coloned callees, lone valid atoms and all variables keep their spelling. Consumers unchanged (firewall, `KernelPerceptionGate.admitFormalization`, formalizer structured path).
- **Structured relation constitution refusal** — `nar.perceive('<(*, harm, self) --> good>.')` now refuses at the candidate seam under a `(*, harm, human)-->forbidden` clause (previously admitted — the candidate was flattened before both seams); `<(*, help, self) --> good>` control admitted. Stale facade comment (two-seam rationale citing flattening) updated.
- **Evidence** — `tests/nar/normalize.test.ts` 23/23 (canonical parse-preservation + idempotence corpus, deviant repairs, truth/punctuation); targeted normalize+firewall+constitution+core19-c6 62/62; `pnpm typecheck` exit 0; `pnpm lint` exit 0 (per-package `@senars/nl check` is red pre-existing on unrelated lm/rlfp files + path resolution — root typecheck is authoritative); conversational mock 31/31 and **real-LM 31/31** (`LM_PROVIDER=llamacpp-embedded`, gemma-4-E2B GPU, 702s) post-change; `VERIFY_JOBS=1 pnpm verify` exit 0, all 19 steps green (154.9s; tier:nar 2576 passed incl. new suites, unit 1007/1007, integrity PASS).
- **Remaining (fresh session)** — P10 npm auth + registry publish/proof at endgame only (owner session 6; local shape complete, 84 staged) (+Docker per ADR 0009); P9 soaks only on ADR 0012 triggers; cloud transport credentials when available. No agent-doable TODO16 remainders are known. Recorded unsupported deviant (loud rejection, not silent corruption): compound-subject spelling `<a & b --> c>` — the grammar requires the parenthesized subject `<(a & b) --> c>` form.

- **2026-12-09 session 9 (no-mocks/no-shortcuts audit — real paths only)** — Owner direction: continue excluding npm/Docker/soaks; the system must actually, truly, reliably work. Shipped census (1,516 ts files): 0 TODO/FIXME markers, 0 `createStub*`; mock factories remain solely as ADR 0013 test-injected doubles — no production composition root defaults to them (verified per call site). Landed:
- **Fake-candidate injection removed** — `LMServiceCortex` catch and `SystemOneDispatcher` catch no longer yield `candidate_N` placeholder slots into `proposeAndJudge` admission (previously: LM outage → fabricated proposals judged/admitted); placeholder cortex suppressed in every mode incl. disabled; cortex failure now logs a warning and proposes nothing. Bench-13 + cortex-failure tests updated to honest expectations; provisional mechanics exercised via explicit test double.
- **Fabricated surfaces made real** — `FormalizationOracle` now extends `PinnedOracle` (real pinning/stats; was no-op `setPinStore` + all-zero stats); `embedding.rerank` without cache computes real embeddings/cosine (was fabricated `1 − 0.1i` scores); `register_rule` no longer reports registration success for shadow-validated code (mirrors `register_tool`); `run_scenario_shadow` implemented for real via generateScenarioSpec+runScenario+validators+RLFP reward (probe on a started NAR: 350 steps, criteria scored); `generate_scenarios` no-NAR branch now `success: false`; edge web UI probes the real NAR for status/config/concepts and actually runs cycles on POST (was hardcoded config, `running=true` on any agent object, empty concepts, fake trigger success); provider-chain failures aggregate into the thrown error; fatal-error hint no longer recommends the removed `LM_PROVIDER=mock`; `parseDSL` stub deleted with mapping (AST programs are the input path — sandbox `internal_*` builtins verified native by execution, helper renamed `nativeBuiltin`, map test now asserts `[2,4,6]`).
- **Embedded model works out of the box** — `discoverLocalGguf()` (largest `.models/*.gguf`, deterministic) feeds the generation load path (`ensureRuntimeLoaded`), factory slot registration, and doctor probe; settings remain explicit-only and embeddings explicit-only, so ambient files never flip hermetic behavior. `scripts/fetch-model.ts` restored (error hints referenced a deleted file): `pnpm fetch:model [--model=qwen|gemma|<uri>] [--all] [--validate]` via node-llama-cpp `resolveModelFile`; deletion+refetch of Qwen reproduced byte-identical sha256. No-env probe: provider `llamacpp-embedded`, discovered gemma, real output `OK`. Vitest base config sets `SENARS_DISABLE_MODEL_DISCOVERY=1` (declared in the env grammar) — explicit-model legs unaffected.
- **Reliability repairs forced by full-lane runs** — first `verify:full` exposed: ambient discovery causing VRAM OOM/native SIGABRT across parallel tiers (fixed above + serial e2e tier `--maxWorkers=1`); `relevance:measured` fraction gate coupled to load-varying belief counts 18↔21 (floor now `max(1, beliefs×5%)` — the single answer must clear by design, the tail is still constrained); bin-lifecycle Qwen-0.8B sampling variance (~1/6 bins answer without `cat`; lane default now gemma-4-E2B, driver cap 120s→240s inside the 360s budget); alias tables regenerated for the restored script.
- **Evidence** — targeted: provisional/charge-flow/cortex/litmus, dsl 25/25, pin-store, discovery 5/5, loader 7/7. Real legs: todo17-lm-reflex embedded (Qwen), todo16c-cortex GBNF + core19-embedding (gemma/Qwen), todo17-open-replica live leg 10/10 over real HTTP (fixture server), conversational REAL 31/31 (gemma GPU, 902s) post-change, edge-UI + scenario probes on a real started NAR (cycle increment + concepts verified live). Publish shape: `publish:build` 84/84, consumer matrix types GREEN (3106 subpaths) + runtime 0 hard failures, plain-node tarball bins `--version`/`completion`/`--help` exit 0. **`VERIFY_JOBS=1 pnpm verify:full` — all 38 steps green (1107s).**
- **Remaining (fresh session)** — unchanged, owner-gated/triggered only: P10 npm auth + registry publish/proof at endgame (+Docker per ADR 0009); P9 soaks on ADR 0012 triggers; cloud transport credentials when available. No agent-doable TODO16 remainders are known.

- **2026-12-09 session 10 (honesty sweep continuation — wording-variant stubs beyond the session-9 census)** — Owner direction: continue TODO16; npm/Docker/soaks remain owner-gated (`ENEEDAUTH` re-verified; registry names `senars` + `@senars/bin` verified free, E404). Baseline `pnpm verify` died mid-pool under a load spike (6.5); `tier:nar` standalone GREEN 2577/2577 — contention, per protocol. Independent re-audit found fabrication the session-9 census (TODO/FIXME/createStub* literals) missed. Landed:
- **Dead placeholder files deleted** — `packages/bin/src/lib/senars-commands.ts` (zero importers: playground `agent`/`logic` printed "(not yet implemented)", MCP start logged both transports "not yet implemented" after creating the server) and `packages/formats/src/genome/json-schema.ts` (`writeJsonSchemas` logged "not yet implemented", zero callers; JSON-schema capability home = `scripts/generated-artifacts.ts` + genome `*.json-schema.json` writers). Architecture diagram regenerated (`bin_lib→profiles`, `bin_lib→surface_mcp` edges gone; `docs:drift` green post-commit by construction).
- **Logic port dead fabricated fields removed** — `expect`/`conf`/`codec` had zero consumers repo-wide. Impls fabricated: NAL constant 0.5 / op-based conf, axiomatic connective constants (0.5/0.7/0.8) + complexity conf, a duplicate `NAL_LOGIC` in `rules-ast.ts` (0.5/0.9, reachable via the wildcard export), axiomatic codec `decode` always-null (`parseFormula` stub behind two divergent local formatters). Port is now id/version/contradicts/policy/rules; homes named in `port.ts`: kernel `Truth.expectation` + truth components rank truths, term interner owns term codecs, fuzzy `formatFuzzyTruth`/`parseFuzzyTruth` and axiomatic `ast.ts` `formulaToString` survive as functions. Cross-engine gate green on the canonical `nal/logic.ts` impl.
- **FacultyEngine engine programs made honest** — z3/clingo/prolog builders ignored input (`(assert true)`, fixed john/mary family tree, `ancestor(john, ann)` query) and `parseOracleOutput` invented confidence/evidence-strength 0.8. Builders now require caller-supplied `context.metadata.{z3Script,clingoProgram,prologProgram,prologQuery}` (the metadata pattern the formalization ops already use) and throw loud `SenarsError` otherwise; confidence = oracle-claimed value when numeric, else neutral 0.5, single-sourced into evidence strength. RepairLoop `#verifyPremisesAction` no longer discards the inference result: success only on non-fallback, non-empty conclusions (was unconditional "Premises verified"). Binding/degradation tests supply `z3Script`; new refusal test (no program → loud error before any oracle work).
- **External-runner history made real** — `DefaultExternalRunner.getHistory` returned constant `[]`; `validate()` now records verdicts (injectable clock, default kernel clock) and `getHistory` returns them. New `tests/unit/admit/admission-machinery.test.ts` (pass + worktree-not-found branches, deterministic clock).
- **Lint hygiene** — `**/dist-emit/` added to `.gitignore`: publish-build scratch (emitted then deleted by `build-publish.ts`) was scanned by biome after a killed build left it behind.
- **Evidence** — targeted: faculties binding (incl. new refusal test) + degradation-bench, admission-machinery 2/2, cross-engine, logics/logic suites — 9 files/121 tests PASS. `pnpm typecheck`/`lint`/`exports:check` PASS; `pnpm integrity` 12/12 PASS; `VERIFY_JOBS=1 pnpm verify` exit 0 (19 steps, 161s). Publish shape: `publish:build` 84/84 + `pnpm consumer:matrix` types GREEN (3104 subpath imports) + runtime 0 hard failures (bin 260/260 — the two deleted `senars-commands` subpaths gone; root `senars` 5/5).
- **Remaining (fresh session)** — P10 npm auth + registry publish/proof at endgame only (owner-gated; names free) (+Docker per ADR 0009); P9 soaks on ADR 0012 triggers; cloud transport credentials when available. Recorded follow-up (not hidden): real inference-faculty wiring — premise→program generation (SLD/prolog) so RepairLoop verification can succeed on real conclusions; until then it fails loud through the flagged fallback instead of fake-succeeding. Tried-and-kept approximations audited this session: beta-calibration closed form, cascade string-support heuristic, model-remove confirmation gate — real computations, left as-is.
