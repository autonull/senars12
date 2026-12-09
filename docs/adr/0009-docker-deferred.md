# ADR 0009: Docker Target Deferred Until Publish Configures
## Status
Accepted
## Context
TODO16 P10 requires a Docker target — defined first (bin image vs edge
image), then Dockerfile + smoke, or ADR-deferred with a named trigger.
No consumption surface for a container image exists yet: the publish
build (ADR 0010) is undecided-in-execution, `npx senars` registry proof
is pending npm auth, and the edge worker's runtime shape is still
moving under TODO16 P8. Defining the image now would freeze the wrong
target.
## Decision
Defer the Docker target. Revisit when both hold: (a) the publish set
builds and the scratch-consumer matrix is green (P2 exit), and
(b) `npx senars` from the registry boots the bin lifecycle (P10 first
bullet). The deferred target, when defined, is the **bin image**
(Node 22, `senars` entrypoint, `serve mcp` default command); the edge
image is a separate later decision.
## Consequences
### Positive
- No speculative image surface to maintain/build in CI
- Trigger is observable (two named exit criteria), not a date
### Negative
- P10 DoD item 6's Docker smoke stays open until the trigger fires
## References
- TODO16 P10, §5 DoD-2; ADR 0010 (publish mechanism)
