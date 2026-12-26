# ADR 0018: Audited Knowledge Curation and Agent Selector (P6)

## Status
Accepted (P6)

## Context
P3 delivered read-only claim/contradiction projection (`knowledge.contradictions`, `knowledge.claim`) and P0 delivered `agent.select` on the wire, but no UI sent `agent.select` and no frame allowed a user to revise, retract, promote or ask about a claim with audit/undo (F5). Existing NAR `believe`/`revise`/`retract`/`question` primitives already support these operations.

## Decision
1. **Curation.** `createKnowledgeCuration` (`ui/src/server/knowledge-curation.ts`) wraps `NarLike` with `act`/`audit`/`undo`: `ask`, `revise`, `retract`, `promote` each append an `KnowledgeAuditEntry` (term, action, ok, detail, undoable, undone); undoable entries snapshot the prior truth and `undo` restores it via `revise`/`believe` or `retract`. `createNarKnowledgeOps` composes this curation once per backend.
2. **Protocol & UI.** `knowledge.act`, `knowledge.audit`, `knowledge.undo` + response frames join `PROTOCOL_SPECS`, `SERVER_HANDLERS`, capability guards and client atoms; the Review tab in `s-knowledge-panel` renders action buttons and an audit list with Undo.
3. **Selector.** `agent.backends` publishes backend descriptors (`id`, `name`, `engine`) from `BackendRegistry`; `s-work-status` renders a backend `<select>` whenever more than one backend is registered and dispatches `agent.select`.

## Consequences
### Positive
- Curation reuses NAR's existing belief controls; every mutation is audited and reversible when a prior truth exists.
- Users can switch between NAR and Adaptive backends without a separate app or shell.

### Negative
- Audit entries and undo snapshots are in-memory; they do not survive process restart.
- `knowledge.act` on a backend without `knowledge` capability returns typed `not_available`.
