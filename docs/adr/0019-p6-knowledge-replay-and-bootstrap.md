# ADR 0019: P6 Knowledge Flows, Durable Replay and Self-Bootstrap

## Status
Accepted (P6)

## Context
P6 committed `createKnowledgeCuration` and `agent.select` (ADR 0018), but the NAR backend did not expose `act`/`audit`/`undo`, and F9 replay/checkpoint, F10 notebook/export/share, MeTTa browse, and scripted self-bootstrap lacked wire frames and surfaces. `knowledge.contradictions` alone also left the Review queue empty on ordinary NAR scenarios.

## Decision
1. **Knowledge & artifacts.** `createNarKnowledgeOps` now composes `createKnowledgeCuration` (`act`/`audit`/`undo`), `createMettaBrowse` (deterministic NAR-belief space browse + bounded MeTTa expression evaluation via `evaluateMeTTaExpression`), and `claims()` for a claim list. `createNotebookArtifacts` builds an audited notebook brief and exports Markdown/Mermaid/Narsese/text; `createShareLinks` stores a bounded snapshot and returns a URL hash that restores shared focus. Frames: `knowledge.claims`, `knowledge.metta.query`, `artifacts.list|read|export`, `share.create` and their responses; all guarded by the `knowledge` capability. The Knowledge panel gains MeTTa and Notebook tabs.
2. **Checkpoint & replay (F9).** `AdaptiveRuntime` persists atomic snapshots under `checkpoints/` (ring of 32) on initial load and state persistence. `agent.checkpoints`, `agent.replay` and `agent.checkpoint.restore` return checkpoint summaries, a state diff (mode/steps/experience/memory files) and a bounded activity timeline, guarded by the new `replay` capability. Replay is a deterministic read of recorded snapshots and activity — it never re-executes side-effecting tool calls; restore recovers loop state and experience only, never uncertain side effects. The runs panel gains a Replay tab.
3. **Self-bootstrap.** `bootstrapWorkspace` regenerates `tools/send.ts`, `tools/nop.ts` and `tools/shell.ts` with declared capabilities (`send`, none, `exec`) and executes them through the bounded worker bridge. `agent.bootstrap` is gated by `components`; `shell` remains approval-gated by `createWorkspaceBridge`.

## Consequences
### Positive
- F5, F9 and F10 are exercised by real protocol frames, unit/WS tests and golden browser flows without LM credentials.
- Replay is safe on interrupted runs: no side effects are ever replayed or silently retried.
- Self-bootstrap proves the compile/register/execute path end to end with explicit capability declarations.

### Negative
- Checkpoint restore does not roll back external side effects or memory file edits; it restores loop state and experience only.
- Share snapshots are in-memory; the URL hash itself is the durable, portable part of a share link.
- MeTTa browse evaluates bounded expressions over NAR beliefs; it is not a full multi-space MeTTa runtime (Stage C optional MeTTa tool remains separate).
