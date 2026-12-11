## Run

```bash
pnpm install       # Install dependencies
pnpm run dev       # Development mode (watch)
pnpm run start     # Run once
pnpm bot              # Unified CLI-first bot (REPL + all diagnostics; see §Bot)
pnpm senars bot       # Same REPL via the command manifest (also: senars doctor|logic|serve|…)
pnpm fetch:model      # Download a local GGUF into .models/ (auto-discovered at runtime)
pnpm status        # Live System One manifold health, head calibration, LM spend
pnpm doctor        # Onboarding: credentials, lm api probe, effective LM/routing matrix
pnpm bench:system-one            # System One on/off latency + token benchmark
pnpm arcade -- --games snake,bandit --arms nal,manifold   # Multi-game System One demo (see §Arcade)
pnpm senars demo list    # Guided tours (imagine/induction/contradiction/drift/observe/coprocessor)
pnpm exec tsx scripts/rl-manifold.ts          # Pure-RL demo on the Judgment Manifold (no NAL)
pnpm exec tsx scripts/system-one-train.ts     # Train a head from the distillation dataset
pnpm run test      # Test everything
pnpm run typecheck # Type check
pnpm run lint      # Lint
```

First run, honestly: chat needs a reachable LM. Run `pnpm doctor` to see
what is configured and reachable; with no model, `pnpm fetch:model`
downloads the embedded default into `.models/` (auto-discovered), or set
`LM_LLAMACPP_MODEL` / `LM_API_KEY` / `LM_ENDPOINT` for a remote provider.
`senars doctor check` reports `available=false` with that guidance when
nothing answers.

### Bot

`pnpm bot` (or `pnpm senars bot`, or `npx senars bot` from the published
tarball) starts the unified CLI-first agent: an interactive `senars> `
prompt with the full command set (NAR/memory/LM/System One/diagnostics)
and **no network connections by default**. Inside the REPL, `.help` lists
commands; `/exit` (or `.exit`, `/quit`) quits cleanly; anything else is
chat. If no LM is reachable the bot warns at startup with the
`pnpm fetch:model` remedy instead of stalling silently.

```bash
cp .env.example .env  # Fill in your LM provider credentials
pnpm fetch:model      # …or fetch the embedded local model instead
pnpm bot              # CLI only — type .help for commands, or just chat
```

Attach transports at runtime from inside the CLI, or auto-connect at startup via env:

```bash
senars> .connect irc irc.libera.chat 6697 senars-bot #senars
senars> .connect ws 8765
senars> .connections   # list all with status
senars> .disconnect ws # by id or by type (irc|ws|http|mcp)

ENABLE_IRC=true pnpm bot   # or: pnpm bot:irc | bot:ws | bot:http | bot:mcp
```

`pnpm status`, `pnpm doctor`, `pnpm tune`, and `pnpm arcade` are aliases for
`pnpm bot -- --status|--doctor|--tune|--arcade`. Equivalent manifest
commands: `senars doctor check|status`, `senars logic prove|convert`,
`senars serve http`, `senars model list|pull|remove`.

### Self-Improvement Demo

```bash
# Autonomous self-improvement loop (10 cycles)
pnpm exec tsx scripts/self-improve-demo.ts

# RL Parity experiments (Focus-Game-Reflex kernel)
pnpm exec tsx scripts/rl-parity.ts --env bandit --mode native --seeds 5
pnpm exec tsx scripts/rl-parity.ts --env gridworld --mode native --seeds 5
pnpm exec tsx scripts/rl-parity.ts --env nonstationary --mode native --seeds 5
```
