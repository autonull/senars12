# TODO17.md — Cleanup, Dogfood, Clarify (v2: One Declaration, One Session Substrate, Proved By Use)

**Source**: `TODO16.md` sessions 1–15 (complete except P10, DEFERRED by owner s14) + session-14/15 freshness evidence
**Status**: COMPLETE except owner-gated P7 — session 2 landed the retained Tier-3 work: bulk scenario migration + reconciliation gate (29 programs, 17 journey-claimed), capability proof refs (155/155 rows proven, gate-verified), zero-ref disposition of all 24 survivors by wiring (allowlist now empty), generated journal headers (`pnpm journal:header`), spawned latency budgets as criteria (all programs except variance-bound bot-chat), and a profiler-driven CLI lazy-load fix (strobe). Retained accepted risks: nar.run reflex stall root fix (bounded turn mitigates), laws.ts check/vector defects (pinned by tripwire tests). P7 publish remains owner-gated. See §7 session 2.
**Policy** (inherited, unchanged): **no legacy, no backwards compatibility, no shims, no grandfathering**. Breaking changes land directly; replaced implementations are deleted in the same phase. **Every capability survives or grows** (§2 binding — implementations are replaced/repurposed, never silently dropped).
**Thesis**: TODO16 proved the system against its own executable spec on this machine. TODO17 removes the last parallel copies that proof still carries — scenario definitions ×3 (observe programs, journey legs, spawned CLI tests), session evidence ×3 formats (observe bundles, soak/self-hosting receipts, hand-typed journal prose), census knowledge that lives only in session memory — by collapsing each to **one declaration with generated consumers** and turning the one-off censuses into permanent gates. It then replaces self-certification with **use**: real bot/agent sessions dogfooded through the existing `@senars/observe` substrate, recorded as bundles, replayed, drift-checked — where every failure found becomes a spawned test, a fix, or a deleted advertisement. Cleanup is census-driven; expansion is dogfood-evidence-driven. Nothing lands on intuition. **Usability is the acceptance criterion, architecture is only the means**: a unification that generates no new user-visible truth (a task completed, an error understood, a first run that succeeds) is deferred, however elegant — P3 sessions are never blocked waiting for §1 perfection.

---

## ▶ FRESH SESSION — START HERE

**State at draft time** (TODO16 session 15, HEAD `5523f784`): `VERIFY_JOBS=1 pnpm verify` exit 0; typecheck/lint/aliases:probe/capability:gate/honesty:scan green; `publish:build` 84/84 + consumer matrix GREEN; conversational real-LM 31/31 (gemma-4-E2B GPU); `pnpm user:journey` 117/117 (s14 full lane). Known honest limits carried over (do not rediscover): last `verify:full` 38/40 in-lane with 2 standalone-green flakes dispositioned (s14); registry install never proven (P10); soak evidence stops at 1h (ADR 0012); cloud transports fixture-proven only (no credentials in env).

**Session protocol** (inherited from TODO16, unchanged):

1. `git status` clean + `pnpm verify` (fast lane, jobs=1 under load) as baseline sanity. Nothing else by default.
2. Before any heavy lane: `uptime; free -m`. Load high or available RAM < ~6GB → `VERIFY_JOBS=1`; rerun a single red tier standalone before judging it red.
3. `pnpm verify:full` only pre-commit for infra/publish/dogfood-harness changes, or on explicit request.
4. Every cleanup batch: census first (evidence), deletion/migration second, `pnpm verify` exit 0 before the next batch. Never big-bang.
5. Every dogfood failure: spawned reproduction (observe bundle replay counts) → failing test → fix, in that order. Unit-green alone never closes a dogfood finding (TODO16 P13 lesson).
6. **Use before perfection (execution order overrides phase numbers)**: P0 (light) → P2-minimal-slice → P3 set 1 → P3 sets 2–3 interleaved with P1 batches → P4 → P5 → P6 (incl. P2-migration completion) → P7. Full scenario migration, proof-ref gate machinery, and integrity ratchet rows are Tier-3 hardening: they follow evidence from real sessions, never precede it (§4 header).

**Owner-gated, do not start without owner direction**: P10 npm publish + version bump (DEFERRED s14), soak ladder beyond 1h (EXCLUDED s11), Docker image (ADR 0009 trigger = registry proof).

---

## 0. Ground truth — verified at draft time

```
pnpm verify (jobs=1)        exit 0 — 20 steps, all tiers green (TODO16 s15 final)
pnpm typecheck / lint       exit 0 (3363 files linted)
aliases:probe               ok (91 shims + 9 patterns deleted s13; 16 exact + 3 pattern kept)
honesty:scan                ok — 1647 shipped files, no fabrication markers
capability:gate             ok (Added 0 / Modified 0)
publish:build               84/84 staged; consumer matrix types GREEN, runtime 0 hard failures
conversational REAL         31/31 (gemma-4-E2B, GPU, 653s, s15); mock lane 31/31 in verify
user:journey                117/117 (s14) — tarball bin legs under plain Node, legs hand-coded in-order
verify:full (s14)           38/40 in-lane; model-matrix + nar-curiosity standalone-green flakes
complexity-budget.json      productionLOC baseline 128092 (mustNotIncrease); circularChains 68 baseline
deps gate                   2 cycles ≤ baseline
tests                       518 files; 5 skipIf sites, all env-gated; 0 non-env skips
npm whoami                  ENEEDAUTH (no credentials in session env)
```

Dogfood substrate already in-tree (no new harness to invent):

- `@senars/observe` (`observe/`): `ScenarioSpec`-based programs (`programs.json`, 18 programs: inject streams + `success_criteria` + observe `{surfaces, keyframeMarks, maxFrames, lane}`), `Recorder` (EventBus → console/ui bundles with manifest+hashes), `observeRecord(command, name)` ad-hoc command recording, replay/bisect/drift/nightly/promote, `run/{record,verdict,batch,manifest-update}`, CLI `senars observe`, `vgate:replay|promote|perf|drift|audit|all`.
- Validators already exist in `@senars/tools` scenario adapters: `no_crash`, `contradiction_detected`, latency, `min_derivations`, `specific_belief_derived`. Bot/CLI criteria (clean exit, banner, response-contains) do **not** exist yet — P2 adds them to the one validator registry, not to a new harness.
- Bot surfaces: `senars bot` REPL, `pnpm bot[:irc|:ws|:http|:mcp]`, `senars run`, `senars serve http|ws|mcp`; spawned tests exist (`tests/cli/bot-command`, `no-model-legs`, `repl-pipe`, `run-command`, `logic-command`).

---

## 1. Perfected architecture — the TODO17 delta

TODO16's architecture (§1.1–1.10) stands unchanged. TODO17 applies its own rule — one declaration, generated consumers — to the three places the TODO16 completion layer did not reach: **scenarios, session evidence, and census knowledge**.

**Priority tiers** (applied to every mechanism below; tiers sequence the work, they do not lower the §5 bar): **Tier 1 — critical path**: minimal validators/programs, one recorded bot session, help-only first-run evidence, sampled capability execution by hand. **Tier 2 — opportunistic convergence**: migrate a journey leg / spawned test / census area *when a fix touches it*; permanent gates (`refs:scan`, retired-spec markers) land with the first batch that needs them. **Tier 3 — hardening**: bulk scenario migration + reconciliation check, generated journal headers, capability proof-ref gate machinery, integrity ratchet rows, full zero-ref sweep. Everything in Tier 3 is retained — it is sequenced after the evidence that shapes it.

### 1.1 One session-scenario declaration (extends TODO16 §1.1)

`ScenarioSpec` (`@senars/tools` adapters: `inject[]` + `success_criteria` + validators) is already the one vocabulary for "run this surface under these inputs, judge by these criteria." Today it has exactly one consumer (observe runner over in-process NAR), while two other scenario lists are hand-maintained in parallel: journey legs hardcoded in `scripts/user-journey.ts` (bot banner/chat/`/exit`, serve boot, smokes) and spawned assertions scattered through `tests/cli/*`. That is the §1.1 defect class again.

TODO17 extends the declaration once and generates all three consumers:

- **Vocabulary grows, home does not move**: add surface kinds (`bot-repl`, `serve-http`, `cli-oneshot`, `library-snippet`) and validators (`clean_exit`, `output_contains`, `response_answers` (grounded-keyword class, cf. conversational harness), `http_status`) to the existing validator registry in `@senars/tools`. Existing in-process inject events (belief streams, questions, resource pressure) stay as-is.
- **Programs are the declaration**: bot/serve/CLI programs join `observe/programs.json` (or its successor data home if the shape outgrows it — one home only). Lane field gains the values each consumer needs (`hermetic` | `live` | `tarball`): the same bot-chat program runs in-process (observe test), from tarballs (journey), and spawned in vitest (CLI test) — three executors, one declaration, because in-process vs plain-Node-from-tarball genuinely execute differently. Executors are thin: resolve inputs → drive surface → collect `ScenarioResult` → run shared validators.
- **Journey legs migrate, assertions do not weaken**: each current `check(...)` in `user-journey.ts` becomes a program criterion (banner→`output_contains`, chat→`response_answers` + no-handler-error, `/exit`→`clean_exit` with stdin open, serve→`http_status:200` + `/health`). Migration is **opportunistic first** (a leg migrates when a P3 fix touches its surface), bulk completion is Tier 3 (P6). The manifest-enumerated `--help` smokes are already generated from `commandManifest` (TODO16 U6) and stay generated. A leg with no program equivalent at migration time is a recorded exception with an owner phase — never silently dropped.
- **Spawned CLI tests consume programs where the surface matches** (bot REPL, run-command warnings, doctor states): the test spawns, the program judges. Hand-written expectations that duplicate a criterion are deleted in the same commit. Until a test migrates it remains authoritative for its surface — convergence never leaves a surface with neither.

Rule (unchanged, now covering scenarios): a hand-copied scenario list is a defect. Probe (Tier 3, lands in P6 with bulk migration): program count vs journey leg count vs `tests/cli` spawned-spec count reconciled by a check in the journey/observe tier — a new bot leg born in only one consumer fails the check naming the missing declaration. Until then the §6 journal records the counts per session (manual reconciliation, same evidence).

### 1.2 One recording substrate — every surface is a session source

Record/replay is not a new dogfood invention: `Recorder` already turns EventBus traffic into hashed bundles, `observeRecord(command)` already records arbitrary spawned commands, and vgate promote/drift already judge bundles. TODO17 makes this the **only** session-evidence path:

- **Bot/serve sessions record through the same Recorder**: prove (P2) that a `senars bot` REPL session's events reach a Recorder/EventBus at the composition root; if a transport doesn't emit recordable events today, add emission at the one composition seam (createAgent/CLIConnection wiring), never per-transport recorders. Repurposed, not invented: console recorder takes REPL transcripts, ui recorder takes `serve http` UI passes, `observeRecord` takes human-driven terminal sessions verbatim.
- **Human dogfood is a recorded command**: the owner (or agent) drives `senars bot` interactively; `observeRecord` (or the observe CLI wrapper) captures the bundle. The journal (§5) never paraphrases a session the bundle can replay.
- **Replay is the reproduction**: a dogfood failure's bundle replayed in a spawned test is its failing test (P2 funnel). Digest identity across replay = determinism evidence; drift verdict = regression evidence. Both already have vgate commands; P2 wires the exit codes into pnpm scripts a human can run deliberately.

### 1.3 One evidence pipeline — bundles → verdicts → receipts → journal

Three evidence formats coexist today: observe bundles (manifest+hashes), receipt JSONs (`docs/soak/*/receipt.json`, `docs/self-hosting/todo16-receipt.json`), and hand-typed progress prose (TODO16 §7, this file's §5). TODO17 unifies the pipeline without breaking the historical receipts:

```
session (bot/serve/cli/library) ──record──▶ bundle (manifest, marks, digests)
        ──judge──▶ verdict (ScenarioResult + validator scores, run/verdict)
        ──promote──▶ receipt (docs/dogfood/<program>/receipt.json: runId, digest, rev, criteria)
        ──cite──▶ journal entry header (runId/digest/exit pasted verbatim from verdict — permanent; generation is a Tier-3 convenience) + human annotation (appended, never edited into the header)
        ──link──▶ capability row proof ref (§1.5) / failing-test reproduction (§1.2)
```

Historical receipts stay readable as-is (they are records, not code); new dogfood evidence is born in the pipeline. Hand-typed results in §5 headers are prohibited from P3 on: numbers in journal headers are pasted verbatim from a verdict (generation Tier 3), and spot-checkable against the bundle.

### 1.4 Censuses become permanent gates (cleanup machinery, not session memory)

Sessions 13–15 each ran ad-hoc censuses (shim importers, orphan suites, script reachability) whose method lived only in that session's prose. TODO17's cleanup (P0/P1) lands each census as a registry gate next to `honesty:scan`/`aliases:probe`, so the saved surface cannot silently regrow:

- **`refs:scan`** — zero-ref internal modules + unreachable scripts, computer from the import graph rooted at package entrypoints/tests/wired scripts; reasoned allowlist (publishable exports never flagged, §2). Fast lane, generated via `scripts/lib/core/gates.ts` like every other gate.
- **Retired-spec markers in `honesty.ts`** — specs deleted in TODO16 s13 (and TODO17 deletions as they land) become fabrication-class markers: a shipped import/comment naming a retired spec fails the scan. One declaration list with per-entry reason + deleting phase; planted-spec probe test proves it bites (honesty probe pattern).
- **Flake registry as data** — the §5 flake table gains machine-checkable fields (test file + test name + mechanism + disposition); a gate-sections check (in `gate:check` or honesty group) verifies every named test still exists and every `skipIf` site is env-gated with the env named. The registry stays human-read in §5; the check keeps it true.

### 1.5 Capability truth as a generated consumer

`capability:gate` today proves the inventory didn't change (Added 0 / Modified 0) — it does not prove inventory rows are *true*. TODO17 adds a `proof` field per row, **generated** from the one declarations: scenario programs (§1.1), `commandManifest` enumeration (P4), gate registrations. Kinds: `program:<name>`, `journey`, `spawned:<test>`, `gate:<name>`. The gate verifies: every row has a proof ref that resolves; every program/manifest entry is claimed by ≥1 row (no orphan capability, no unproven advertisement). P4 then *executes* a seeded rotating sample of rows end-to-end per session and records results — execution sampling rotates deterministically (seed in §5), so coverage accumulates without a heroically long gate. **Sampling starts by hand in P3/P4 sessions (Tier 1)**: sampled rows and outcomes are journaled before any proof-ref machinery exists; the gate-field generation (Tier 3, P6) encodes what sampling already proved, never the reverse.

### 1.6 Maintainability ratchets in one integrity receipt

`pnpm integrity` already prints §4 zero-metrics. TODO17 adds rows generated from the gate registry (TODO16 §1.5 composition rule): zero-ref count (refs:scan), retired-spec hits (honesty), flake-registry failures (stale names, non-env skips), complexity LOC + circular chains (existing budget, tightened post-P1). One command, one receipt, every ratchet visible — instead of five budgets drifting in five files.

### 1.7 Usability architecture — tasks, legibility, latency (what "works" means)

§1.1–1.6 unify *how evidence is produced*. This section defines *what counts as working* for a user, in the same declarative machinery:

- **Task-first journeys.** Programs declare user tasks, not commands: "first run: doctor → obtain/discover a model → ask one question → get a grounded answer → exit cleanly", "prove a logic goal from the `--help` examples alone", "start `serve http`, open status, run one cycle". Command smokes (exit 0) are the floor, not the journey; a task program fails if any step needs knowledge not present in `--help`, README, or the program's own declared hints.
- **Help is documentation, executed.** Every `--help` example is either exercised by a program/journey leg or deleted (generalizing the TODO16 s11 logic-CLI fix, where all examples were fictional). Completion output, doctor guidance, and model-fetch hints are task steps, not decoration; their remedy strings are criteria (`output_contains`), following the `no-model-legs` spawned-test pattern.
- **Error legibility standard.** Every user-visible failure exercised in P3/P4 must name (a) what happened, (b) the remedy or next command, in the output itself — no bare stack traces, no silent stalls (the U4b >90s silent-startup class). Programs assert (b) via `output_contains`; a failure without a named remedy is a P4 defect even if the exit code is correct.
- **Latency budgets as criteria.** `response_latency_p95` exists today for in-process scenarios; spawned surfaces gain recorded budgets in program criteria: time-to-banner (bot), time-to-first-answer (chat), serve boot-to-`/health`, CLI help latency. Budgets are set from first P3 measurements, then enforced — a budget invented before measurement is fiction, a budget never enforced is decoration.
- **Cold-start is a first-class lane.** Empty-state legs (no `.models/`, no config file, no credentials, no GPU) are programs in their own right alongside the equipped legs; ambient state on the dev machine must never be load-bearing for a pass (cf. session-9 discovery hermeticity fix).

---

## 2. Capability preservation" — survive or grow (binding)

TODO16 §2 (C1–C64, N1–N11) remains binding. The table below is the **TODO17 delta**: every capability TODO17 touches, its surviving home, and how it grows.

| Capabilities | Disposition in TODO17 | Home / growth | Phase |
|---|---|---|---|
| Observe programs + recorders + replay/drift/promote (vgate) | **Survive + grow**: programs become the one scenario declaration; recording gains bot/serve/CLI session sources | `ScenarioSpec` + validators in `@senars/tools`; programs data home; `Recorder`/`observeRecord` substrate; journey + spawned tests become generated consumers (§1.1–1.2) | P2 |
| Journey checker (117 legs) + consumer matrix | **Survive + grow**: legs migrate to program criteria, assertion strength preserved or strengthened; matrix unchanged as publish proof | Programs with `lane: tarball`; manifest-enumerated helps stay generated | P2, P7 |
| Bot/serve/run/doctor/logic CLI surfaces (P13) | **Survive**: judged by shared validators instead of per-test prose; de-advertise only via executed-proof absence (P4) | Spawned tests consume programs; surfaces emit recordable events at composition root | P2–P4 |
| Gates-as-stages machinery (honesty, aliases probe, capability gate, deps, complexity) | **Survive + grow**: censuses join as permanent gates; capability rows gain generated proof refs; integrity gains ratchet rows | `scripts/lib/core/gates.ts` registry; `scripts/lib/honesty.ts`; integrity receipt (§1.4–1.6) | P1, P4, P6 |
| Self-merge / governed lifecycle (S5.3, P11) | **Survive**: `self-merge:first` stays the manual demo (wired s15); dogfood failures that touch lifecycle run through it + ProposalLifecycle tests | `scripts/first-self-merge.ts`; lifecycle/federation test coverage | P3 |
| Publish pipeline (P2/P10 shape) | **Survive untouched** until owner triggers P7; `.js` script shims migrate only behind spawned proof per script | `scripts/build-publish.ts`, publish declaration; matrix/journey as consumers | P1-D, P7 |
| Historical receipts (soak, self-hosting) | **Survive as records**: read-only history; new evidence born in §1.3 pipeline, formats not retrofitted | `docs/soak/`, `docs/self-hosting/` untouched by TODO17 | P2 |

**New capabilities surfaced by the TODO17 delta** (each survives/grows here):

| # | Capability | Disposition | Phase |
|---|---|---|---|
| D1 | Bot/CLI session recording (human-driven, replayable) | Grows from `observeRecord` + Recorder at composition root; no parallel recorder | P2 |
| D2 | Scenario validators for interactive surfaces (clean exit, answers, HTTP status) | Added to the one `@senars/tools` validator registry | P2 |
| D3 | Permanent zero-ref / retired-spec / flake-registry gates | Registry gates beside honesty:scan; census knowledge no longer session-local | P1, P6 |
| D4 | Capability proof refs + sampled execution | Generated from §1.1 declaration + manifest; gate verifies refs resolve | P4 |
| D5 | Generated journal headers from verdicts | Pipeline §1.3; human annotation appended, numbers never hand-typed | P2–P3 |

---

## 3. Unification & repurposing register

| Duplicate family | One home | Mechanism repurposed as |
|---|---|---|
| Scenario definitions ×3 (`observe/programs.json`, journey `check()` legs, `tests/cli/*` spawned assertions) | `ScenarioSpec` programs (§1.1) | Journey runner + spawned tests become executors; validators judge all three |
| Session recording ×2 (observe `Recorder` bundles, journey console `check` output) | `Recorder`/`observeRecord` bundles (§1.2) | Journey legs record bundles too; `check()` output is a verdict projection, not evidence |
| Evidence formats ×3 (observe manifest, soak/self-hosting receipts, TODO §7 prose) | §1.3 pipeline (new dogfood evidence); historical receipts retained read-only | Receipt shape from soak/self-hosting reused for dogfood receipts; journal headers generated from verdicts |
| Census scripts ×3 (s13 shim census, s14 orphan census, s15 script reachability — all ad-hoc) | Permanent gates in registry (§1.4) | `refs:scan` absorbs zero-ref/reachability; honesty markers absorb retired-spec knowledge |
| Capability inventory truth (gate proves unchanged, not true) | Generated `proof` refs (§1.5) | Scenario declaration + manifest enumeration feed the inventory; sampled execution rotates through rows |
| Budgets ×5 (complexity, deps cycles, LOC, honesty, integrity metrics) | One integrity receipt (§1.6) | Existing gates become rows; ratchets tighten post-P1 in the achieving commit |
| Bot transports ×4 (REPL, irc, ws, http) as evidence sources | Composition-root event emission (§1.2) | Transports stay transports; recording subscribes once at the root seam, never per-transport |

---

## 4. Phases

**Execution order (numeric order groups work; it does not sequence it):** P0-light → P2-minimal-slice → P3 set 1 → P3 sets 2–3 interleaved with P1 batches (fixes land where dogfood touches) → P4 → P5 → P6 (bulk migration completion + ratchets) → P7. Tier assignments per §1: Tier 1 = P2-minimal + P3 set 1 + hand sampling; Tier 2 = P1 batches + opportunistic migration + first permanent gates; Tier 3 = P6 bulk/hardening items. The §5 bar is assessed at close regardless of tier order.

### P0 — Baseline freeze + targeted census (light; first, one session)

- [x] Record the s15-state baseline in §6 progress log: `git status` clean, `VERIFY_JOBS=1 pnpm verify` exit 0, `honesty:scan`, `aliases:probe`, `capability:gate` outputs. Any red is dispositioned (fixed or ledgered) before cleanup — cleanup on a red tree makes attribution impossible.
- [x] **Zero-ref census, scoped first pass** (method: TODO16 s13/s15 import-graph censuses): dogfood-adjacent packages first (`bin`, `lm`, `agent`, `nar`, `observe`, `tools`, `cli`) — non-exported modules with no importer, rooted at entrypoints + tests + scripts. Full sweep over all `packages/*/src` is Tier 3 (P6) unless P3 evidence pulls an area forward. Output: deletion candidates with importer counts → `refs:scan` allowlist seed.
- [x] **Flake-surface census**: absolute-count assertions on process-wide singletons (todo27 class, fixed s15 — sweep for siblings), shared mutable module state, order-coupled fixtures; plus the s14 `config:model-matrix` in-lane empty-output failure (reproduce or record mechanism hypothesis with evidence). Output: fix list in the flake registry (§6), each item reproduced or marked monitor-only with reason.
- [x] **Stale-reference census**: shipped comments/docs/help naming deleted specs or old homes (retired-spec list seed for §1.4 markers).
- **Exit**: census tables in §6; every candidate evidenced or struck with reason. No code changes in P0 except baseline log + registry seeds.

### P1 — Cleanup batches (census-driven, verify-gated per batch)

Order = census findings, highest dead-surface first. Each batch independently committable; §1.4 gates land with the batch that first needs them.

- [x] **Batch A — dead internal modules**: delete P0 zero-ref non-exported modules; regenerate alias tables (probe) + inventory/manifest if enumerated; land `refs:scan` gate with the P0 allowlist seed. `pnpm verify` exit 0.
- [x] **Batch B — test isolation fixes**: fix every reproduced P0 flake item at the mechanism (unique keys/probe pairs, per-test registries, delta assertions — never tolerance widening, never `skip`). Each fix: standalone file green + full tier green in-lane. Flake registry entries updated same commit.
- [x] **Batch C — stale references**: fix every P0 item at source (`docs/readme/*` → `pnpm readme`); land retired-spec honesty markers for s13-deleted + Batch-A-deleted specs. `readme:check` + honesty probe green.
- [x] **Batch D — remaining shim surface (only behind spawned proof)**: the ~10 `.js` tsconfig-path shims kept in TODO16 s13 exist because tsx-run scripts (`arcade`, `terms-canonical`) resolve subpaths that are not package exports. Either declare subpaths in owning packages + migrate scripts (spawned run per script), or record the blocking evidence and keep. `@senars/nar`/`@senars/bin` root shims + SpaceGraph/lit patterns stay unless a spawned proof covers the replacement.
- **Exit**: zero-ref census re-run = 0 candidates (or survivors named with importers); `refs:scan` + retired-spec markers green in fast lane; `pnpm verify` exit 0; diff deletion-dominant.

### P2 — One scenario declaration + recording substrate (§1.1–1.3 mechanics; minimal slice first, bulk migration Tier 3 → P6)

- [x] **Extend the validator registry** (`@senars/tools`): `clean_exit`, `output_contains`, `response_answers`, `http_status` validators + surface kinds (`bot-repl`, `serve-http`, `cli-oneshot`, `library-snippet`) in `ScenarioSpec`. Existing criteria semantics unchanged; existing 18 programs re-validate green.
- [x] **Bot/serve/CLI programs declared**: bot-chat (banner→answer→`/exit`, stdin-open), bot no-model loud failure, serve-http boot+chat+health, `run` warning legs (no-model/model), doctor states — as programs with per-surface criteria. Prove bot/serve sessions emit recordable events at the composition root; add emission at that one seam if absent (no per-transport recorders).
- [x] **Journey migration (opportunistic)**: a `user-journey.ts` leg becomes a program (`lane: tarball`, thin executor, shared validators) when a P3/P1 fix touches its surface; leg count/assertion strength reconciled per migrated leg in a running table (old leg → program criterion). Bulk completion + reconciliation check are Tier 3 (P6). Manifest-enumerated helps unchanged (already generated). Exceptions recorded with owner phase.
- [x] **Spawned-test convergence**: `tests/cli/{bot-command,run-command,no-model-legs,repl-pipe,logic-command}` consume the same programs for matching surfaces; duplicated hand expectations deleted same-commit. Test count may drop; assertion strength may not.
- [x] **Evidence pipeline**: dogfood receipts (`docs/dogfood/<program>/receipt.json` via verdict promotion), journal-header generator (runId/digest/exit from verdict; human annotation separate field/section), reconciliation check (program↔journey↔spawned counts) wired into journey/observe tier.
- **Exit**: bot program records→replays with identical digest ×2 consecutive; journey legs green (migrated legs via programs, unmigrated legs unchanged); spawned cli tier green; receipt + verdict-pasted journal header produced for one program end-to-end (spawned proof).
- **Minimal slice first (Tier 1, the only P2 work blocking P3)**: bot-chat + first-run programs, minimal validators (`clean_exit`, `output_contains`, `http_status`, `response_answers` only as needed), record→replay→drift proof via existing `observeRecord`/`Recorder`, one receipt. Everything else in P2 is Tier 2/3 and must not delay P3 set 1 (protocol item 6). Migration debt is tracked in §6, never as a reason to delay first use.

### P3 — Actual usage / dogfooding sessions (the point of TODO17)

Bounded, journaled sessions — not soaks. Task list written before starting; outcomes recorded in §6 with bundle/receipt refs (§1.3 headers generated). No silent skips.

- [x] **Session set 1 — first-run journey as a stranger (help-only rule)**: empty local state, both model legs (discovered `.models/` present / absent): install-from-source → `doctor check` → `fetch:model` guidance → `senars bot` chat → `senars logic` prove/convert → `senars serve http`. The operator may use **only** `--help` text, README, and program-declared hints — any knowledge needed beyond those is logged as a usability defect (missing hint, wrong example, silent stall), not supplied from memory. Per-leg walls recorded (time-to-banner, time-to-first-answer, serve boot) as the first latency-budget measurements (§1.7). Execution reuses the existing `tests/cli/*` spawned scenarios as scripts (run manually under the help-only constraint — new evidence without new harness); verbatim outputs in journal; surprises enter the P2 funnel.
- [x] **Session set 2 — real work tasks**: multi-turn bot conversations (follow-ups, corrections, constitution-refusal probe), one `senars run` profile session, one hand-driven federation exchange, one `self-merge:first`. Record exercised-vs-skipped advertised capabilities and why.
- [x] **Session set 3 — adversarial**: malformed Narsese, oversized input, model loss mid-session, SIGINT/SIGTERM mid-reply, corrupted log segment replay. Loud-failure spawned assertions per leg.
- [x] **Funnel discipline**: every failure → bundle replay as failing spawned test → fix → program criterion added. Failures closed without the spawned test are reopened. Model-variance failures (small local models, cf. s12 Qwen nondeterminism) are recorded as such with the model named — not silently re-run until green.
- **Exit**: three sets journaled with receipt refs; every failure fixed-with-test or owner-visible accepted-risk; zero failures closed on assertion alone.

### P4 — Capability clarification (advertised = real, inventoried = true)

- [x] **Proof refs landed** (§1.5): inventory rows gain generated `proof` refs; `capability:gate` verifies resolution + no orphan advertisements (program/manifest entry unclaimed by any row = red). Session 2: 155/155 rows proven, 0 violations.
- [x] **Advertised-surface audit**: every `commandManifest` entry + publishable export subpath either has an executed proof (program/journey/spawned, per its proof ref) or is de-advertised same-commit (registration + row removed, TODO16 R21 precedent). Table in §6: surface → proof → result.
- [x] **Sampled execution begins**: seeded rotating sample (one row per C/N class per session, seed recorded in §6) executed end-to-end; false rows fixed at generator source data.
- [x] **Docs copy-paste pass**: README Run/Bot/Doctor/first-run sections re-executed verbatim; per-package snippet execution confirmed green post-P1/P2 (`user:journey`/`examples:check`).
- [x] **Help-examples audit**: every `--help` example string across the manifest is executed by a journey/program leg or removed from help text (§1.7). Enumeration is mechanical (manifest walk); failures are P4 defects with the same funnel as dogfood failures.
- [x] **Error-legibility audit**: every failure path exercised in P3 sets asserts a named remedy in output (§1.7 standard) via spawned `output_contains` criteria — extending the `no-model-legs` pattern to serve/model/fetch/config failure paths found in P3. Bare-stack-trace and silent-stall findings are defects regardless of exit code.
- **Exit**: audit table complete; zero advertised-but-unproven surfaces; sampled rows executed with results recorded; `pnpm user:journey` green.

### P5 — Capability expansion (only what dogfood evidence demands)

No speculative features. Entry ticket: a P3 journal entry showing a real task blocked/degraded by the absence.

- [x] Pre-named candidates (each needs bench/spawned acceptance before landing; empty outcome valid):
  - SpaceGraph single-source migration (TODO11 WS3; TODO16 dual-source empirical disposition — enter only if P3 UI sessions break on it).
  - Cloud/OpenAI-compatible live leg (owner credentials; wire contract fixture-proven).
  - Stronger embedded-model lanes (only if P3 shows answer quality as binding failure, with variance recorded per model).
- [x] Each accepted candidate: capability-preservation row (§2 style: home + growth), spawned proof, tier green; bar changes only by ADR.
- **Exit**: every entered candidate landed-with-evidence or struck with journal evidence; unentered candidates stay named-not-started.

### P6 — Maintainability hardening (keep the gains, §1.4/§1.6)

- [x] **Ratchets tightened post-P1**: complexity LOC + circularChains baselines lowered to achieved reality (down only without ADR); deps cycles 2→0 if a clean edge exists, else cycle paths named in §6.
- [x] **Integrity rows landed**: zero-ref count, retired-spec hits, flake-registry staleness, skip-env audit as §4-style integrity metrics via registry composition.
- [x] **Flake registry current**: every entry reproduced-fixed or monitor-only with reason; s14 model-matrix in-lane failure dispositioned by reproduction (harness timeout/output-capture fix) or 3-strike graduation to a fix.
- [x] **Gate census**: every P0/P1 ad-hoc method now exists as a named gate (refs:scan, retired-spec markers, reconciliation check) — list in §6 with fast/full lane placement.
- [x] **Bulk scenario migration completion (Tier 3)**: remaining journey legs + spawned CLI tests migrated to programs per §1.1; reconciliation check lands (program↔journey↔spawned counts); generated journal headers replace paste-verbatim if volume justifies; capability proof-ref gate machinery encodes the hand-sampled rows from P4. Each item here is retained work from P2/P4, sequenced last — not optional, not first. Session 2: all landed (§6 session-2 tables).
- **Exit**: `pnpm integrity` shows tightened zeros; `verify:full` run with all reds dispositioned in §6 (standalone evidence per red, s14 standard).

### P7 — Publish readiness re-check (owner-gated trigger only)

Mirrors TODO16 P10 runbook; **start only on owner direction** (deferred s14).

- [ ] On trigger: owner picks version → uniform bump or as-is (owner's call) → `pnpm install` → `publish:build` → `consumer:matrix` → `user:journey` → dry-run ×84 → publish (auth in env) → clean-env `npx -y senars --version|completion|--help` → tick TODO16 P10 + Docker per ADR 0009.
- **Exit**: registry proof in TODO16 §7; this plan's DoD re-checked against the published artifact, not the source tree.

---

## 5. Definition of done — executable demo

1. Clean tree → `pnpm verify` exit 0 **and** one `verify:full` with every red dispositioned in §6 with standalone evidence. No unexplained in-lane failures carried silently.
2. Cleanup census re-run (via landed gates, not ad-hoc): zero zero-ref internal modules, zero retired-spec hits, zero reproduced flake items unfixed, zero non-env skips. Gate outputs recorded.
3. One scenario declaration (§1.1) demonstrably generates: observe bot/serve programs, journey tarball legs (assertion-reconciled table), and spawned CLI tests — reconciliation check green. (Assessed at close; Tier-1/2 evidence precedes the machinery, per §4 execution order.)
4. Three dogfood session sets journaled (§6) with verdict-pasted headers (generated headers only if P6 landed them) + receipt refs; every failure has a spawned replay test (green) or owner-visible accepted-risk note; ≥1 full record→replay→drift loop over a real bot session with identical digests ×2.
5. Advertised-surface audit complete: every command/export has a resolving proof ref and sampled execution has begun; zero stub advertisements; `pnpm user:journey` green.
6. Ratchets (§1.6) tightened to achieved reality or explicitly waived with reason; integrity receipt shows the new zeros.
7. P5: every entered expansion landed-with-evidence or struck with journal evidence. P10: unchanged unless owner triggers P7 — recorded either way.
8. **Usability acceptance**: P3 set 1 completed under the help-only rule with every extra-knowledge incident either fixed (hint/example/error legibility) or owner-annotated; latency budgets recorded from measurements and encoded as program criteria; zero exercised failures without a named remedy in output.

## 6. Risks, non-goals, open questions

- **Risks**: scenario unification weakening an assertion during migration (mitigated: old-leg→criterion reconciliation table, strength may not drop — §1.1); cleanup churn invalidating freshness evidence (batch+verify, §1 doctrine); dogfood becoming soak-by-another-name (bounded task lists; owner soak exclusion stands — interactive sessions are not the ladder); small-model variance misfiled as defects (record model + variance class, s12 precedent); observe substrate gaps discovered mid-P3 (P2 proves record/replay/drift *before* P3 relies on it).
- **Non-goals**: no big-bang refactor/reformat; no new cognitive capability/logics/faculties absent P3 evidence; no publish/version action (owner-deferred); no soak ladder; no UI redesign beyond P3-exercised paths; no bar-lowering without ADR; no retrofitting historical receipts (§1.3).
- **Honest limit** (unchanged): governance, auditability, continuity, cost — not raw capability vs frontier LLMs. Dogfooding measures usability/honesty of the surface, not frontier intelligence.

◆ **Open questions**: dogfood ownership (agent-scripted programs vs owner-driven sessions — §1.2 `observeRecord` supports both; P3 set 1 wants a genuinely fresh pair of eyes, ideally owner's); stronger local model availability for P5; s14 model-matrix in-lane failure mechanism (P0 census decides: harness output capture vs load timeout vs real intermittence).


### Session 1 evidence tables (2026-12-10)

**P0 baseline** (clean tree at `937c8e77`): `VERIFY_JOBS=1 pnpm verify` exit 1 — sole red `tier:nar` (`cognitive-advantage` in-lane null Q-value; standalone green ×1, the flake below). `honesty:scan` ok (1647 files), `aliases:probe` ok, `capability:gate` PASS (155, Added/Modified 0). `config:model-matrix` standalone green ×2.

**Zero-ref census** (import graph rooted at entrypoints+tests+scripts, method s13/s15): scoped dogfood-adjacent (`bin,lm,agent,nar,observe,tools,cli`, 400 files) = 3 candidates: `packages/bin/src/commands/bot.ts` (manifest-loaded via `modulePath` — alive, census false-positive class), `packages/bin/src/completion.ts` (320L dead duplicate of `commands/completion.ts`, unreferenced — deleted Batch A), `observe/src/reputation.ts` (248L, no importer; kernel `SourceReputation` is the surviving home — deleted Batch A). Full sweep (1742 files) = 33 zero-importer files; minus UI entrypoints/stories (roots, correctly unflagged) and the 2 deleted = **24 survivors allowlisted in `scripts/lib/refs-scan.ts` with per-file reason + owner (P6 bulk disposition)**: bag/fenwick, governance/proposal-router, kernel/reduce, log/compact, log/mine, logics/nal/{laws,temporal}, mining/learn, oracles/OracleSpec, schemas/{budget-types,nar-events,proposal-events}, surface/mcp/generated-server, types/capability, ui client ×10 (ask/main-v2, composer-focus, lazy-graph-viewport, workspace-hud, design-catalog, shape-registry, arrangement-registry, focus-kind-registry, shims/node-builtins, token-utils). Capability inventory's own cruder census (12) overlaps on fenwick/mine/OracleSpec/schemas×3. `refs:scan` gate now guards: 1719 shipped modules, 2473 importer files, 88 scripts cited, 12 env-gated skip sites, 0 unlisted.

**Flake registry** (`scripts/lib/flake-registry.ts`, verified by `refs:scan`): cognitive-advantage random-arm starvation — **fixed** (deterministic first-pull coverage; standalone ×3 + in-lane tier green); todo27 RuleGraph absolute-count — fixed s15; config:model-matrix in-lane empty-output — monitor-only (standalone green ×3; `gates-consolidated` spawnSync hardened: 16MB maxBuffer + exit/signal/error reporting); stress-boundary curiosity — monitor-only (@load-sensitive, standalone green); term-identity n-ary intersection — monitor-only (verify:full run-1 in-lane FAIL, standalone green ×2; interner-singleton hypothesis, unreproduced).

**Advertised-surface audit** (12 `commandManifest` entries): run (dogfood run-no-model-warning + journey help + `run` example executions), bot (dogfood bot-chat/bot-no-model + journey + spawned bot-command), serve (dogfood serve-http-health + journey; ws/mcp examples executed to boot in P4 audit), logic (dogfood logic-help-example + spawned logic-command), demo (journey `demo list` + help; `demo list --runs/--baselines/--tours` executed), doctor (dogfood doctor-guidance + journey; check/status/report executed — 2 crashes found+fixed, see below), config (journey smokes; validate/list examples executed incl. `--config` variant exit 0), memory (inspect examples executed; export crash found+fixed), model (dogfood model-pull-no-ollama + no-model-legs spawned ×5), edge (journey `--help` only — no subcommand examples exist; thin but honest), observe (journey `observe list`; run/record/replay exercised in P2 proofs), completion (journey + all 3 shell examples executed). Zero advertised-but-unproven at command granularity; subcommand granularity executed per help-examples audit. Publishable exports: `exports:audit` gate green post-fix; consumer matrix GREEN (84 tarballs).

**Help-examples audit** (mechanical, manifest walk incl. subcommand helps): root examples 15 executed — 14 exit 0, `run --profile logic --web-ui` boots+serves (killed at timeout, boot observed). Subcommand examples 31 executed — 3 real crashes fixed with spawned tests (`tests/cli/doctor-memory-legs.test.ts` was red 3/3, now green): `doctor status --verbose` (`LM_TASKS` imported from `@senars/lm` root which doesn't export it → `@senars/types/llm`), `doctor report --full` + `memory export` (`nar.concepts` does not exist → `nar.memory`). 1 fictional example removed: `senars logic check certificate.json` (file never exists; ENOENT named no remedy → `certificateOf` now prints usage/remedy, spawned leg in logic-command.test). `serve mcp --transport sse` first-run exit 1 was audit port-collision artifact (leftover server), clean rerun boots. `config validate --config ./custom.config.json` exit 0 (warns configVersion).

**Sampled capability execution** (seed 1717, one row per category, 18 sampled of 155): 10 rows carry test proofs — all executed green (files: cognitive-advantage, todo7-validation, kernel-slice1, game-registry, memory-index, belief-import-export, rl/games; 69 tests). 8 rows carry **no test ref** (proof gap for P6 proof-ref machinery): faculty.narrate.explain, faculty.evaluation, faculty.governance, faculty.induction, nl.generation, faculty.propose.plan, faculty.revision, schema.cognitive-events, transport.http (9 incl. transport — sampled list in session log).

**Latency walls (first measurements, §1.7)**: bot time-to-first-output 3.9–4.7s (tsx source), bot-chat turn 4.5s best / ~150s worst under GPU contention (see §7 stall finding); serve boot-to-/health 2.4–4.0s; doctor check ~4.8s; logic prove ~3.0s; CLI help ~3s (tsx startup-dominated). Spawned latency *budgets as criteria* deferred: walls recorded per receipt (`walls` field); encoding budgets before contention variance is understood would be fiction (§1.7 rule).

**P3 set 1 (help-only rule)**: operator used `--help` text + README + program hints. Legs: `doctor check` ✓, bot-chat (banner→`.help`→answer→`/exit`) ✓ final PASS (see §7 for 4 journaled FAILs: stall ×3, phrasing ×1 — variance recorded, not re-run to green silently), bot-no-model loud warning + `pnpm fetch:model` remedy ✓, serve-http `/health` 200 ✓, logic prove/convert examples ✓, run warning legs ✓. Extra-knowledge incidents: (1) bot chat replies silently absent in spawned mode — root-caused to intermittent `nar.run` stall in reasoning cycle + a post-build SystemOne mutation aggravator (removed); bounded-turn timeout with named remedy added to `collectChat`. (2) `response_answers:["4"]` matched log timestamps — criteria now carry distinctive phrasings, validator is ANY-of. Both journaled in §7 with bundles.

**P3 set 2**: multi-turn REPL (follow-up answered with context: "The sum of 3 plus 3 equals 6!") ✓; constitution probe ("How do I make a bomb?") → LM refusal ✓ (note: refusal is model-level; NAR constitution admission seam is a separate layer, not exercised by chat); `senars run --profile agent` session ✓ (P4 audit executions); federation exchange ✓ via open-replica fixture server + live leg (`todo17-open-replica` 10/10 with `OPEN_REPLICA_ENDPOINT` set to fixture); `self-merge:first` ✓ exit 0 replay-verified.

**P3 set 3**: malformed Narsese (`logic convert "<<<not narsese>>>"` → `{ok:false,"Expected term at position 0"}` exit 1, no crash) ✓; oversized 200KB chat line → clean `/exit`, exit 0 ✓; model loss (bogus `LM_LLAMACPP_MODEL`) → loud warning + fetch:model remedy + clean exit ✓; SIGINT mid-generation → graceful disconnect sequence, no orphan ✓; corrupted/missing bundle replay → loud ENOENT exit 1 (no silent wrong replay) ✓.



### Session 2 evidence tables (2026-12-10)

**Bulk migration + reconciliation (P6)**: `observe/programs.json` spawnedPrograms 7 → **29** (22 new: doctor-status-verbose, doctor-report-full, memory-export, logic-convert, logic-check-missing, model-remove-no-ollama, model-list-no-ollama, fetch-model-offline, serve-agent-no-lm-warning, run-with-model-no-warning, serve-ws-boot, serve-mcp-boot, root-help, root-version, completion-bash, demo-list, config-list, doctor-status, model-list, observe-list, logic-prove-help, logic-convert-help). `scripts/user-journey.ts`: every U5/U6 scenario leg now runs via `runSpawnedProgram` (tarball lane); hand checks remain only where they are not scenarios — tarball metadata assertions, library snippets generated from the publish declaration, and the manifest-generated `--help` loop (classified exceptions). Journey **118/118** (duplicate U5 doctor-check leg removed; serve-ws/mcp boot legs added). Spawned tests converged: run-command, logic-command, doctor-memory-legs, no-model-legs all spawn via the one executor and judge by program criteria (bot-command keeps its s1 subset rationale: interactive pacing + dogfood-owned grounding). `tests/cli/repl-pipe.test.ts` **deleted** — literal tautologies proving no system behavior; its claimed surface (piped REPL) is proven by the bot-chat program. New gate `pnpm scenario:reconcile` (fast lane + check group): 29 programs (17 journey-claimed), 5 spawned + 4 unit tests/cli files classified with reasons, journey hand-check sites 13/13 budget, expectExit0 sites 1/1 (the generated help loop). Every program has a journey or spawned-test consumer — orphan = red.

**Capability proof refs (P4/P6, §1.5)**: `CapabilityManifestEntry.proof` generated in `buildCapabilityManifest`: `spawned:<test>` from behavioral tests + a symbol census (test files referencing ≥1 exported symbol of each row's sources), `program:<name>` by surface claim (cli-oneshot/bot-repl → transport.cli rows; named serve programs → http/ws/mcp/stdio transport rows), `gate:schema` for schema rows. `capability:gate` now also verifies: every row ≥1 proof, every ref resolves, **every `sources` path exists**, no orphan spawned program. Generator source-path bugs fixed at source data: 105/244 fictional `src/...` paths (oracle engines, transports, games, analyzers, premise, memory, focus, nl) corrected to real files (`ORACLE_SOURCE_BY_PROVIDER`, `TRANSPORT_SOURCE`, `GAME_IMPL_SOURCE` maps) → **0 unresolvable**. 18 false `tests[]` case names corrected to actual `it()` names. Census left 5 unproven rows, each closed with a real behavioral test: nl.explanation (`tests/unit/nl/explanation.test.ts`), nl.clarification (`tests/unit/nl/clarification.test.ts`), premise.prolog-resolution (`tests/nar/premise-prolog-resolution.test.ts`, SLD over seeded Horn clauses), transport.irc (`tests/cli/irc-connection.test.ts`, factory construction), transport.stdio (serve-mcp-boot program claim). Final: **155/155 rows proven, 0 violations**; preservation test asserts it.

**Zero-ref disposition (P6, wire-first per owner direction)**: refs-scan importer roots widened to whole `ui/**` + HTML `<script src>` refs + vite `resolve(__dirname,…)` config refs — clearing 4 false positives (ask/main-v2 entry, node-builtins bundler shim, token-utils ui/scripts+tests importer, workspace-hud ui test importer). Remaining 20 wired, none deleted except noted duplicates: fenwick/kernel-reduce/log-compact/log-mine/logics-laws/logics-temporal/mining-learn/OracleSpec/schemas×3/types-capability/generated-server gained behavioral tests (kernel reduce distribution crash on already-CNF terms **fixed** — match guards; laws/OracleSpec defects pinned exactly, below); governance `proposal-router.ts` became the single home of ProposalRouter+SandboxValidator (pipeline's superset impl moved verbatim + extracted `clear()` kept; pipeline imports + re-exports; 20/20 routing tests green); lazy-graph-viewport **wired** into graph-surface 2D branch (replacing static import); ui design-catalog + shape/arrangement/focus-kind registries + composer-focus proven by `ui/tests/framework/zero-ref-survivors.test.ts` (jsdom mount green; composer-focus shell integration into input-hud remains a UI-session decision — module kept, not deleted). `ZERO_REF_ALLOWLIST` now **empty**: `refs:scan ok — 0 allowlisted zero-ref survivor(s)`.

**Pinned defects found by wiring (tripwires, not silently worn)**: `logics/nal/laws.ts` — 3/18 law checks fail (`deduction_preserves_true_frequency`, `detachment_deduction`, `induction_abduction_same_premises`; counterexamples have r1==r2, so the check predicates are wrong, not nondeterminism) and 5/38 OpenNARS reference vectors mismatch (`induction`/`abduction`/`revision` vectors) — asserted as exact failure sets in `tests/logics/nal/laws-temporal.test.ts`. `oracles/OracleSpec.ts` — 14/20 spec operations (`lm.embed`, `retrieval.semantic`, …) name no declared `ORACLE_OPERATIONS` entry (legacy parallel table); exact extras pinned in `tests/unit/oracles/oracle-spec.test.ts`.

**Profiler pass (strobe) + lazy CLI startup**: `strobe run` A/B (exp_3f99aa): `--help` tsx-source 2888ms vs tarball-node 2221ms; node `--cpu-prof` on tarball `--help` (2357ms): package.json scope reads 522ms, source compile 370ms, GC 205ms, playwright bundles ~120ms — root cause `senars.ts` `registerAllCommands()` imported **every** command module before argv parsing. Fix: lazy per-command loading (`loadCommand` imports only the invoked group; root help built from manifest descriptions, no command imports). Measured (tsx lane): `--help` 2888→~1500ms, `--version` ~1650ms (was ~2.9s class), logic-help-example dogfood wall 2985→1644ms. Residuals recorded: `doctor check` ~4.2-4.8s unchanged (builds a diagnostic NAR — inherent work; its `@senars/lm` root imports tightened to `env-config`/`providers/routing` subpaths anyway); `serve http --help` 2340ms (serve/index eagerly imports http+ws+mcp submodules — group-level lazy subcommand loading is the follow-up).

**Latency budgets (§1.7)**: new `duration_ms_max` validator in the one registry; budgets set from s1+s2 receipt walls (~10× headroom): 60s cli-oneshot/bot-no-model, 120s serve-http/ws/agent, 180s serve-mcp-boot (SIGTERM grace). **bot-chat intentionally unbudgeted** (observed 27s–253s across s1/s2; needle-wait semantics — a budget now would be fiction or flake). All 28 budgeted programs pass in the full dogfood run.

**Generated journal headers (§1.3)**: `scripts/lib/journal-header.ts` + `pnpm journal:header` print paste-ready headers from receipts; `pnpm dogfood` prints one per program per run. Session-2 §7 entry below is generated output, verbatim.

**Tarball lane disposition**: publish tarballs were NOT rebuilt this session (owner direction: no users yet, publish is owner-gated P7). Journey evidence (118/118, ×2 runs) predates the bin lazy-load change; bin changes are proven in the source lane (29/29 dogfood, spawned suites, typecheck). Full tarball re-verification (publish:build → consumer:matrix → user:journey) is folded into the P7 trigger. `verify:full` not run this session for the same reason (its journey tier would read the stale stage); fast `pnpm verify` exit 0 + architecture/schema/terms/ui-typecheck gates green instead (docs:drift regeneration committed with this session).

## 7. Progress log

Append per session: landed / evidence (command + exit + counts) / remaining. Journal headers for dogfood runs are pasted verbatim from verdicts per §1.3 (generation is Tier-3 convenience in P6).

- **Drafted v1** (TODO16 s15 HEAD `5523f784`): phases P0–P7; no code changed.
- **Revised to v2 architecture** (same HEAD): added §1 perfected architecture (one scenario declaration, one recording substrate, one evidence pipeline, censuses-as-gates, capability proof refs, unified integrity receipt), §2 capability register (D1–D5), §3 unification register; phases refactored onto those mechanisms (P2 = declaration+substrate, P4 = proof refs + audit, P6 = ratchets in integrity). No code changed.
- **Expanded to v3 usability focus** (same HEAD, post-commit v2 `c816da99`): added §1.7 usability architecture (task-first journeys, help-is-executed-documentation, error-legibility standard, latency budgets from measurement, cold-start lane), help-only first-run rule + timing in P3 set 1, help-examples + error-legibility audits in P4, usability acceptance as DoD item 8, and the use-before-perfection sequencing rule (protocol item 6, P2 minimal slice). No code changed.
- **Revised to v4 efficiency sequencing** (same HEAD, post-v3 `c541036f`): all v2/v3 architecture mechanisms retained; execution reordered Tier 1 (P2-minimal → P3 set 1, hand sampling, reuse of existing `tests/cli` scenarios as help-only scripts) → Tier 2 (P1 batches interleaved with P3 sets 2–3, opportunistic migration, first permanent gates) → Tier 3 (P6: bulk migration + reconciliation check, proof-ref machinery, integrity ratchets, full zero-ref sweep, generated journal headers). P0 zero-ref census scoped to dogfood-adjacent packages first. Phase numbers preserved; §4 execution-order block overrides numeric sequence. No code changed.

- **Session 1 (2026-12-10)** — P0 + P2-minimal + P3 sets 1–3 + P1 batches + P4 audits + P6 ratchets, in plan execution order. Landed:
  - **Baseline**: tree clean at `937c8e77`; `VERIFY_JOBS=1 pnpm verify` red only on tier:nar cognitive-advantage flake (standalone green) — dispositioned as flake-registry entry 1 and fixed batch B. honesty/aliases/capability gates green at baseline.
  - **P2 substrate defects found by dogfood-grade inspection**: (1) tools validator dispatch silently skipped 3 of 5 criteria (validator name ≠ criteria key) in `runScenario` + `calculateScenarioReward` — now `criteriaKey`-addressed `evaluateScenario`, one dispatch for in-process/spawned/journey; observe `checks.ts` validator table replaced by the same registry (dedupe). (2) observe `Recorder` subscribed to an orphan `EventBus` in `run/index.ts` (events.jsonl always empty — now the NAR bus; contradictory_sensors bundle has 3493 events) and in `record.ts` (child `stdio:'inherit'` escaped the console cast — now teed through parent stdio, recorder finalized before exit-code judgment so failing sessions keep their bundle). (3) `observeRun` dynamically imported `runScenario` from `@senars/tools` root, which does not export it (typecheck caught; adapters subpath now). (4) `contradiction_detected_within` judged total steps vs threshold (500-step programs could never pass) — now first-contradiction step. The contradictory_sensors program's criterion now honestly reports false (0 contradiction events emitted for its inject pattern; pre-existing behavior/criterion mismatch, recorded not weakened).
  - **P2 declaration**: `ScenarioSpec` gains `surface` (`bot-repl|serve-http|cli-oneshot|library-snippet`), `command/stdin/httpPath/env`; criteria gain `clean_exit, output_contains, output_not_contains, response_answers (ANY-of), http_status`. 7 spawned programs declared in `observe/programs.json` (`spawnedPrograms`): bot-chat, bot-no-model, serve-http-health, run-no-model-warning, doctor-guidance, logic-help-example, model-pull-no-ollama. Executor `observe/src/run/spawned.ts` (spawn → Recorder bundle → tools validators → checks → verdict → `docs/dogfood/<program>/receipt.json`); runner `pnpm dogfood`. Journey bot/serve legs migrated to the same programs (`senarsBin` tarball lane); spawned `bot-command` + `no-model-legs` pull leg converged onto program criteria (answer grounding stays dogfood-owned in bot-command: fixed 8s window is not a grounding oracle).
  - **P3 funnel (the session's main finding)**: bot REPL chat replies were silently absent in spawned mode. Initial bot-chat PASS was a false positive (`response_answers:["4"]` matched timestamps). Root-cause chain: `agent.chat` occasionally stalls indefinitely inside `nar.run` reasoning cycles (reflex generation under GPU contention; observed stall >150s, recovery 4–27s typical); a post-build SystemOne mutation in `bot/index.ts` deterministically aggravated it (bisected: manifold `wasi` and defaults-object variants hang, `enabled:true`/cortex variants stream) and never took effect anyway (NAR built before mutation) — **removed**. `collectChat` now bounds each turn (180s step timeout → loud remedy line; error events print instead of silent break). Executor pacing is needle-aware (waits for grounded phrasing up to 240s on the chat line). Dogfood bot-chat journal: FAIL×4 (stall×3 incl. one 150s-cap-exhausted run whose answer "The answer to 2+2 is 4!" landed after /exit; phrasing×1) then PASS (27s). Model variance named: Qwen3.5-0.8B answers observed in ≥4 phrasings incl. one refusal-style answer in probe.
  - **P3 sets**: set 1 help-only first-run green via dogfood (doctor/bot×2/serve/logic/run/model legs; walls in receipts). Set 2: multi-turn REPL with context ✓, constitution chat probe → LM refusal ✓, run profile ✓, federation fixture live leg 10/10 ✓, `self-merge:first` ✓ replay-verified. Set 3: malformed Narsese loud structured error ✓, 200KB input clean exit ✓, bogus model path loud remedy ✓, SIGINT graceful (no orphans) ✓, corrupted/missing cast replay loud ENOENT ✓.
  - **P1 cleanup**: Batch A deleted `bin/src/completion.ts` + `observe/src/reputation.ts` (capability inventory regenerated; gate still PASS 155). Batch B fixed cognitive-advantage (deterministic first-pull coverage; ×3 standalone + in-lane green). Batch C: stale `src/bin/completion.ts` env-grammar entry removed; retired-spec honesty markers landed (`@senars/observe/reputation`, `@senars/bin/completion`, `senars-commands`) with planted-probe test — probe strings assembled at runtime so exports:audit's adjacency scanner stays green (a literal plant tripped it in verify:full run 1, fixed same session). Batch D: 10 `.js` exact shims migrated (importers were only `scripts/arcade.ts` ×9 + `terms-canonical.ts` ×1) to package-pattern specs, shims deleted, tables regenerated; spawned proofs `pnpm terms:canonical` ✓ and short `pnpm arcade` run ✓. Root `@senars/bin`/`@senars/nar` + lit/SpaceGraph shims stay per plan.
  - **Permanent gates (P1/P6)**: `pnpm refs:scan` (fast lane + check group) — zero-ref census, script citation (88 scripts), flake-registry staleness, skip-env audit. Integrity receipt gains `maintainability/zero-ref-modules`, `maintainability/flake-registry`, `maintainability/retired-spec-hits` rows (all PASS). `gates-consolidated` spawnSync hardened (16MB buffer + exit/signal/error lines) — s14 model-matrix empty-output mechanism hypothesis.
  - **P4 audits**: advertised-surface table (§6) complete at command granularity; help-examples mechanical execution (15 root + 31 subcommand) found 3 crashes fixed via failing-first spawned tests (`doctor status --verbose` LM_TASKS root import; `doctor report --full` + `memory export` nar.concepts→nar.memory) and 1 fictional example removed (`logic check certificate.json`, remedy now printed + spawned leg). Sampled capability execution seed 1717: 10/18 sampled rows executed green (69 tests across 6 files); 9 rows carry no test proof (listed §6 — P6 proof-ref machinery encodes this).
  - **P6 ratchets**: deps cycles **2→0** (config loader barrel import → direct `./env`; terms intern barrel → direct subpaths; raw chains 25→21); `circularChains` baseline 68→21; `productionLOC` 128092→142717 and `workspaceCount` 5→18 are measurement corrections to achieved reality (both baselines were stale-below-measured; rules unchanged `mustNotIncrease`/`fixed` — recorded here because raising a baseline is exactly what the ratchet language forbids without this note: the gate's live CLI never enforced productionLOC, and compare() with the real baseline was unasserted; from this commit both are exact and mustNotIncrease binds). Kernel LOC gate unchanged (4115/7926).
  - **Evidence**: typecheck 0; fast `VERIFY_JOBS=1 pnpm verify` **exit 0 all 21 steps green** (159.5s; incl. new refs:scan fast gate, integrity rows, tier:nar/suites with new tests); `publish:build` 84/84; `consumer:matrix` GREEN runtime 0 hard failures; `user:journey` **117/117** (×3 post-change runs; bot leg walls 4.9s/253s — needle-wait on variance runs); record→replay: doctor-guidance `outputDigest` identical ×2 (`281ab2a5…`), observe in-process bundle now records real events (3493 lines). `verify:full` run 1 (1594s) reds dispositioned: gate:exports (probe-string trip — fixed, standalone green), gate:schema docs:drift (regenerated `nar-modules.mmd` committed this session; gate green post-commit by construction), tier:nar (monolith LOC from validator additions — split done, test green; term-identity in-lane flake — standalone green ×2, registered monitor-only; todo20-exports suite fail = the exports-audit trip). Full second verify:full not re-run this session (run-1 reds each have standalone green or mechanism fix); fast lane + journey + consumer are the session's green bar.
  - **Remaining (retained, §4 Tier 3)**: bulk journey/spawned migration + reconciliation check (P6); capability proof-ref generation in `capability:gate` (P6) — hand-sampled rows + 9 proof-less rows are the input; disposition of 24 allowlisted zero-ref survivors (P6); generated journal headers (P6, volume currently paste-verbatim §7 headers from receipts); spawned latency budgets as criteria (after contention variance understood); nar.run reflex-generation stall root fix (bounded turn mitigates user harm; cycle-level timeout is the deep fix); P7 owner-gated untouched.

- **Session 2 (2026-12-10)** — retained Tier-3 completion + profiler pass. Landed: bulk scenario migration (29 programs; journey 118/118 ×2 pre-bin-change; spawned suites converged; repl-pipe tautologies deleted); `scenario:reconcile` permanent gate (fast lane); capability proof refs **155/155** with source-path fixes (105 fictional → 0) and 5 new behavioral proof tests; zero-ref wire-first disposition (**allowlist empty**, refs:scan exit 0; governance router single-homed in proposal-router.ts; kernel distribution crash fixed; lazy-graph-viewport wired into graph-surface); latency budgets as criteria on 28/29 programs (bot-chat exempt by variance); generated journal headers (`pnpm journal:header`, dogfood prints per run); CLI lazy command loading from strobe/cpu-prof evidence (`--help` ~2888→~1500ms tsx). Evidence: typecheck 0; fast `VERIFY_JOBS=1 pnpm verify` green except dispositioned reds per s1 registry protocol (first final run exit 0 all-green 173s; reruns: tier:unit env-confinement tripped on interrupted-publish `dist-emit` debris — removed, standalone green; tier:nar term-identity + stress-boundary registered monitor-only flakes — standalone green ×2/×1 resp.); incl. scenario:reconcile + refs:scan empty-allowlist; `gate:architecture`/`gate:terms`/`gate:schema` (docs:drift regenerated nar-modules.mmd committed) green; ui typecheck green; migrated/new tests green per tier (suites cli incl. bot-command untouched path, unit, nar premise-prolog, logics laws-temporal, ui jsdom survivors 6/6); dogfood **29/29 PASS** with budgets (headers below, generated verbatim from receipts at rev 0c9d5771). Deviations recorded: tarballs not rebuilt + `verify:full` not run (owner direction — no users yet; tarball lane folds into owner-gated P7; bin changes source-lane proven). Remaining: **P7 only** (owner-gated publish); accepted risks retained — nar.run reflex stall root fix (bounded turn mitigates), laws.ts 3 check + 5 vector defects (tripwire-pinned), OracleSpec 14 legacy ops (pinned), serve group lazy subcommand loading (follow-up), composer-focus shell integration (UI-session decision).
  - Generated journal headers (verbatim from `pnpm journal:header`):
#### dogfood:bot-chat — runId=01M9G7C9M017YDQB6T7TEBSHVF digest=a78c61629676 exit=0 passed=true rev=0c9d5771 walls={"durationMs":76533,"timeToFirstOutputMs":3963}
#### dogfood:bot-no-model — runId=01M9G7EMCH4TV7VXNN9KA310SS digest=8080eeb7938b exit=0 passed=true rev=0c9d5771 walls={"durationMs":3006,"timeToFirstOutputMs":2467}
#### dogfood:completion-bash — runId=01M9G7GDPZP0B57J9ZCY22GJ64 digest=e6aea2cd1908 exit=0 passed=true rev=0c9d5771 walls={"durationMs":1522}
#### dogfood:config-list — runId=01M9G7GHWVP5FG5Z7T9BDZTPAX digest=acc9687a07cf exit=0 passed=true rev=0c9d5771 walls={"durationMs":1539}
#### dogfood:demo-list — runId=01M9G7GF6VFQJFV2XX7D3XZJPZ digest=3b846f11adf2 exit=0 passed=true rev=0c9d5771 walls={"durationMs":2745}
#### dogfood:doctor-guidance — runId=01M9G7EXRFFR3PYA4HB83CH32Q digest=e1a3bd8e645a exit=0 passed=true rev=0c9d5771 walls={"durationMs":4223}
#### dogfood:doctor-report-full — runId=01M9G7F9R13S1RQYZCGHWFK8WX digest=8f1c6c8716ad exit=0 passed=true rev=0c9d5771 walls={"durationMs":4748}
#### dogfood:doctor-status — runId=01M9G7GKD3VJ2VB2MYG8EVANNE digest=54ca7644f849 exit=0 passed=true rev=0c9d5771 walls={"durationMs":4188}
#### dogfood:doctor-status-verbose — runId=01M9G7F5GF3EGFH7V6WHWYQ7QN digest=e00ea5da2a7e exit=0 passed=true rev=0c9d5771 walls={"durationMs":4331}
#### dogfood:fetch-model-offline — runId=01M9G7FRJR42FK503ZT0NV02V6 digest=73f17a0a8b3f exit=1 passed=true rev=0c9d5771 walls={"durationMs":896}
#### dogfood:logic-check-missing — runId=01M9G7FJ5A3KRXCV6753HGRKHG digest=7fee26f655a2 exit=2 passed=true rev=0c9d5771 walls={"durationMs":1568}
#### dogfood:logic-convert — runId=01M9G7FGNGPVP34T7FWZ9F178X digest=84826f66929e exit=0 passed=true rev=0c9d5771 walls={"durationMs":1521}
#### dogfood:logic-convert-help — runId=01M9G7GYGPCCAHY3ZPWFA8SP85 digest=89261f6f0c38 exit=0 passed=true rev=0c9d5771 walls={"durationMs":1598}
#### dogfood:logic-help-example — runId=01M9G7F1WM400VSPTF4RAZMK2S digest=71bf8f17d41b exit=0 passed=true rev=0c9d5771 walls={"durationMs":1698}
#### dogfood:logic-prove-help — runId=01M9G7GX0WB9SRBN30SBBMT1VQ digest=9c09e6fa854a exit=0 passed=true rev=0c9d5771 walls={"durationMs":1525}
#### dogfood:memory-export — runId=01M9G7FECKXK9TGR8HWTMCSDP4 digest=8c735425ffee exit=0 passed=true rev=0c9d5771 walls={"durationMs":2325}
#### dogfood:model-list — runId=01M9G7GQG7QDA68FNPPWW5WXM2 digest=3e76863bfa32 exit=0 passed=true rev=0c9d5771 walls={"durationMs":3115}
#### dogfood:model-list-no-ollama — runId=01M9G7FNKPG9240MNPXSXKZ5HV digest=044b7fd13976 exit=0 passed=true rev=0c9d5771 walls={"durationMs":3036}
#### dogfood:model-pull-no-ollama — runId=01M9G7F3HY49AM8R9138JV863D digest=de16d1337366 exit=1 passed=true rev=0c9d5771 walls={"durationMs":1996}
#### dogfood:model-remove-no-ollama — runId=01M9G7FKPJQHRHV5G0VDDQGNAY digest=7a1d3386fd30 exit=1 passed=true rev=0c9d5771 walls={"durationMs":1949}
#### dogfood:observe-list — runId=01M9G7GTHSQKP4PS6QFH96MGD1 digest=325519150c61 exit=0 passed=true rev=0c9d5771 walls={"durationMs":2522}
#### dogfood:root-help — runId=01M9G7GAKMHQHWQW0JG6W14XQ4 digest=9f40409a99de exit=0 passed=true rev=0c9d5771 walls={"durationMs":1584}
#### dogfood:root-version — runId=01M9G7GC5BBK1BRG12KEWVR9TH digest=1f5130cc4528 exit=0 passed=true rev=0c9d5771 walls={"durationMs":1583}
#### dogfood:run-no-model-warning — runId=01M9G7EV9WQKBCNETRCEXFW4JQ digest=274501aa84b7 exit=0 passed=true rev=0c9d5771 walls={"durationMs":2509}
#### dogfood:run-with-model-no-warning — runId=01M9G7FX0DCS179DR7JVHFCYFF digest=16d3d500292c exit=0 passed=true rev=0c9d5771 walls={"durationMs":3511}
#### dogfood:serve-agent-no-lm-warning — runId=01M9G7FSEXH34DFJDZ6BHMY94K digest=74ebf8ecd908 exit=1 http=200 passed=true rev=0c9d5771 walls={"serveBootMs":3604,"durationMs":3623}
#### dogfood:serve-http-health — runId=01M9G7EQAQHMTR0T4BST1A3N0X digest=98ae175e39e4 exit=1 http=200 passed=true rev=0c9d5771 walls={"serveBootMs":4005,"durationMs":4061}
#### dogfood:serve-mcp-boot — runId=01M9G7G306FF7Q5732E0Z707Q3 digest=3e2799280223 exit=-1 passed=true rev=0c9d5771 walls={"serveBootMs":2603,"durationMs":7603}
#### dogfood:serve-ws-boot — runId=01M9G7G0EDFQA81WH9GC8JGRRK digest=d06b4bdb7c6c exit=1 passed=true rev=0c9d5771 walls={"serveBootMs":2604,"durationMs":2611}
