import { mkdir, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { SOURCE_QUALITY_CONFIDENCE } from '@senars/agent';
import { createAgent } from '@senars/agent/index';
import { createNAR } from '@senars/nar/nar-presets';
import { Truth } from '@senars/terms';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';

const testStateDir = join(process.cwd(), '.cache', 'test-delegation');

async function ensureDir() {
  await mkdir(testStateDir, { recursive: true });
}

/** Reserve-then-release an OS-assigned free port (no fixed-port collision with other processes). */
async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port;
      server.close(() => resolve(port));
    });
  });
}

describe('M6: Multi-Agent Delegation — Live WS round-trip', () => {
  beforeEach(async () => {
    await rm(testStateDir, { recursive: true, force: true });
    await ensureDir();
  });

  afterEach(async () => {
    await rm(testStateDir, { recursive: true, force: true });
  });

  test('Agent A delegates to Agent B over WebSocket', { timeout: 60000 }, async () => {
    // Agent B: runs as WebSocket server on an OS-assigned free port
    const port = await freePort();
    const narB = createNAR({
      persistState: false,
      maxConcepts: 1000,
      systemOne: { enabled: false },
    });
    const agentB = await createAgent({
      nar: narB,
      transport: { ws: { port } }, // Server mode: listen on the reserved port
    });

    await agentB.start();

    // Pre-load Agent B with knowledge: Paris is the capital of France
    await agentB.believe('(Paris --> capitalOfFrance). %0.9;0.9%');
    await narB.run(5);

    // Agent A: no transport config (client mode - delegate() creates its own connection)
    const narA = createNAR({
      persistState: false,
      maxConcepts: 1000,
      systemOne: { enabled: false },
    });
    const agentA = await createAgent({
      nar: narA,
      // No transport config - delegate() will create client connection
    });

    await agentA.start();

    // Agent A delegates a question to Agent B
    const result = await agentA.delegate({
      target: `ws://localhost:${port}`,
      task: { type: 'question', term: '(?what --> capitalOfFrance)?' },
      ruleId: 'lm-curiosity-question',
    });

    // Verify result
    expect(result).toBeDefined();
    expect(result.error).toBeUndefined();
    expect(result.truth).toBeDefined();

    // The epistemic contract: a peer is an untrusted proposer, so its claim is
    // capped at the PEER_AGENT ceiling however confident the peer sounded.
    expect(result.truth!.c).toBeLessThanOrEqual(SOURCE_QUALITY_CONFIDENCE.PEER_AGENT);

    await agentA.stop();
    await narA.dispose();
    await agentB.stop();
    await narB.dispose();
  });

  test('Delegation timeout handling', { timeout: 30000 }, async () => {
    // Agent A tries to delegate to non-existent server
    const narA = createNAR({
      persistState: false,
      maxConcepts: 1000,
      systemOne: { enabled: false },
    });
    const agentA = await createAgent({
      nar: narA,
      // No transport config - delegate() will create client connection
    });

    await agentA.start();

    const result = await agentA.delegate({
      target: 'ws://localhost:9999',
      task: { type: 'question', term: '(test --> ?what)?' },
      ruleId: 'lm-curiosity-question',
    });

    // Should fail with timeout/error
    expect(result).toBeDefined();
    expect(result.error).toBeDefined();

    await agentA.stop();
    await narA.dispose();
  });
});
