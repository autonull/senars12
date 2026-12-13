/**
 * `senars serve http|ws` serve real traffic (TODO16 §1.4/P8-R14).
 *
 * Boots the actual bin commands as subprocesses (mock LM): http must
 * answer HTTP 200 from the UI server mount; ws must accept a WebSocket
 * connection through the io ConnectionManager. Stubs answered neither.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';

const freePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const s = createServer();
    s.listen(0, () => {
      const port = (s.address() as { port: number }).port;
      s.close(() => resolve(port));
    });
    s.on('error', reject);
  });

const children: ChildProcess[] = [];
afterEach(async () => {
  for (const child of children.splice(0)) child.kill('SIGTERM');
});

function spawnServe(kind: 'http' | 'ws', port: number): ChildProcess {
  const child = spawn(
    'pnpm',
    [
      'exec',
      'tsx',
      '--tsconfig',
      'tsconfig.root.json',
      `packages/bin/src/commands/serve/${kind}.ts`,
      '--port',
      String(port),
    ],
    {
      env: {
        ...process.env,
        LM_PROVIDER: 'llamacpp-embedded',
        LM_LLAMACPP_MODEL: '.models/Qwen3.5-0.8B-Q4_0.gguf',
        LM_LLAMACPP_GPU: 'false',
      },
      stdio: 'ignore',
    }
  );
  children.push(child);
  return child;
}

// Attempts carry a 5s fetch signal: this deadline loop only bounds
// attempts that settle, so a hung-accept endpoint would otherwise hang a
// single attempt forever, past the deadline and past the helper's own
// diagnostic throw (S68 audit; probe: pending at 8s vs thrown at ~4s).
async function waitFor(check: () => Promise<boolean>, timeoutMs = 120_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('serve command did not become ready in time');
}

describe('senars serve http|ws (real mounts, TODO16 P8)', () => {
  it('serve http answers HTTP traffic from the UI server mount', async () => {
    const port = await freePort();
    spawnServe('http', port);
    let status = 0;
    await waitFor(async () => {
      try {
        const res = await fetch(`http://localhost:${port}/`, {
          signal: AbortSignal.timeout(5_000),
        });
        status = res.status;
        return status === 200;
      } catch {
        return false;
      }
    });
    expect(status).toBe(200);
  }, 180_000);

  it('serve ws accepts WebSocket connections via io ConnectionManager', async () => {
    const port = await freePort();
    spawnServe('ws', port);
    await waitFor(async () => {
      try {
        const res = await fetch(`http://localhost:${port}/`, {
          signal: AbortSignal.timeout(5_000),
        });
        return res.status > 0;
      } catch {
        return false;
      }
    }).catch(() => undefined);
    const opened = await new Promise<boolean>((resolve) => {
      const ws = new WebSocket(`ws://localhost:${port}/ws`);
      const timer = setTimeout(() => resolve(false), 60_000);
      ws.on('open', () => {
        clearTimeout(timer);
        ws.close();
        resolve(true);
      });
      ws.on('error', () => {
        clearTimeout(timer);
        resolve(false);
      });
    });
    expect(opened).toBe(true);
  }, 240_000);
});
