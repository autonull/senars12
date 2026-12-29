# Code Guidelines

- Elegant
- Consolidated
- Consistent
- Organized
- Deeply deduplicated: Don't repeat yourself (_DRY_)
- Abstract
- Modularized
- Parameterized

- Terse syntax
  - Ternary, switch, nullish coalescing (`??`), optional chaining (`?.`), template literals
  - Destructuring for cleaner object/array access
  - Consider **latest** language version: syntax, tools, configuration, etc...

- Few comments: rely on self-documenting code. Do not remove JSDocs containing essential Type details

- Purpose: professional, not explanatory/educational

- Unit testing: avoid Mocks; test objects directly. Write focused, deterministic tests. Test behavior, not
  implementation.
- **Never use `tail` with test commands** — capture full output to avoid missing failures and repeat runs.

- Error handling: Use specific error types, log with context, avoid empty catch blocks, prefer early returns, handle
  errors at appropriate abstraction level

- Performance: Avoid object creation in hot paths, use Set for membership, cache expensive operations, minimize I/O, be
  mindful of deep copying

- Naming: Use descriptive names, consistent patterns for similar concepts, avoid abbreviations, follow project
  conventions

- Imports: Group and sort (stdlib, third-party, local), use consistent paths, avoid wildcards, prefer named imports

- Code structure: Keep functions focused (single responsibility), limit function length, organize methods logically,
  prefer composition over inheritance, maintain consistent class structure

- Use `pnpm`/`pnpx`, not `npm`/`npx`

- `README.md` is generated. Don't edit it directly; edit the appropriate section in `docs/readme/*`
  and run `pnpm readme`

- No backwards compatibility / legacy is necessary, since there are no users yet; full-speed ahead

- **UI work**: read and follow `AGENTS.ui.md` (unified modeless Workspace, neutral chrome / semantic
  color, SpaceGraphJS as the one spatial engine, reasoner-only first-class, verification workflow).
