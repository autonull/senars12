## Adaptive Agent

SeNARS can run an Iter-class adaptive agent as a native, capability-gated backend beside the NAR engine. The web UI uses one shell with **Work · Knowledge · Operate** and a URL-addressable shared focus; no second runtime, database or provider SDK is required.

### Offline demo and flows

Without credentials, open the UI and choose **Try offline demo** (labeled `Offline demo · scripted`, with **Exit**). It attaches Why? provenance to a scripted answer and links the shared focus into Knowledge. `pnpm demo` serves the agent UI; `pnpm ui:verify` runs the golden flows and gallery.

- **Work:** composer with pending/steer, Why? on answers, runs board, approvals inbox, activity and backend selector (`agent.select`).
- **Knowledge:** review queue (contradictions and claims), claim inspector with audited `ask`/`revise`/`retract`/`promote` and undo, memory editor, context inspector, MeTTa space browse/eval, notebook brief export (Markdown/Mermaid/Narsese) and shareable focus links.
- **Operate:** components (source/diff/capabilities/sandbox test/enable/rollback, `agent.bootstrap` for `send`/`nop`/`shell`), provider resilience (watchdogs, backup, tool choice), checkpoints/replay/state diff, and connections.

### Capability model and configuration

`adaptive.enabled` is off by default; `adaptive.preset` (`conservative | default | autonomous`) and `adaptive.*` fields share one schema in `@senars/config`, `.env.example`, `config.schema` and the settings catalog. Layered precedence is defaults → `senars.config.json` → env → CLI → UI `config.set`. Tools/channels/transformations run in a bounded `node:vm` worker with explicit capabilities (`callTool`, `now`, `readFile`, `writeFile`, `send`, `exec`); `exec` requires an approval verdict. This is capability-scoped isolation, not an OS security boundary.

### Architecture decisions

ADRs 0014–0019 cover the backend port, transpiler, loop/runs, provider resilience, curation/selector, and P6 knowledge/replay/bootstrap. See `docs/iter/substitutions.md` for the upstream divergence register and scenario coverage.
