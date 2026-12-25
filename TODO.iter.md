# **Final architecture decision**

The simplest implementation is to let the platform do more of the work.

Use **Pi Durable for the durable agent lifecycle, tools, extension registry, hooks, and sleeping tasks**. Use **Pi CodeMode for isolated execution of agent-written TypeScript**. Use **Pi AI for provider support**. That removes the need to build a custom loop engine, component process protocol, scheduler, and provider client.

The compatibility target below is `patham9/iter` at the previously selected `e1bdd30` revision—not the separate Omega extension set. Iter's core behavior is driven by a small persistent state, dynamic tools/channels/transformations, bounded experience, and provider retry/pacing rules.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://raw.githubusercontent.com\&sz=32)

GitHub+5



SeNARS is deliberately optional: start with its MeTTa capability as an ordinary tool, not a second agent runtime. Its source is AGPL-3.0, so adopting its implementation requires an explicit licensing decision.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://github.com\&sz=32)

autonull/senars12 · GitHub+2



The specification follows. It is self-contained and distinguishes required parity, platform integration, and optional enhancements.

# iter-roam — final development specification

**Version:** 1.0\
**Status:** Implementation contract\
**Primary language:** TypeScript\
**Runtime:** Node.js 26.15.1 or newer\
**Host:** Pi Roam + Pi Durable\
**Compatibility target:** `patham9/iter`, pinned revision `e1bdd30`\
**Optional enhancement:** SeNARS MeTTa

---

# 1. Objective and scope

Build a Pi Roam plugin that reproduces the observable behavior of the pinned Iter implementation while using the host platform for persistence, scheduling, model access, UI, and execution infrastructure.

The result must:

1. Run continuously as an autonomous agent.
2. Accept user requests and external observations.
3. Select and pursue autonomous tasks.
4. Send messages through explicit communication tools.
5. Dynamically create, modify, enable, and disable tools, channels, and transformations.
6. Maintain editable long-term memory.
7. Manage conversation experience and context limits.
8. Support streaming model responses and tool calls.
9. Recover from interruption and restart.
10. Provide model fallback and timeout handling.
11. Expose the essential Iter controls through the native Roam UI.
12. Regenerate its own soft components from its bootstrap instructions.

The implementation must also improve operational safety and reliability without changing Iter's default observable behavior.

## 1.1 What counts as parity

The parity target is the core Iter implementation at `e1bdd30`.

It includes the behavior in:

- `iter.py`
- `utils.py`
- `prompt.txt`
- `reprogramming.txt`
- `tools/`
- `channels/`
- `transformations/`
- `tui.py` as a functional UI reference

The separate Omega extension set is not part of the mandatory baseline. Omega-derived cognitive features are optional additions.

The pinned source is authoritative when README descriptions, examples, or model menus disagree with implementation defaults.

## 1.2 Non-goals

Do not implement:

- A second durable storage engine.
- A custom general-purpose agent scheduler.
- A custom model SDK.
- A custom component process protocol.
- A replacement for the platform's tool registry.
- A second application framework or TUI.
- A general Python-to-TypeScript translator.
- A complete SeNARS agent runtime.
- NAL-based task scheduling in the initial release.
- A distributed multi-agent system.

These do not contribute to the required baseline parity.

---

# 2. Architecture

Use existing platform facilities instead of recreating them.

```
                    PI ROAM
       lifecycle · UI · things · permissions
                       │
                       ▼
                  PI DURABLE
     conversations · hooks · tasks · registry
                       │
             ┌─────────┴──────────┐
             ▼                    ▼
         ITER CORE          COMPONENTS
      state · prompt       tools · channels
      experience · pace    transformations
      provider policy      memory documents
             │                    │
             └─────────┬──────────┘
                       ▼
                   PI AI
           streaming · providers
             primary · backup

             OPTIONAL ADDITION
                       │
                       ▼
                  SE-NARS METTA
              symbolic computation
```

There are four logical responsibilities, not four independent frameworks:

| Responsibility                          | Owner                    |
| --------------------------------------- | ------------------------ |
| Agent lifecycle, persistence and waits  | Pi Durable               |
| Iter-specific state, prompts and policy | iter-roam                |
| Dynamic component execution             | Pi Durable + Pi CodeMode |
| Model/provider access                   | Pi AI                    |

Pi Roam owns the application lifecycle, permissions, collaborative things, and user interface.

Pi Durable owns the durable conversation and task machinery. Its named extension registry supports live replacement, and its task system supports persisted waits and recovery. Use those facilities for Iter's loop and dynamic tools instead of writing a custom engine. [https://docs.earendil.com/pi/latest/durable](https://docs.earendil.com/pi/latest/durable)

**Implementation rule:** there is no independent `while` loop, custom scheduler, custom process IPC protocol, or custom durable database in iter-roam.

---

# 3. Dependencies

Use dependencies that remove substantial implementation work.

## 3.1 Runtime dependencies

| Package                       | Purpose                                                 |
| ----------------------------- | ------------------------------------------------------- |
| `@earendil-works/pi-roam`     | Plugin host and application lifecycle                   |
| `@earendil-works/pi-durable`  | Durable conversations, hooks, tasks, extension registry |
| `@earendil-works/pi-ai`       | Provider adapters and streaming                         |
| `@earendil-works/pi-schema`   | Platform-compatible schemas                             |
| `@earendil-works/pi-codemode` | Isolated execution of dynamic component code            |
| `esbuild`                     | TypeScript component transpilation                      |

Use the versions compatible with the pinned Roam installation. The currently verified package baseline is:

```
@earendil-works/pi-roam       1.11.0
@earendil-works/pi-durable    1.11.0
@earendil-works/pi-ai         1.8.0
@earendil-works/pi-schema     1.11.0
@earendil-works/pi-codemode   1.10.0
esbuild                       0.28.2
```

Pin exact versions in the lockfile. Pi Durable APIs are evolving; upgrades require integration contract tests.

## 3.2 Development dependencies

| Package          | Purpose                                                 |
| ---------------- | ------------------------------------------------------- |
| `typescript`     | Type checking                                           |
| `@biomejs/biome` | Formatting and lint                                     |
| `@lezer/python`  | Parse vendored upstream source without executing Python |
| `fast-check`     | Property tests                                          |
| `node:test`      | Unit and integration tests                              |

Use the native Node.js test runner. Do not add another test framework unless a demonstrated platform limitation requires it.

## 3.3 Explicitly excluded dependencies

Do not add:

- Python or Python packages.
- `tsx`.
- `execa`.
- `hono`.
- `chokidar`.
- The OpenAI JavaScript SDK as a second provider layer.
- `freezegun`.
- A second database.
- A custom JSON-lines runner.
- A custom timer service.

Node built-ins and the platform already cover these responsibilities.

## 3.4 Language requirement

All project-authored implementation, build tooling, tests, generators, and CI scripts are TypeScript.

The vendored upstream Python files are static inputs only. They are parsed as source text and never executed by iter-roam.

`@lezer/python` provides a grammar parser, not a Python runtime.

---

# 4. Repository layout

Keep the project small and responsibility-based.

```
iter-roam/
├── plugin.json
├── package.json
├── tsconfig.json
├── biome.json
│
├── src/
│   ├── plugin.ts
│   ├── iter.ts
│   ├── components.ts
│   ├── provider.ts
│   ├── seed.ts
│   └── generated/
│       └── manifest.ts
│
├── spec/
│   └── manifest.spec.ts
│
├── tools/
│   ├── extract.ts
│   └── generate.ts
│
├── vendor/
│   └── iter/
│
├── parity/
│   ├── oracle/
│   └── substitutions.json
│
└── tests/
    ├── kernel.test.ts
    ├── components.test.ts
    ├── provider.test.ts
    ├── recovery.test.ts
    ├── parity.test.ts
    └── quine.test.ts
```

There is deliberately no `runner.ts`, custom protocol implementation, scheduler, or separate memory service. Pi CodeMode and Pi Durable provide those mechanisms.

---

# 5. Platform setup

Create the plugin using the platform tooling:

```
pi-roam plugin new iter-roam --name iter.roam
```

Use the pinned platform package and Node engine requirement.

The plugin must:

- Register its Iter documents and components.
- Register the Iter hooks.
- Install the generated configuration.
- Install the default component extension.
- Register the slow-wait channel task.
- Register the native UI panel.
- Expose the settings derived from the manifest.

Required checks:

```
npm run check
npm test
pi-roam plugin check
```

Also verify the plugin using the platform's own apply and fresh-install workflows.

The published package must install on a clean Pi without requiring a manually prepared development checkout.

---

# 6. The Iter kernel

The kernel is a small TypeScript adapter over the Pi Durable generation lifecycle.

It contains only Iter-specific behavior:

- The four persistent loop fields.
- Event admission.
- Autonomous-task selection.
- Fast/slow pacing.
- Prompt assembly.
- Experience management.
- Retry policy.
- Tool-call policy.

The platform remains responsible for actually running generations and persisting work.

## 6.1 Durable state

Persist one document named `iter.loop`.

```
export type LoopState = {
  post_task_mode: boolean;
  autonomous_steps: number;
  new_burst: boolean;

  pending_event_append: {
    messages: ChatMessage[];
    user_task: boolean;
  };
};
```

Initial state:

```
const INITIAL_STATE: LoopState = {
  post_task_mode: false,
  autonomous_steps: 0,
  new_burst: true,

  pending_event_append: {
    messages: [],
    user_task: false,
  },
};
```

These are the compatibility state variables. Do not add a second state machine.

Pi Durable documents and commits persist this state. State changes that affect a transcript update should be committed together when the platform transaction permits it.

## 6.2 Input semantics

A channel's `receive()` returns one of:

```
type ChannelInput =
  | null
  | string
  | OpenAICompatibleUserMessage
  | {
      message:
        | string
        | OpenAICompatibleUserMessage;
      user_task?: boolean;
    };
```

Rules:

- `null` means no event.
- A plain message is a user task.
- `user_task` defaults to `true`.
- An event with `user_task: false` is an observation.
- Observations enter experience but do not reset autonomous progress.
- Observations still wake a waiting agent.
- All received messages are attributed to their channel.

On a user task:

```
state.autonomous_steps = 0;
state.new_burst = false;
state.post_task_mode = false;
```

On an observation:

- Append the observation to pending experience.
- Do not reset those three fields.

Channel errors are collected and made available as temporary context. They do not abort other channels or become permanent experience messages.

## 6.3 Autonomous task behavior

The loop must preserve the pinned Iter semantics.

Before rendering a request:

1. Append pending events to experience in their original order.
2. If `new_burst` is true:
   - Set `post_task_mode = true`.
   - Set `new_burst = false`.
   - Insert the task-selection instruction.
3. Otherwise, if `post_task_mode` is true:
   - Insert the autonomous-continuation instruction.
4. Otherwise:
   - Continue the current user task.

The task-selection instruction must tell the model that its previous task is complete and ask it to select a useful next task, preferably memory consolidation.

The autonomous-continuation instruction must tell the model:

- There is no new user input.
- Continue autonomous work.
- Do not repeat the previous response.
- Communicate only through `send`.

These control messages are temporary request messages, not ordinary permanent experience.

The actual wording is generated from the pinned upstream messages.

## 6.4 Fast and slow pacing

After each completed tool-call batch:

```
state.autonomous_steps =
  userTask ? 0 : state.autonomous_steps + 1;
```

If the `nop` tool completes:

```
state.new_burst = true;
state.autonomous_steps = 0;
```

If `MAX_FAST_STEPS` is reached:

```
state.autonomous_steps = 0;
```

Then enter slow waiting.

The slow wait must:

- Keep the conversation and loop state durable.
- Poll enabled receive channels in deterministic name order.
- Wake on any received event.
- Wake immediately on a channel signal where available.
- Continue to accept user input.
- Preserve autonomous mode for observations.
- Reset autonomous mode for actual user tasks.

The default `SLOW_STEP_DELAY` is one second.

Implement this through Pi Durable sleeping tasks and signals. Do not use a permanent JavaScript polling loop, `setInterval`, or an unmanaged background process.

## 6.5 Startup and delays

- `INIT_WAIT` is applied once on initial startup.
- `DEFAULT_DELAY` is applied before a request when nonzero.
- Slow waiting uses `SLOW_STEP_DELAY`.
- Recovery uses `ERROR_RECOVERY_TIME`.

All waits must use durable platform facilities so they survive process termination.

---

# 7. Pi Durable integration

The integration must use the documented hooks and extension mechanisms of the pinned platform version.

Use a GenerationTask for model generation and register the following responsibilities.

| Platform hook           | Iter behavior                                                                           |
| ----------------------- | --------------------------------------------------------------------------------------- |
| `beforeRequest`         | Render system prompt, history, channels, transformations, memory and temporary controls |
| `beforeProviderRequest` | Apply provider settings, model routing, token and tool-choice options                   |
| `afterResponse`         | Apply response policy before tool tasks start, where supported                          |
| `onYield`               | Handle no-tool responses and continue with the required retry instruction               |
| `afterTools`            | Advance autonomous step state; inspect `nop`; decide whether to continue or wait        |
| `afterRun` / `onRunEnd` | Record status, schedule waiting and recovery tasks                                      |

### Mandatory platform contract tests

Before implementing the kernel, verify:

1. Can the response's tool calls be truncated before ToolTasks are created?
2. Can `onYield` continue with an injected user message?
3. Can a tool round be forced to finish before the next generation?
4. Can tool execution be configured as serial?
5. Can a task sleep until a time or signal and resume durably?
6. Can a named extension be atomically replaced?
7. Does an in-flight call keep its original tool implementation after replacement?

If response mutation is too late in `afterResponse`, perform truncation in the provider-response adapter before Pi Durable creates tool tasks.

Do not implement truncation after excess tool calls have already run.

### Tool execution

Set:

```
toolExecution: "serial"
```

Iter processes calls in response order. Parallel execution is not compatible with this baseline.

Classify tools by replay safety:

- Pure/read-only/idempotent tools may use durable safe replay.
- External side effects must use unsafe replay unless the underlying service provides a proper idempotency key.
- A crash after an uncertain external side effect must be represented as uncertain, not silently repeated.

Do not promise exactly-once execution for arbitrary external side effects.

---

# 8. Experience and memory

## 8.1 Experience storage

Use one Pi Durable document named `iter.experience` as the canonical bounded Iter experience.

This is the equivalent of upstream `experience.json`.

The platform transcript remains available as the operational audit history, but the Iter request context is rendered from `iter.experience`. Do not accidentally feed both histories to the model.

This preserves Iter's bounded experience behavior without creating another database.

When importing an existing Iter installation, migrate its `experience.json` and `loop_state.json` into the two documents.

## 8.2 Experience cleanup

Implement the exact cleanup behavior from the pinned upstream source as a pure function.

It must respect:

- `MAX_EXPERIENCE_CHARS`
- `MAX_EXPERIENCE_SIZE`
- `RETAIN_EXPERIENCE_SIZE`
- `KEEP_REASONING_IN_EPISODE`
- `RETURN_VALUE_PRESERVE`
- `RETURN_VALUE_PRESERVE_MESSAGES`
- `IMAGE_PRESERVE_MESSAGES`

Required behavior:

1. Apply the source's reasoning-preservation policy.
2. Truncate older tool outputs according to the preservation window.
3. Replace old image payloads with the upstream-compatible image-truncation marker.
4. When the message count limit is reached, retain the configured recent messages.
5. Enforce the serialized character limit by removing oldest messages.
6. Preserve the newest message.
7. Remove leading orphan tool-result messages.

Do not invent a different summarization strategy. Summarization can be an optional enhancement, but it must not replace the baseline cleanup behavior.

Python counts Unicode code points. TypeScript code must not use `string.length` when reproducing Python `len()` behavior for this calculation. Use an equivalent code-point count such as `Array.from(value).length`.

The serialization used for the character budget must be pinned and tested against the upstream oracle.

## 8.3 Long-term memory

Memory remains an ordinary editable directory in the conversation's durable workspace:

```
memory/
  identity.txt
  goals.txt
  preferences.txt
  projects/
  knowledge/
```

Do not introduce a memory database.

Rules:

- Recursively enumerate files.
- Sort paths deterministically.
- Exclude any path containing an underscore-prefixed segment.
- Trim file contents.
- Decode invalid UTF-8 using replacement semantics.
- Count memory using the upstream character-count convention.
- If all contents fit the limit, include contents.
- If the limit is exceeded, include paths only.
- Tell the model that the memory budget has been exceeded.

The default memory budget is 3,000 characters.

The platform workspace and file tools provide the storage mechanism.

---

# 9. Dynamic components

## 9.1 One component kind

Every dynamic artifact is represented by one Pi Roam thing kind:

`iter.component`

Role is data.

```
type Component = {
  name: string;

  role:
    | "tool"
    | "channel"
    | "transform"
    | "memory";

  enabled: boolean;
  source: string;

  description?: string;
  parameters?: JSONSchema;
  order?: number;
  path?: string;
};
```

No separate platform kinds are created for tools, channels, transformations, or memory.

For memory components, `source` is the document content and `path` is its path under `memory/`.

For executable components, `source` contains TypeScript source implementing the role's contract.

The platform thing tick and a host-computed content hash identify changes. Do not build a parallel revision-management system.

## 9.2 Tool contract

A tool component exports:

```
export const component = {
  name: "example",
  description: "Example capability",

  parameters: {
    type: "object",
    properties: {
      query: { type: "string" },
    },
    required: ["query"],
    additionalProperties: false,
  },

  run: async (input, context) => {
    return { result: input.query };
  },
};
```

A tool must provide a valid JSON Schema.

That same schema drives:

- Provider function declarations.
- Runtime validation.
- Component documentation.
- Optional UI forms.

There must not be separate hand-written schemas for the same tool.

## 9.3 Channel contract

A channel exports one or both:

```
export async function receive(context) {
  return null;
}

export async function send(message, context) {
  return { ok: true };
}
```

A receive-only or send-only channel is allowed.

Receive results use the input semantics in Section 6.2.

Persistent connections should use a durable background task or platform signal, not a permanently running component process.

## 9.4 Transformation contract

A transformation exports:

```
export async function transform(
  messages,
  tools,
  context
) {
  return { messages, tools };
}
```

Transformations run in deterministic order:

1. `order` ascending.
2. Component name ascending for ties.

Each transformation receives the current message list and tool list and returns both.

A transformation failure:

- Is collected.
- Does not corrupt the previous valid request.
- Is reported as temporary context.
- Does not prevent subsequent transformations from running.

## 9.5 Dynamic registration

Use Pi Durable's named extension registry.

Build one extension named:

`iter.components`

It contains the enabled tool components converted into platform tools.

On a component change:

1. Read the changed thing.
2. Validate its role and schema.
3. Compute its source hash.
4. Transpile its TypeScript.
5. Create the replacement tool definitions.
6. Atomically replace the named extension.
7. Invalidate the affected compiled-code cache entry.

An in-flight invocation continues using its already selected implementation. The next invocation uses the newly installed version.

This uses the platform's atomic named-extension replacement rather than a custom materializer or registry.

Channels and transformations are loaded from the same component collection and follow the same activation rules.

## 9.6 Discovery limits

Use the source-derived defaults:

- Maximum tools: 30.
- Maximum tool description: 500 characters.
- Maximum transformations: 30.

Enabled components are enumerated in deterministic name order.

Component load errors are collected individually. A broken component must not prevent other valid components from loading.

---

# 10. Dynamic execution and isolation

Use `@earendil-works/pi-codemode` and its `CodemodeSandbox`.

Do not create a custom child-process runner or JSON-lines protocol.

## 10.1 Execution flow

For an executable component:

1. Read its TypeScript source.
2. Transpile it with esbuild.
3. Pass the compiled JavaScript to CodeMode.
4. Inject only the host tools authorized for that component.
5. Invoke the selected capability.
6. Validate and serialize the result.
7. Enforce output limits.
8. Return the result through the Pi Durable tool task.

Use `esbuild` for transpilation, not type checking.

The project API declarations should be supplied to agent-written TypeScript components for editor/type-check support. Core project code is checked separately with `tsc`.

Component source may not import Node built-ins, packages, or arbitrary modules. Components use explicitly injected host capabilities for I/O.

## 10.2 Host capabilities

Expose only the operations needed by the component:

- Read and write workspace files.
- Execute approved shell commands.
- Send through an enabled channel.
- Access the clock.
- Invoke approved platform tools.

Every injected capability delegates through the platform's tool execution path, preferably `api.executeTool`, so permissions and relevant tool hooks still apply.

Never expose raw host objects, process credentials, unrestricted filesystem access, or direct provider credentials.

## 10.3 Limits

Apply:

| Resource                      | Limit                                       |
| ----------------------------- | ------------------------------------------- |
| Execution timeout             | `DYNAMIC_TIMEOUT`, 180 seconds              |
| Tool output                   | `MAX_TOOL_OUTPUT_CHARS`, 100,000 characters |
| Tool calls per model response | `MAX_TOOL_CALLS`, 10                        |
| Tools exposed                 | `MAX_TOOLS`, 30                             |
| Description length            | `MAX_TOOL_DESCRIPTION_CHARS`, 500           |

Use CodeMode's worker and memory limits. Start with a 128 MiB per-invocation memory ceiling where supported by the pinned sandbox API.

A child or worker process is not automatically an operating-system security sandbox. For genuinely hostile code, use a deployment-level OS sandbox. The normal component trust model is agent-authored code executing with only explicitly injected capabilities.

---

# 11. Built-in tools

The seed installs the core tools needed for ordinary operation.

## 11.1 `send`

`send` is the only user-facing communication mechanism.

It sends content through an enabled channel.

It must:

- Validate the selected destination.
- Invoke the channel's send handler.
- Return an explicit success or failure.
- Record the result in experience.
- Avoid crashing the agent when a channel fails.

Ordinary assistant text is not automatically sent to a channel.

If the model returns text without a tool call, preserve the upstream undelivered-message behavior and retry instruction.

## 11.2 `nop`

`nop` means the current work burst is complete.

It must:

- Set `new_burst = true`.
- Reset `autonomous_steps`.
- Cause the current generation run to enter slow waiting.

On the next wake without a new user task, Iter selects another autonomous task.

## 11.3 `shell`

Provide a `shell` component backed by the platform's approved bash/execution tool.

Do not implement another process execution stack.

The component should preserve useful upstream shell behavior while using the platform execution environment and permissions.

The default deployment policy should restrict execution to the session workspace. Broader host access is an explicit installation-level permission and a registered parity substitution.

## 11.4 Tool result handling

For each model response:

1. Truncate excess calls to the configured maximum before execution.
2. Execute calls serially in response order.
3. Validate the tool name and JSON arguments.
4. Validate the arguments against the registered schema.
5. Invoke the selected component.
6. Convert the return value to text using upstream-compatible serialization.
7. Truncate oversized results.
8. Append the tool-result message.

Unknown tools, invalid arguments, and component errors become tool-result errors, not kernel exceptions.

---

# 12. Prompt construction and communication policy

Use the exact pinned upstream `prompt.txt` as the base prompt.

Use the exact pinned upstream `reprogramming.txt` as the base component-development instructions.

Make only necessary environment substitutions:

- Python implementation references become TypeScript component references.
- Python file-management references become durable workspace references.
- Execution references become CodeMode and platform tool references.
- Runtime and API references become the pinned Pi Roam/Pi Durable contract.

Every change is registered in `parity/substitutions.json`.

## 12.1 Prompt order

The model-facing request is assembled in this order:

1. Upstream system prompt.
2. Enabled channel descriptions.
3. Enabled transformation descriptions.
4. Long-term memory projection.
5. Bounded experience.
6. Temporary task-selection or continuation instruction.
7. Temporary component/channel error messages.
8. Retry instruction, when applicable.

The transformations then run in their deterministic order on the resulting messages and tool list.

Do not silently insert the native platform's entire system prompt into the Iter-owned prompt. Any unavoidable host-injected prompt sections must be catalogued and registered as substitutions.

## 12.2 Communication invariant

The model may only communicate with the user through `send`.

Non-tool assistant output:

- Is not delivered through a channel.
- Is marked as not delivered.
- Is followed by the correct retry instruction.

For `finish_reason === "length"`, use the upstream token-limit retry instruction.

Otherwise, use the upstream no-tool-call retry instruction.

The exact text is extracted from the pinned upstream source.

---

# 13. Provider implementation

Use `@earendil-works/pi-ai` for provider discovery, request execution, streaming, and response normalization.

Do not implement another OpenAI SDK or raw HTTP provider stack.

Add a small Iter-specific provider adapter for behavior that Pi AI does not own.

## 13.1 Required behavior

Support:

- OpenAI-compatible chat requests.
- Streaming.
- Tool calls.
- Fragmented tool-call argument assembly.
- Reasoning fields and reasoning details.
- Usage metadata.
- Finish reasons.
- Refusal detection.
- Primary model routing.
- Independent backup provider routing.
- Required/automatic tool choice.
- Cancellation and timeout.

## 13.2 Streaming timeouts

These timers are independent:

| Setting                   | Default     |
| ------------------------- | ----------- |
| `LLM_TIMEOUT`             | 500 seconds |
| `LLM_FIRST_TOKEN_TIMEOUT` | 30 seconds  |
| `LLM_STALL_TIMEOUT`       | 10 seconds  |

The overall timeout covers the complete request.

The first-token timeout covers the wait for initial content.

The stall timeout covers the gap between streamed chunks.

A long response must not be terminated merely because its total duration exceeds the first-token timeout.

Use abort signals and stream lifecycle handling rather than polling timers.

## 13.3 Primary and backup

The primary is attempted first.

Use the backup once when the primary returns:

- A refusal.
- A content-filter result.
- An empty or unusable result.
- A provider error.

The backup model and provider have independent settings.

The backup receives the same logical request. Do not silently modify the prompt, tools, or tool-choice policy.

If backup also fails, return the original primary error, while retaining diagnostic information about the backup failure.

## 13.4 Refusal detection

Use the upstream refusal detection semantics:

- Missing response message.
- Explicit refusal.
- Content-filter result.
- Empty unusable content/tool-call response.

Do not retry a normal successful response just because its prose is short.

## 13.5 Tool choice

Default:

```
TOOL_CHOICE=required
```

Expose `required` and `auto` in the UI.

With `required`, a response without a usable tool call follows the Iter retry behavior.

With `auto`, use the same communication policy: ordinary assistant text is still not automatically delivered to a channel.

---

# 14. Settings and manifest

There is one manifest.

`spec/manifest.spec.ts` contains only information that cannot be mechanically extracted, such as UI presentation metadata, source anchors, and registered substitutions.

`tools/extract.ts` extracts upstream facts.

`tools/generate.ts` merges both sources and emits `src/generated/manifest.ts`.

## 14.1 Generated outputs

The manifest generates:

- Runtime setting defaults.
- Setting validation.
- UI control descriptors.
- Message constants.
- Prompt/reprogramming text.
- Tool metadata where statically available.
- Source commit and hashes.
- Reducer/source anchors.
- Parity report.
- Substitution index.

There are no duplicated handwritten setting defaults or control strings in production code.

## 14.2 Compatibility defaults

These values are authoritative for the pinned `e1bdd30` baseline. CI must compare the generated manifest to extracted source facts.

| Setting                          | Default                       |
| -------------------------------- | ----------------------------- |
| `MAX_MEMORY_CHARS`               | 3,000                         |
| `KEEP_REASONING_IN_EPISODE`      | `true`                        |
| `PRINT_CALLS`                    | `false`                       |
| `MAX_TOOL_CALLS`                 | 10                            |
| `MAX_TOOL_OUTPUT_CHARS`          | 100,000                       |
| `MAX_EXPERIENCE_CHARS`           | 1,000,000                     |
| `MAX_EXPERIENCE_SIZE`            | 100                           |
| `RETAIN_EXPERIENCE_SIZE`         | 30                            |
| `MAX_FAST_STEPS`                 | 20                            |
| `SLOW_STEP_DELAY`                | 1 second                      |
| `ERROR_RECOVERY_TIME`            | 1 second                      |
| `RETURN_VALUE_PRESERVE`          | `MAX_TOOL_OUTPUT_CHARS + 100` |
| `RETURN_VALUE_PRESERVE_MESSAGES` | 10                            |
| `IMAGE_PRESERVE_MESSAGES`        | 10                            |
| `DEFAULT_DELAY`                  | 0                             |
| `INIT_WAIT`                      | 10 seconds                    |
| `MAX_TOOLS`                      | 30                            |
| `MAX_CONTEXT_TRANSFORMATIONS`    | 30                            |
| `MAX_TOOL_DESCRIPTION_CHARS`     | 500                           |
| `DYNAMIC_TIMEOUT`                | 180 seconds                   |
| `LLM_TIMEOUT`                    | 500 seconds                   |
| `LLM_FIRST_TOKEN_TIMEOUT`        | 30 seconds                    |
| `LLM_STALL_TIMEOUT`              | 10 seconds                    |
| `MAX_TOKENS`                     | 20,000                        |
| `TOOL_CHOICE`                    | `required`                    |

The following provider defaults are also extracted from pinned `utils.py`:

| Setting           | Default                        |
| ----------------- | ------------------------------ |
| `BASE_URL`        | `https://openrouter.ai/api/v1` |
| `AI_API_KEY`      | `dummy`                        |
| `MODEL`           | `qwen/qwen4-35b-a3b`           |
| `BACKUP_MODEL`    | Empty                          |
| `PROVIDER`        | `auto`                         |
| `BACKUP_PROVIDER` | `auto`                         |

Provider API keys supplied by users must be stored using the host's credential facilities, not in component source, the manifest, or generated files.

The model menu is generated from the pinned upstream UI/source metadata and platform model availability. Do not manually maintain a second model catalog.

---

# 15. Upstream extractor and oracle

## 15.1 TypeScript extractor

Implement `tools/extract.ts` in TypeScript.

Use `@lezer/python` to parse the vendored upstream files.

Extract:

- Environment variables and defaults.
- Verbatim prompt and control strings.
- Tool metadata where statically represented.
- Source file inventory.
- Function and definition anchors.
- Source hashes.
- Upstream commit identity.

The extractor must fail when an expected source structure disappears or changes in an unsupported way.

It is not a Python interpreter and must not pretend to infer arbitrary program semantics from syntax.

The reducer/state-transition logic is mapped once in TypeScript with exact upstream source anchors and verified against the oracle.

## 15.2 Oracle corpus

Store independently captured reference traces in:

```
parity/oracle/
  scenarios/
  requests/
  responses/
  transitions/
  tools/
  final-state/
```

Each scenario records:

- Upstream full commit hash.
- Relevant source hashes.
- Scripted model responses.
- Clock inputs.
- Expected model requests.
- Expected tool calls and outputs.
- Expected messages.
- Expected loop state.
- Expected final experience.

The TypeScript test harness replays the same model responses and clock inputs against iter-roam.

Compare normalized outputs, not source code structure.

Normalize only platform-specific differences that are explicitly listed in the substitution register.

**TypeScript-only limitation:** a frozen oracle corpus is reproducible independent evidence, but it is not a live execution of the Python upstream. A fresh live upstream run cannot be performed by a TypeScript-only CI pipeline without an external reference runner. The repository, runtime, build, tests, and CI must not invoke Python.

A new upstream revision requires new independently captured reference traces. Never generate the reference side using iter-roam itself and label that output upstream truth.

## 15.3 Substitution register

Every deliberate divergence is data:

```
type Substitution = {
  id: string;
  upstreamBehavior: string;
  roamBehavior: string;
  reason: string;
  affectedScenarios: string[];
  verified: boolean;
};
```

Unregistered divergences fail parity review.

---

# 16. User interface

Do not port the curses-based TUI.

Use the native Pi Roam conversation and plugin UI. Preserve its functional affordances, not its terminal layout.

The UI must provide:

### Header/status

- Current model.
- Current provider.
- Session identity.
- READY / THINKING / WAITING status.
- Current task state.
- Usage information where supplied by the platform.

### Conversation and composer

- Native conversation display.
- Message composer.
- Input history where the host supports it.
- Ability to submit new input while a generation is active.
- Visible pending-message state.

### Activity

Display:

- Incoming messages and their channels.
- Model requests and durations.
- Tool names and arguments.
- Tool results.
- Errors.
- Sent messages and destinations.
- Backup-provider use.
- Wait/wake events.

Use the platform transcript and tool execution events; do not create a second activity database.

### Settings

Expose:

- Model selection.
- Provider selection, where supported.
- `TOOL_CHOICE` toggle.
- Generated Iter settings.
- Component enable/disable.

### Pinned panel

Provide an agent-editable pinned panel equivalent to the upstream `tui_panel` capability.

It is display-only from the model's perspective: panel content is not automatically added to memory or the model prompt.

---

# 17. Optional SeNARS MeTTa enhancement

This is not part of the Iter parity critical path.

After the core release passes parity and quine tests, add an optional `metta` tool.

Use SeNARS MeTTa capabilities such as:

- `createMeTTa`
- `parseMeTTa`
- `MeTTaRuntime`
- `EGraph`

MeTTa is a tool for exact symbolic computation, expression rewriting, pattern matching, and structured evaluation. It does not replace the Iter loop or the model.

The interface is ordinary:

```
{
  name: "metta",
  role: "tool",
  enabled: true,
  source: "...",
}
```

The tool accepts a bounded MeTTa program or query and returns the result.

Requirements:

- Separate reasoning space for each independent invocation.
- Explicit evaluation-step limit.
- Explicit rewrite limit.
- Expression-depth limit.
- Output-size limit.
- Execution timeout.
- No arbitrary JavaScript or Node interop.
- Only approved host capabilities.
- Structured errors on budget exhaustion.

A MeTTa failure must not terminate Iter.

Do not initially integrate NAL, System One, reinforcement learning, the Judgment Manifold, multi-agent cooperation, or SeNARS's full agent framework.

### Licensing requirement

SeNARS is AGPL-3.0 and is a monorepo with internal workspace dependencies. Do not assume its MeTTa source is a separately installable npm package.

Before incorporating its implementation:

1. Pin a complete SeNARS commit.
2. Resolve its full dependency closure.
3. Verify its build and tests.
4. Approve the AGPL distribution obligations or obtain alternative permission.
5. Record the license decision.

A separate process is not automatically a licensing workaround.

If the licensing decision is not approved, ship the core plugin without the SeNARS implementation. The optional tool boundary remains available for another compatible backend.

---

# 18. Acceptance tests

The implementation is not complete when it merely loads or responds to a prompt.

It is complete when the following behaviors pass.

## 18.1 Loop and state

| Test                | Required result                                         |
| ------------------- | ------------------------------------------------------- |
| Initial state       | Correct four-field state restored                       |
| New user task       | Resets task state correctly                             |
| Observation         | Appends without resetting autonomous work               |
| New burst           | Selects the next autonomous task                        |
| Post-task mode      | Continues work without repeating previous response      |
| NOP                 | Completes burst and enters slow wait                    |
| Fast-step limit     | Enters slow wait and resets the counter                 |
| Wake by observation | Resumes without treating observation as a new user task |
| Wake by user input  | Resumes in normal user-task mode                        |
| Restart             | Restores state, experience and pending inputs           |

## 18.2 Prompt and experience

- Prompt section order matches upstream.
- Channel descriptions are correct.
- Transformation descriptions are correct.
- Memory inclusion follows the budget rules.
- Undelivered assistant text is not sent to channels.
- No-tool retry instruction is correct.
- Token-limit retry instruction is correct.
- Old tool outputs are truncated correctly.
- Old images are truncated correctly.
- Reasoning preservation follows the configuration.
- Message-count cleanup is correct.
- Character-limit cleanup is correct.
- Orphan tool-result handling is correct.

## 18.3 Components

- Tools are discovered deterministically.
- Tool count and description limits apply.
- Tool arguments are validated.
- Tool calls execute in response order.
- Excess calls are truncated before execution.
- Unknown tools return errors.
- Tool result truncation is correct.
- A broken component does not prevent unrelated components from loading.
- Transformations execute in deterministic order.
- Transformation failure does not corrupt the request.
- Channel failure does not abort other channels.
- Component updates activate without restarting the plugin.
- In-flight executions retain their original component revision.
- Disabled components are not exposed.

## 18.4 Provider

- Streaming content reconstruction.
- Fragmented tool-call argument reconstruction.
- Reasoning field preservation.
- Usage metadata preservation.
- Required tool choice.
- Auto tool choice.
- First-token timeout.
- Stall timeout.
- Overall timeout.
- Cancellation.
- Refusal detection.
- Primary provider failure.
- Backup provider invocation.
- Backup failure restores the primary error.
- No-tool response retries.
- Content-only response is never delivered automatically.

## 18.5 Platform and recovery

- Durable task survives process restart.
- Sleeping task wakes by deadline.
- Sleeping task wakes by signal.
- Pending user input is not lost.
- Tool execution respects serial ordering.
- Side-effecting interrupted tools are not silently retried.
- Extension replacement is atomic.
- Permission checks apply to injected CodeMode tools.
- Component execution times out.
- Component output limits apply.

## 18.6 UI

- Model selection.
- Provider selection.
- TOOL_CHOICE toggle.
- Activity display.
- Composer during active generation.
- Pending-message handling.
- Pinned panel update and persistence.
- Mobile layout.

## 18.7 Optional MeTTa

- Parsing and evaluation.
- Deterministic result for exact computations.
- Rewrite and expression limits.
- Timeout.
- Restricted host operations.
- Structured budget-exhaustion result.
- Failure does not stop the Iter loop.

---

# 19. Quine acceptance test

This is the defining self-regeneration test.

## 19.1 Starting state

Delete the agent-authored components:

- `send`
- `nop`
- `shell`
- Default tools.
- Channels.
- Transformations.
- Agent-authored memory handlers.
- Optional MeTTa programs.

Retain:

- Iter kernel and plugin bootstrap.
- Generated manifest.
- Upstream prompt and reprogramming instructions.
- Component contract.
- Pi Durable and CodeMode facilities.
- Minimal host bootstrap operations.

The host bootstrap provides only:

- `bootstrap_send`
- `component_list`
- `component_read`
- `component_write`
- `component_enable`
- Access to the already configured platform shell gateway for testing.

These are platform syscalls, not agent-editable components.

## 19.2 Regeneration

Starting from that state, the model must:

1. Read the component contract and upstream reprogramming instructions.
2. Regenerate `send`.
3. Regenerate `nop`.
4. Regenerate `shell`.
5. Restore the required default components.
6. Restore the memory directory structure.
7. Validate all generated components.
8. Install the component extension.
9. Invoke each regenerated tool.
10. Demonstrate successful send, shell, and memory operations through test gateways.
11. Pass the relevant core acceptance tests.
12. Pass the differential oracle scenarios.

The host bootstrap tools are removed from the model-facing tool list once ordinary components are installed and validated.

## 19.3 Pass condition

Generating source files alone is not sufficient.

The regenerated tools must execute, produce correct results, and satisfy the same behavioral tests as the original components.

The quine test must run in CI using a scripted model. A live model smoke test is optional and is not a required green-build dependency.

---

# 20. Development plan

Implement the system in this order.

## P0 — Platform contract

**Work**

- Create the plugin skeleton.
- Pin platform and Node versions.
- Verify durable document and hook APIs.
- Verify registry replacement.
- Verify CodeMode host-tool bridging.
- Verify serial tool execution.
- Verify durable sleeping and signals.
- Verify response mutation and `onYield` behavior.

**Exit:** contract tests prove the selected APIs support the required Iter lifecycle without a custom scheduler or runner.

## P1 — Source and oracle

**Work**

- Vendor Iter at `e1bdd30`.
- Record the full commit hash.
- Implement the TypeScript extractor.
- Generate defaults and message constants.
- Create the semantic reducer mapping.
- Acquire independent upstream reference traces.
- Implement the TypeScript replay harness.
- Define substitutions.

**Exit:** generated manifest is reproducible, source changes are detected, and the oracle corpus has provenance.

## P2 — Kernel and experience

**Work**

- Implement the four-field loop state.
- Implement task selection and continuation.
- Implement `user_task` semantics.
- Implement fast/slow pacing.
- Implement prompt construction.
- Implement the bounded experience document.
- Implement memory projection.
- Implement no-tool retry behavior.

**Exit:** state, prompt, experience and cleanup tests pass.

## P3 — Components and execution

**Work**

- Implement the single component thing kind.
- Implement tools, channels, transformations and memory roles.
- Integrate Pi CodeMode.
- Integrate the named Durable extension.
- Implement hot reload.
- Implement default `send`, `nop`, and `shell`.

**Exit:** component tests and execution-isolation tests pass.

## P4 — Provider

**Work**

- Integrate Pi AI.
- Implement streaming normalization.
- Implement independent timeouts.
- Implement refusal detection.
- Implement primary and backup routing.
- Implement tool-choice policy.

**Exit:** provider acceptance tests pass.

## P5 — Channels and recovery

**Work**

- Implement channel receive/send.
- Implement durable slow waiting.
- Implement signal wakeups.
- Implement startup and recovery timing.
- Implement safe/unsafe tool replay policy.

**Exit:** observation, user-task, restart and wait tests pass.

## P6 — Application

**Work**

- Implement native Roam UI.
- Add status and usage display.
- Add model and tool-choice controls.
- Add activity view.
- Add pinned panel.
- Verify mobile and concurrent-input behavior.

**Exit:** functional UI acceptance passes.

## P7 — Quine and release

**Work**

- Implement the quine test.
- Verify component deletion and regeneration.
- Run the full oracle suite.
- Generate README and parity documentation.
- Add migration from Iter's Python memory/experience files.
- Verify clean npm install.
- Publish and install on a fresh Pi.

**Exit:** core parity, recovery, component execution and quine tests all pass.

## P8 — Optional MeTTa

Only after P7:

- Resolve licensing.
- Pin SeNARS.
- Resolve workspace dependencies.
- Implement the MeTTa tool.
- Add bounded-execution tests.

**Exit:** MeTTa is useful, bounded and independently disableable without changing Iter compatibility.

---

# 21. CI and release gates

Every pull request runs:

1. TypeScript type checking.
2. Biome checks.
3. Pi Roam plugin validation.
4. Unit and property tests.
5. Component contract tests.
6. Provider tests.
7. Durable recovery tests.
8. Extractor freshness.
9. Oracle differential tests for affected behavior.
10. Quine test on release candidates.

The extractor freshness gate is:

```
npm run generate
git diff --exit-code
```

No handwritten upstream default or control string may be added to production code when it can be extracted.

There is no arbitrary handwritten-line budget. Keep the implementation small by using platform dependencies, but do not reward code compression at the expense of correctness or readability.

A new dependency must remove a real maintenance burden or provide a required capability. Avoid adding frameworks for isolated convenience functions.

---

# 22. Release definition

The plugin is releasable when:

- It installs on a clean supported Pi.
- It requires no Python runtime or Python packages.
- All required Iter core behaviors at `e1bdd30` are implemented.
- All core oracle scenarios pass.
- Durable state survives process restart.
- The component registry supports atomic live replacement.
- Dynamic components execute with bounded, mediated capabilities.
- Provider streaming, fallback, and timeout behavior pass.
- Channel observations and user tasks have correct semantics.
- Experience and memory remain bounded as in Iter.
- The native UI exposes the essential user controls.
- The quine test regenerates working core components.
- All deliberate divergences are registered and tested.
- Optional SeNARS code is not included without a resolved licensing decision.

---

# 23. Source pins and implementation references

The following sources are the normative inputs for implementation.

**Iter**

- Repository: `https://github.com/patham9/iter`
- Baseline: `e1bdd30`
- Files: `iter.py`, `utils.py`, `prompt.txt`, `reprogramming.txt`, `tools/`, `channels/`, `transformations/`, `tui.py`
- Record the resolved full Git commit hash in `vendor.lock.json`.

**Platform**

- Pi Roam: `https://docs.earendil.com/pi/latest/roam`
- Pi Durable: `https://docs.earendil.com/pi/latest/durable`
- Pi AI: `https://www.npmjs.com/package/@earendil-works/pi-ai`
- Pi CodeMode: `https://www.npmjs.com/package/@earendil-works/pi-codemode`
- Pi Schema: `https://www.npmjs.com/package/@earendil-works/pi-schema`

**Source tooling**

- Lezer Python grammar: `https://www.npmjs.com/package/@lezer/python`
- esbuild: `https://www.npmjs.com/package/esbuild`

**Optional cognition**

- SeNARS: `https://github.com/autonull/senars12`
- License: AGPL-3.0

All external dependencies are pinned. Any upgrade requires the relevant integration and parity tests to pass.

---

# Canonical statement

> iter-roam is Iter, implemented natively on Pi Roam.
>
> The platform owns the lifecycle, persistence, scheduler, registry, and execution machinery.
>
> The Iter kernel owns the state, prompt, experience, and policy.
>
> Components are things. Roles are data. Changes are live.
>
> Pi AI handles providers. Pi CodeMode executes generated code. Pi Durable handles durability.
>
> The manifest is generated from upstream facts. The reducer is source-anchored. The oracle is independent.
>
> MeTTa is an optional tool, not another agent runtime.
>
> The seed restores the components. The regenerated components pass the same tests.
>
> No duplicate platform. No duplicate runtime. No invented parity.
>
> **Implement the smallest system that passes the complete Iter behavioral and regeneration tests.**

## **Reference links**

- [Pinned Iter source](https://github.com/patham9/iter/tree/e1bdd30?utm_source=chatgpt.com)
- [SeNARS source](https://github.com/autonull/senars12?utm_source=chatgpt.com)
- [Pi Roam documentation](https://docs.earendil.com/pi/latest/roam?utm_source=chatgpt.com)
- [Pi Durable documentation](https://docs.earendil.com/pi/latest/durable?utm_source=chatgpt.com)
- [Pi CodeMode package](https://www.npmjs.com/package/@earendil-works/pi-codemode?utm_source=chatgpt.com)
- [Pi AI package](https://www.npmjs.com/package/@earendil-works/pi-ai?utm_source=chatgpt.com)

**The main simplification:** Pi Durable and Pi CodeMode replace most of the infrastructure the earlier drafts proposed building. The remaining custom implementation is Iter's actual behavior and its compatibility tests.

----

**Yes. I think building Iter as an application module inside SeNARS is probably the better architecture.** It eliminates much of the integration overhead in the previous specification and makes SeNARS's existing cognitive capabilities directly available.

However, there is one important distinction: **Iter should be a separate agent application within SeNARS, not another NAR profile and not a modification of SeNARS's existing agent loop.**

## **Why this makes sense**

SeNARS already provides much of the infrastructure Iter would otherwise need to integrate independently.

| Iter requirement               | Existing SeNARS capability |
| ------------------------------ | -------------------------- |
| Model/provider access          | `@senars/lm`               |
| Streaming and model routing    | LM infrastructure          |
| Agent execution                | `@senars/agent`            |
| Tool registration and dispatch | Motor/tool registry        |
| Persistent experience          | `@senars/memory`           |
| Event logging                  | `@senars/log`              |
| Channels and transports        | `@senars/io`               |
| Sandbox execution              | `@senars/capability`       |
| Symbolic reasoning             | `@senars/nar`              |
| MeTTa                          | `@senars/metta`            |
| Governance                     | `@senars/governance`       |
| Resource limits                | `@senars/budget`           |
| Application interface          | Existing CLI and UI        |

These are actual existing package areas, not proposed dependencies.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://raw.githubusercontent.com\&sz=32)

GitHub+4



SeNARS also already has a `senars run --profile` entry point, several agent profiles, and transport connections.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://raw.githubusercontent.com\&sz=32)

GitHub+2



The result could be one integrated product instead of two systems connected through an adapter.

## **The architecture I recommend**

# **SeNARS**

One application platform

**SeNARS agent**

Existing cognitive agent, NAR-driven operation and profiles.

New application

**Iter agent**

Iter-compatible autonomous loop, self-reprogramming and dynamic components.

**Shared SeNARS substrate**

LM and providers

Memory and persistence

Channels and transports

Tools and sandbox

NAL and MeTTa

Governance and budgets

Shared platform infrastructure

The two agents share infrastructure but retain different control loops.

### **Why not just use the existing SeNARS agent?**

The existing `createAgent` implementation is deeply integrated with NAR, cognition, event logging, tool feedback, and other subsystems. Its `NARProfileSpec` profiles describe capability configurations, not alternative Iter-compatible execution semantics.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://raw.githubusercontent.com\&sz=32)

GitHub+1



Trying to reproduce Iter by configuring that existing agent would risk changing the very behavior we want to preserve.

Instead, give Iter its own small lifecycle and loop implementation.

## **Concrete implementation**

I would add one new workspace application package:

```plaintext

senars/
  iter/
    src/
      index.ts       # Application entry point
      loop.ts        # Exact Iter state machine
      prompt.ts      # Iter prompt construction
      experience.ts  # Iter history and cleanup
      components.ts  # Dynamic tools/channels/transforms
      seed.ts        # Self-regeneration
    prompts/
      iter.md
      reprogramming.md
    tests/
      parity.test.ts
      quine.test.ts

```

Register it with the existing SeNARS CLI:

```bash
senars iter
senars iter --model <model>
senars iter --profile <configuration>
```

Alternatively, support:

```bash
senars run --app iter
```

The precise command should follow the existing command-registration conventions.

### **Responsibility boundaries**

| New Iter code                 | Reused SeNARS code       |
| ----------------------------- | ------------------------ |
| Four-field loop state         | Persistent event storage |
| Autonomous task selection     | Model requests           |
| Fast/slow pacing policy       | Scheduling primitives    |
| Iter prompt and retry strings | Provider routing         |
| Experience cleanup            | Tool dispatch            |
| Dynamic component conventions | Sandbox                  |
| Self-regeneration bootstrap   | NAL and MeTTa            |

Keep Iter's original state variables, prompt semantics, tool ordering and memory behavior.

Do not introduce a second scheduling system if SeNARS's existing task infrastructure can execute the Iter transitions faithfully.

## **The cleverest integration opportunity**

The biggest benefit is that **Iter's self-programming becomes a native SeNARS capability**.

Consider what this enables:

1. Iter creates or modifies a TypeScript tool.
2. SeNARS validates its declared capabilities.
3. The sandbox executes it.
4. Tool outcomes are recorded using existing SeNARS infrastructure.
5. Iter updates its own components based on experience.
6. MeTTa is available whenever exact symbolic computation is useful.
7. NAL can optionally reason over accumulated evidence.

There is no need to build a parallel provenance system or cognitive runtime.

One important constraint: SeNARS and Iter must not both independently control the same agent's autonomous scheduling. Iter owns its loop; SeNARS provides the supporting capabilities.

## **Three things to decide before implementation**

**1. Keep agent identity separate.**

An Iter session must not accidentally inherit SeNARS's NAR task-selection policy, prompt, or autonomous scheduling. Shared services are fine; shared control policy is not.

**2. Reuse memory carefully.**

SeNARS can provide persistence and cognitive memory, but Iter's bounded experience and editable `memory/` documents retain their original semantics. They should not be silently replaced with NAL beliefs or episodic retrieval.

**3. Resolve the license once.**

The SeNARS repository is AGPL-3.0; Iter is MIT. Including Iter in the SeNARS distribution is a reasonable direction, retaining Iter's MIT attribution while meeting the combined distribution's licensing obligations.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://github.com\&sz=32)

autonull/senars12 · GitHub+1



## **Final recommendation**



Recommended

**Build&#x20;**`Iter`**&#x20;as a first-class application in SeNARS.**



I would make these architectural decisions:

- One SeNARS repository.
- One dependency and build system.
- Two independent agent implementations.
- One shared infrastructure.
- Iter's original loop and self-programming behavior preserved.
- NAL and MeTTa available as optional cognitive capabilities.
- One unified CLI and, eventually, one UI with an agent selector.

This is cleaner than maintaining a separate Pi Roam plugin, a separate provider integration, a separate component runner, and a separate cognitive adapter.

Most importantly, it gives both projects something valuable: Iter gets a mature cognitive substrate, while SeNARS gains a distinctly different, experience-driven self-reprogramming agent.

**I would stop developing the standalone iter-roam plugin architecture and make the SeNARS application integration the primary implementation target.**

