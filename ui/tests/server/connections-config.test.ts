// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAdaptiveBackend } from '../../src/server/backends/adaptive';
import { startUI } from '../../src/server/index';
import { WebSocket } from 'ws';
import { describe, expect, it } from 'vitest';

const connect = async (port: number) => {
  const ws = new WebSocket(`ws://localhost:${port}`);
  const frames: Record<string, unknown>[] = [];
  ws.on('message', (raw) => frames.push(JSON.parse(raw.toString())));
  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
  });
  const waitFor = (predicate: () => boolean, label = 'frames'): Promise<void> =>
    new Promise<void>((resolve, reject) => {
      const deadline = setTimeout(() => reject(new Error(`timed out waiting for ${label}`)), 15000);
      const check = setInterval(() => {
        if (predicate()) {
          clearInterval(check);
          clearTimeout(deadline);
          resolve();
        }
      }, 20);
    });
  return { ws, frames, waitFor };
};

describe('connections status and adaptive config sync', () => {
  it('reports connections capability unavailable when no manager is wired', async () => {
    const backend = createAdaptiveBackend();
    const server = await startUI(undefined, {
      port: 0,
      backends: [backend],
      activeBackendId: 'adaptive',
    });
    try {
      const { ws, frames, waitFor } = await connect(server.address().port);
      ws.send(JSON.stringify({ type: 'connections.list' }));
      await waitFor(() => frames.some((f) => f.type === 'server.error'));
      expect(frames.find((f) => f.type === 'server.error')).toMatchObject({
        code: 'not_available',
        message: 'Connections capability is unavailable',
      });
      ws.close();
    } finally {
      await server.close();
    }
  }, 20000);

  it('lists and configures connections and channel components over WS', async () => {
    const root = await mkdtemp(join(tmpdir(), 'senars-ui-conn-'));
    try {
      await mkdir(join(root, 'channels'), { recursive: true });
      await writeFile(
        join(root, 'channels', 'echo.ts'),
        `export async function receive() { return null; }\nexport async function send(message) { return { ok: true, message }; }`
      );
      const calls: string[] = [];
      const connection = {
        id: 'cli',
        name: 'CLI',
        type: 'cli',
        state: 'disconnected' as const,
        getStatus: () => ({ state: 'disconnected' as const, messageCount: 3, errorCount: 0 }),
      };
      const manager = {
        getConnections: () => new Map([[connection.id, connection]]),
        getConnection: (id: string) => (id === connection.id ? connection : undefined),
        enableConnection: async (id: string) => { calls.push(`enable:${id}`); },
        disableConnection: async (id: string) => { calls.push(`disable:${id}`); },
      };
      const backend = createAdaptiveBackend({ workspaceRoot: root });
      const server = await startUI(undefined, {
        port: 0,
        backends: [backend],
        activeBackendId: 'adaptive',
        connections: manager,
      });
      try {
        const { ws, frames, waitFor } = await connect(server.address().port);
        ws.send(JSON.stringify({ type: 'connections.list' }));
        await waitFor(() => frames.some((f) => f.type === 'connections.listed'), 'connections.listed');
        let listed = frames.find((f) => f.type === 'connections.listed') as
          | { connections: { id: string; state: string; messageCount: number }[]; channels: { id: string; enabled: boolean }[] }
          | undefined;
        expect(listed?.connections[0]).toMatchObject({ id: 'cli', state: 'disconnected', messageCount: 3 });
        expect(listed?.channels[0]).toMatchObject({ id: 'channels/echo', enabled: true });

        ws.send(JSON.stringify({ type: 'transport.status' }));
        await waitFor(() => frames.some((f) => f.type === 'transport.statusListed'), 'transport.statusListed');
        const transport = frames.find((f) => f.type === 'transport.statusListed') as
          | { status: { channels: { id: string; availability: { available: boolean; reason?: string } }[] } }
          | undefined;
        const cliChannel = transport?.status.channels.find((c) => c.id === 'transport.cli');
        expect(cliChannel?.availability.available).toBe(false);
        expect(cliChannel?.availability.reason).toContain('cli (disconnected)');

        ws.send(JSON.stringify({ type: 'connections.configure', id: 'cli', enabled: true }));
        await waitFor(() => calls.includes('enable:cli'), 'enable:cli');
        ws.send(JSON.stringify({ type: 'connections.configure', id: 'channels/echo', enabled: false }));
        await waitFor(() => {
          const last = frames.filter((f) => f.type === 'connections.listed').at(-1) as typeof listed;
          return last?.channels[0]?.enabled === false;
        }, 'channels/echo disabled');
        listed = frames.filter((f) => f.type === 'connections.listed').at(-1) as typeof listed;
        expect(listed?.channels[0]?.enabled).toBe(false);
        expect(calls).toEqual(['enable:cli']);
        ws.close();
      } finally {
        await server.close();
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 30000);

  it('syncs adaptive config.set into config.schema without a NAR engine', async () => {
    const backend = createAdaptiveBackend();
    const server = await startUI(undefined, {
      port: 0,
      backends: [backend],
      activeBackendId: 'adaptive',
    });
    try {
      const { ws, frames, waitFor } = await connect(server.address().port);
      const initial = frames.find((f) => f.type === 'config.schema') as
        | { data: Record<string, { value: unknown }> }
        | undefined;
      expect(initial?.data['adaptive.memory.maxChars']?.value).toBe(3000);

      ws.send(JSON.stringify({ type: 'config.set', key: 'adaptive.memory.maxChars', value: 512 }));
      await waitFor(() =>
        frames.some((f) =>
          f.type === 'config.schema' &&
          (f.data as Record<string, { value: unknown }> | undefined)?.['adaptive.memory.maxChars']?.value === 512
        )
      );
      ws.send(JSON.stringify({ type: 'config.set', key: 'adaptive.memory.maxChars', value: -1 }));
      await waitFor(() => frames.some((f) => f.type === 'server.error' && f.code === 'invalid_message'));
      ws.close();
    } finally {
      await server.close();
    }
  }, 20000);
});
