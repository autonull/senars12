# §10 Adoption — Owner Sign-Off Packet (TODO27 §9)

**Status:** PENDING OWNER — prepared 2026-12-17, not yet signed.
**Requirement (TODO27 §9):** owner runs Tier 0 from a clean cache (honest proxy
consumer), then signs below. True external proof is deferred to the
distribution channel.

## Owner rerun (clean cache, ~30 min)

```bash
export SENARS_CACHE_DIR=$(mktemp -d)
pnpm senars setup --help                                   # expect exit 0; --fetch only if .models/ is empty
pnpm exec tsx --tsconfig tsconfig.root.json \
  scripts/verify-derivation.ts tests/fixtures/derivation-record.json   # expect PASS 1/1
pnpm exec tsx --tsconfig tsconfig.root.json scripts/tier0-smoke.ts     # expect PASS: episode recalled
# MCP: boot + tools/list (36 tools expected)
pnpm senars serve mcp --transport http --port 18766 --profile device --api-key <key>
#   initialize -> notifications/initialized -> tools/list  (see stage3-evidence.md Tier 0 #3)
```

Reference results from the implementing run: `docs/evidence/stage3-evidence.md`
Tier 0 table (all PASS, 2026-12-17).

Implementer rerun #2 (2026-12-17, clean cache `/tmp/opencode/tier0-rerun-ZGYx4G`,
not a substitute for the owner rerun above): `setup --help` exit 0; derivation
verifier PASS 1/1; `tier0-smoke.ts` PASS (device subsystems: memory; episode
recalled); MCP `tools/list` = 36 tools.

## Sign-off

- [ ] Tier 0 rerun from clean cache: PASS (record date + cache dir used)
- [ ] `setup --help` / derivation verifier / MCP `tools/list` / device round-trip all verified firsthand

Owner signature: ______________________  Date: ____________

## Deferred (not part of this sign-off)

- True external-consumer proof → distribution channel.
- Chat-reflex feature extractor for the Stage B head → separate owner proposal.
- Real LoRA (P4) → owner-named GPU + model + budget.
