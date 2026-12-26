#!/usr/bin/env tsx
/**
 * Agent test server for Playwright E2E tests.
 * Creates a NAR engine + Agent and starts the UI server.
 * Usage: tsx ui/tests/scripts/agent-server.ts [port]
 *
 * Deterministic by default: seeded id source, RNG and clock make a run's graph
 * JSON, sequence numbers and timestamps reproducible (Phase 1). Set
 * `SENARS_SEED=off` to fall back to ambient `crypto`/`Math.random`/`Date`.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ADAPTIVE_TOOL_NAMES } from '@senars/agent/capabilities';
import { Agent, InMemoryEventLog } from '@senars/core';
import { DEFAULT_CONFIG, NAR } from '@senars/nar';
import { NAREngine } from '@senars/engine/NAREngine';
import { loadScenario, SCENARIOS } from '@senars/ui/scenarios';
import { startAgentUI } from '@senars/ui/server';
import { createAdaptiveBackend } from '../src/server/backends/adaptive';
import { createNarBackend } from '../src/server/backends/nar';
import { fixedClock } from '@senars/util/clock';
import { SeededRNG } from '@senars/util/random';
import { sequentialIdSource } from '@senars/util/id';

const FIXED_CLOCK_START = 1_700_000_000_000;

function narConfig() {
  const seed = Number(process.env.SENARS_SEED ?? 1);
  if (process.env.SENARS_SEED === 'off') return DEFAULT_CONFIG;
  return {
    ...DEFAULT_CONFIG,
    ids: sequentialIdSource(),
    rng: new SeededRNG(seed),
    clock: fixedClock(FIXED_CLOCK_START),
  };
}

/** Deterministic scripted Adaptive backend for F3/F11/F12 golden flows (no LM). */
function createGoldenAdaptiveBackend() {
  const root = mkdtempSync(join(tmpdir(), 'senars-golden-adaptive-'));
  mkdirSync(join(root, 'tools'), { recursive: true });
  writeFileSync(
    join(root, 'tools', 'exec_check.ts'),
    `export const component = {
      name: 'exec_check', description: 'Run a bounded shell check', capabilities: ['exec'],
      parameters: { type: 'object', properties: {}, additionalProperties: false },
      run: async (_input, ctx) => ({ out: await ctx.exec('node', ['-e', 'console.log("ok")']) }),
    };\n`
  );
  return createAdaptiveBackend({
    id: 'adaptive',
    name: 'Adaptive (scripted)',
    workspaceRoot: root,
    config: {
      learning: { enabled: true },
      delegation: { enabled: true, maxStepsPerChild: 2 },
      cognition: { enabled: true, mettaTool: true, nalTransformation: true },
      governance: { enabled: true, maxTokensPerRun: 100_000, maxStepsPerRun: 10 },
    },
    evaluateMetta: async (query) => (query === '(+ 2 3)' ? '5' : 'unknown'),
    generate: async (request) => {
      if (request.messages.some((m) => String(m.content).includes('[RESEARCHER DELEGATION]'))) {
        return {
          toolCalls: [{ name: ADAPTIVE_TOOL_NAMES.send, args: { message: 'F3 child result' } }],
          text: 'child',
        };
      }
      const toolResults = request.messages.filter((m) => m.role === 'tool').length;
      if (toolResults === 0) {
        return { toolCalls: [{ name: 'exec_check', args: {} }], text: 'F3 approval step' };
      }
      if (toolResults === 1) {
        return { toolCalls: [{ name: ADAPTIVE_TOOL_NAMES.send, args: { message: 'F3 delivered' } }], text: 'F3 send step' };
      }
      if (toolResults === 2) {
        return {
          toolCalls: [{ name: 'delegate', args: { role: 'researcher', task: 'collect evidence' } }],
          text: 'F3 delegation step',
        };
      }
      return { toolCalls: [{ name: ADAPTIVE_TOOL_NAMES.nop, args: {} }] };
    },
  });
}

async function main(): Promise<void> {
  const agent = new Agent({ id: 'playwright-agent', log: new InMemoryEventLog() });

  // NAREngine needs #emitCognitive for the event bridge to produce derivations.
  // The LM is intentionally not wired here: automated runs must stay fast and
  // deterministic. The production app (`pnpm bot` → lifecycle) builds the
  // provider registry + LM service from `senars.config.json` (offline by default).
  const nar = new NAR(narConfig());
  const narEngine = new NAREngine(nar, agent.emitCognitive.bind(agent));
  agent.registerEngine('nar', narEngine);
  await agent.start();

  const port = Number(process.argv.slice(2).find((arg) => /^\d+$/.test(arg)) ?? 0);
  const server = await startAgentUI(agent, {
    port,
    backends: [createNarBackend(agent, () => nar), createGoldenAdaptiveBackend()],
    activeBackendId: 'nar',
  });

  // Seed the bootstrap scenario AFTER the server is up so the projection's
  // `agent.on('*')` listener captures every event. Loading goes through the real
  // engine, not a synthetic injector.
  await loadScenario(nar, SCENARIOS.bootstrap);

  const addr = server.address();
  console.log(`AGENT_SERVER_READY port=${addr.port}`);
  const studioUrl = `http://localhost:${addr.port}/apps/studio/?preset=chat-graph`;
  console.log(`Studio (Chat ⇄ Graph): ${studioUrl}`);
  if (process.argv.includes('--open')) openBrowser(studioUrl);

  process.on('SIGINT', async () => {
    await server.close();
    await agent.stop();
    process.exit(0);
  });
  process.on('SIGTERM', async () => {
    await server.close();
    await agent.stop();
    process.exit(0);
  });
}

function openBrowser(url: string): void {
  const [command, args] =
    process.platform === 'darwin'
      ? ['open', [url]]
      : process.platform === 'win32'
        ? ['cmd', ['/c', 'start', '', url]]
        : ['xdg-open', [url]];
  try {
    spawn(command, args, { stdio: 'ignore', detached: true }).unref();
  } catch {
    // Headless sessions have no browser; the printed URL is enough.
  }
}

main().catch((err) => {
  console.error('Failed to start agent server:', err);
  process.exit(1);
});
