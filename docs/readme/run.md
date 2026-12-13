## Run

```bash
pnpm install       # Install dependencies
pnpm run dev       # Development mode (watch)
pnpm run start     # Run once
pnpm bot              # Unified CLI-first bot (REPL + all diagnostics; see §Bot)
pnpm senars bot       # Same REPL via the command manifest (also: senars doctor|logic|serve|…)
pnpm senars setup     # Guided first run: detect a local model, fetch one if missing (--fetch)
pnpm fetch:model      # Dev alias: download a local GGUF into .models/ (auto-discovered at runtime)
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

First run, honestly: chat needs a reachable LM. Run `senars setup` —
the guided front door (TODO21 H). It detects what answers (an embedded
GGUF in `.models/`, your own `llama-server`, Ollama, or cloud
credentials), fetches the default local model when you ask
(`senars setup --fetch`, or say yes at the prompt), and otherwise prints
the plain fixes: bring your own GGUF via `LM_LLAMACPP_MODEL`, start a
`llama-server` and set `LM_LLAMACPP_HOST`, or configure a provider. When
a model answers it exits 0 and names the first question (`senars bot`);
still missing, it exits non-zero with the remedies. `senars doctor
check` remains the deeper probe (routing matrix, circuit breakers), and
`pnpm fetch:model` is the dev-tree alias for the same fetch. Publishing
is deliberately un-taken (S91): install from source or a private
tarball channel, run `senars setup`, done — no cloud spend, best-effort
open-source support, AGPLv3 terms unchanged.

### Bot

`pnpm bot` (or `pnpm senars bot`, or `npx senars bot` from the published
tarball) starts the unified CLI-first agent: an interactive `senars> `
prompt with the full command set (NAR/memory/LM/System One/diagnostics)
and **no network connections by default**. Inside the REPL, `.help` lists
commands; `/exit` (or `.exit`, `/quit`) quits cleanly; anything else is
chat. If no LM is reachable the bot warns at startup with the
`senars setup` remedy instead of stalling silently.

```bash
cp .env.example .env  # Fill in your LM provider credentials
senars setup --fetch  # …or fetch the embedded local model instead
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
