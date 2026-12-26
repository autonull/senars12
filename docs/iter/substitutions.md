# Iter → SeNARS substitution register

Deliberate divergences from the upstream Iter design (`TODO.iter.md`, `patham9/iter@e1bdd30`), with the tests that verify each scenario.

| # | Upstream behavior | SeNARS behavior | Reason | Verified scenarios |
| --- | --- | --- | --- | --- |
| S1 | Direct OpenAI-compatible `BASE_URL`/`AI_API_KEY`/`MODEL` | `@senars/config` `lm.*` + `SENARS_LM_*` env + `lm.switch` / `config.set` | One provider stack, no duplicate credentials | `ui/tests/server/provider-resilience.test.ts`; `tests/unit/lm/watchdog.test.ts` |
| S2 | Raw JS tool execution on host | `runBoundedCode` vm-in-worker + `createWorkspaceBridge` declared capabilities; `shell` approval-gated | Trust boundary and explicit capability grants | `tests/unit/capability/executor.test.ts`; `tests/unit/agent/component-workspace.test.ts`; `tests/unit/capability/bootstrap.test.ts` |
| S3 | TypeScript compiler API transpilation | `esbuild` TS→CJS (ADR 0015) | `typescript@7.1.2` has no runtime JS compiler API | `tests/unit/agent/component-workspace.test.ts` |
| S4 | Standalone chat UI with no reasoning graph | Three workspaces (`Work · Knowledge · Operate`) + shared focus URL state | Coherent single UI for SeNARS reasoning and agent orchestration | `ui/tests/scenarios/golden-path/adaptive-workspaces.spec.ts`; `ui/tests/components/workspaces.test.ts` |
| S5 | Tools registered by writing workspace files | `ComponentWorkspace` scan/validate/compile/snapshot + `register_tool` and `agent.bootstrap` bridges | Reuse existing `ToolRegistry` and approval flow | `ui/tests/server/adaptive-bootstrap.test.ts`; `tests/unit/capability/bootstrap.test.ts` |
| S6 | In-memory loop state | Atomic `loop_state.json`, `experience.json`, `activity.json`, `runs/<id>.json`, `checkpoints/` | Restart restoration and safe replay without side-effect replay | `ui/tests/server/adaptive-loop.test.ts`; `ui/tests/server/adaptive-replay.test.ts` |
| S7 | Single provider, no fallback | `withWatchdog` + `runWithBackup` + `lm.backupProvider`/`backupModel` + `Backup used` status | Independent first-token/stall/total deadlines and one refusal fallback | `ui/tests/server/provider-resilience.test.ts`; `tests/unit/lm/watchdog.test.ts` |
| S8 | No cognition/MeTTa/NAL coupling | Optional `knowledge.metta.query` browse/eval over NAR beliefs; Stage C cognition stays off by default | Reuse existing MeTTa substrate without forcing it on adaptive mode | `ui/tests/server/knowledge-artifacts.test.ts`; `ui/tests/scenarios/golden-path/knowledge-curation-export.spec.ts` |
| S9 | No checkpoint UI or export | `agent.checkpoints`/`agent.replay`/`agent.checkpoint.restore` + Replay tab; `artifacts.*`/`share.create` + Notebook tab | F9/F10 observability and shareable briefs | `ui/tests/server/adaptive-replay.test.ts`; `ui/tests/components/adaptive-runs-surface.test.ts`; `ui/tests/scenarios/golden-path/knowledge-curation-export.spec.ts` |
