// @vitest-environment node
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MemoryDocs } from '@senars/agent/capabilities';
import { WebSocket } from 'ws';
import { describe, expect, it } from 'vitest';
import { createAdaptiveBackend } from '../../src/server/backends/adaptive';
import { createNarKnowledgeOps } from '../../src/server/backends/nar';
import { startUI } from '../../src/server/index';

const connect = async (port: number) => {
  const ws = new WebSocket(`ws://localhost:${port}`);
  const frames: Record<string, unknown>[] = [];
  ws.on('message', (raw) => frames.push(JSON.parse(raw.toString())));
  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
  });
  const waitFor = (predicate: () => boolean): Promise<void> =>
    new Promise<void>((resolve, reject) => {
      const deadline = setTimeout(() => reject(new Error('timed out waiting for frames')), 10000);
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

describe('P3 memory, context and knowledge frames', () => {
  it('serves memory docs, context preview and knowledge reads over WS', async () => {
    const root = await mkdtemp(join(tmpdir(), 'senars-p3-'));
    try {
      const backend = createAdaptiveBackend({
        workspaceRoot: root,
        memory: new MemoryDocs(root, { maxChars: 100 }),
        knowledge: {
          contradictions: async () => [
            { term: '(robin --> bird)', claims: ['(robin --> bird)', '(--,(robin --> bird))'], reason: 'Negated claim present' },
          ],
          claim: async (term) =>
            term === '(robin --> bird)'
              ? { term, truth: { f: 0.9, c: 0.8 }, evidenceCount: 2, sources: ['input-1'], derivations: [], related: [], contradictions: [] }
              : undefined,
        },
      });
      const server = await startUI(undefined, {
        port: 0,
        backends: [backend],
        activeBackendId: 'adaptive',
      });
      try {
        const { ws, frames, waitFor } = await connect(server.address().port);
        ws.send(JSON.stringify({ type: 'memory.write', path: 'notes/goal.md', content: 'Explore 😀' }));
        await waitFor(() => frames.some((f) => f.type === 'memory.written'));
        expect(frames.find((f) => f.type === 'memory.written')).toMatchObject({
          path: 'notes/goal.md',
          chars: 9,
        });

        ws.send(JSON.stringify({ type: 'memory.read', path: 'notes/goal.md' }));
        await waitFor(() => frames.some((f) => f.type === 'memory.content'));
        expect(frames.find((f) => f.type === 'memory.content')).toMatchObject({ content: 'Explore 😀' });

        ws.send(JSON.stringify({ type: 'context.preview' }));
        await waitFor(() => frames.some((f) => f.type === 'context.previewed'));
        const preview = frames.find((f) => f.type === 'context.previewed') as
          | { sections: { kind: string; content: string }[]; totalChars: number }
          | undefined;
        expect(preview?.sections.map((s) => s.kind)).toEqual(['memory', 'experience']);
        expect(preview?.sections[0]?.content).toContain('Explore 😀');

        ws.send(JSON.stringify({ type: 'knowledge.contradictions' }));
        await waitFor(() => frames.some((f) => f.type === 'knowledge.contradictionsListed'));
        expect(frames.find((f) => f.type === 'knowledge.contradictionsListed')).toMatchObject({
          contradictions: [{ term: '(robin --> bird)' }],
        });

        ws.send(JSON.stringify({ type: 'knowledge.claim', term: '(robin --> bird)' }));
        await waitFor(() => frames.some((f) => f.type === 'knowledge.claimDetail'));
        expect(frames.find((f) => f.type === 'knowledge.claimDetail')).toMatchObject({
          claim: { term: '(robin --> bird)', truth: { f: 0.9, c: 0.8 }, evidenceCount: 2 },
        });

        ws.send(JSON.stringify({ type: 'memory.write', path: '../escape.md', content: 'bad' }));
        await waitFor(() => frames.some((f) => f.type === 'server.error'));
        expect(frames.find((f) => f.type === 'server.error')?.code).toBe('invalid_message');
        ws.close();
      } finally {
        await server.close();
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 20000);

  it('returns typed unavailable errors when capabilities are absent', async () => {
    const server = await startUI(undefined, {
      port: 0,
      backends: [createAdaptiveBackend()],
      activeBackendId: 'adaptive',
    });
    try {
      const { ws, frames, waitFor } = await connect(server.address().port);
      for (const type of ['memory.list', 'context.preview', 'knowledge.contradictions']) {
        ws.send(JSON.stringify({ type }));
      }
      await waitFor(() => frames.filter((f) => f.type === 'server.error').length >= 3);
      expect(frames.filter((f) => f.type === 'server.error').map((f) => f.code)).toEqual([
        'not_available',
        'not_available',
        'not_available',
      ]);
      ws.close();
    } finally {
      await server.close();
    }
  }, 20000);

  it('projects NAR beliefs into claims and contradictions', async () => {
    const nar = () => ({
      getBeliefs: () => [
        { term: { toString: () => '(robin --> bird)' }, truth: { f: 0.9, c: 0.9 } },
        { term: { toString: () => '(--,(robin --> bird))' }, truth: { f: 0.8, c: 0.8 } },
        { term: { toString: () => '(bird --> animal)' }, truth: { f: 0.9, c: 0.9 } },
      ],
      getRevisionHistory: () => [
        { truth: { frequency: 0.9, confidence: 0.9 }, stampId: 'input-1', timestamp: 1, source: 'input' as const },
        { truth: { frequency: 0.9, confidence: 0.9 }, stampId: 'der-1', timestamp: 2, source: 'derivation' as const },
      ],
    });
    const ops = createNarKnowledgeOps(nar);
    expect(await ops.contradictions()).toEqual([
      { term: '(--,(robin --> bird))', claims: ['(--,(robin --> bird))', '(robin --> bird)'], reason: 'Negated claim present' },
    ]);
    expect(await ops.claim('(robin --> bird)')).toMatchObject({
      term: '(robin --> bird)',
      truth: { f: 0.9, c: 0.9 },
      evidenceCount: 2,
      sources: ['input-1'],
      derivations: ['derivation:der-1'],
      contradictions: ['(--,(robin --> bird))'],
    });
    expect(await ops.claim('(unknown --> term)')).toBeUndefined();
  });
});
