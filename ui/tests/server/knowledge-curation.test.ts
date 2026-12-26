// @vitest-environment node
import { WebSocket } from 'ws';
import { describe, expect, it } from 'vitest';
import { createAdaptiveBackend } from '../../src/server/backends/adaptive';
import { createKnowledgeCuration } from '../../src/server/knowledge-curation';
import { startUI } from '../../src/server/index';
import type { NarLike } from '../../src/server/server-utils';

const fakeNar = (): NarLike & { beliefs: Map<string, { f: number; c: number }>; questions: string[] } => {
  const beliefs = new Map<string, { f: number; c: number }>([['(bird --> animal)', { f: 0.7, c: 0.8 }]]);
  const questions: string[] = [];
  return {
    beliefs,
    questions,
    getBeliefs: () => [...beliefs.entries()].map(([term, truth]) => ({ term: { toString: () => term }, truth })),
    believe: async (term, truth) => { beliefs.set(term, truth); },
    revise: async (term, truth) => { beliefs.set(term, truth); },
    retract: (term) => beliefs.delete(term),
    question: async (term) => { questions.push(term); },
  };
};

const waitFor = async (predicate: () => boolean, timeoutMs = 5000): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('timed out waiting for condition');
    await new Promise((r) => setTimeout(r, 10));
  }
};

const connect = async (port: number) => {
  const ws = new WebSocket(`ws://localhost:${port}`);
  const frames: Record<string, unknown>[] = [];
  ws.on('message', (raw) => frames.push(JSON.parse(raw.toString())));
  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
  });
  return { ws, frames };
};

describe('P6 knowledge curation actions, audit and undo', () => {
  it('audits ask/revise/retract/promote and restores prior truth on undo', async () => {
    const nar = fakeNar();
    const curation = createKnowledgeCuration(() => nar);
    const ask = await curation.act('(bird --> animal)', 'ask');
    expect(ask).toMatchObject({ action: 'ask', ok: true, undoable: false });
    expect(nar.questions).toEqual(['(bird --> animal)']);

    const revise = await curation.act('(bird --> animal)', 'revise', { frequency: 0.2, confidence: 0.9 });
    expect(revise).toMatchObject({ action: 'revise', ok: true, undoable: true });
    expect(nar.beliefs.get('(bird --> animal)')).toEqual({ f: 0.2, c: 0.9 });
    expect(await curation.undo(revise.id)).toEqual({ ok: true });
    expect(nar.beliefs.get('(bird --> animal)')).toEqual({ f: 0.7, c: 0.8 });
    expect((await curation.audit()).find((e) => e.id === revise.id)?.undone).toBe(true);

    const retract = await curation.act('(bird --> animal)', 'retract');
    expect(retract).toMatchObject({ ok: true, undoable: true });
    expect(nar.beliefs.has('(bird --> animal)')).toBe(false);
    expect(await curation.undo(retract.id)).toEqual({ ok: true });
    expect(nar.beliefs.get('(bird --> animal)')).toEqual({ f: 0.7, c: 0.8 });

    const promote = await curation.act('(bird --> animal)', 'promote');
    expect(promote).toMatchObject({ ok: true, undoable: true });
    expect(nar.beliefs.get('(bird --> animal)')).toEqual({ f: 1, c: 0.9 });
    expect(await curation.undo(ask.id)).toMatchObject({ ok: false });

    expect(await curation.redo(retract.id)).toEqual({ ok: true });
    expect(nar.beliefs.has('(bird --> animal)')).toBe(false);
    expect((await curation.audit()).find((e) => e.id === retract.id)?.undone).toBe(false);
    expect(await curation.redo(retract.id)).toMatchObject({ ok: false });
  });

  it('serves knowledge.act/audit/undo and guards missing knowledge capability over WS', async () => {
    const nar = fakeNar();
    const curation = createKnowledgeCuration(() => nar);
    const backend = createAdaptiveBackend({
      knowledge: {
        contradictions: async () => [],
        claim: async (term) => ({ term, truth: nar.beliefs.get(term), evidenceCount: 1 }),
        act: (term, action, params) => curation.act(term, action, params),
        audit: () => curation.audit(),
        undo: (id) => curation.undo(id),
        redo: (id) => curation.redo(id),
      },
    });
    const server = await startUI(undefined, { port: 0, backends: [backend], activeBackendId: 'adaptive' });
    try {
      const { ws, frames } = await connect(server.address().port);
      ws.send(JSON.stringify({ type: 'knowledge.act', term: '(bird --> animal)', action: 'retract' }));
      await waitFor(() => frames.some((f) => f.type === 'knowledge.acted'));
      const acted = frames.find((f) => f.type === 'knowledge.acted') as { entry: { id: string } };
      expect(acted.entry.id).toBeTruthy();
      expect(frames.some((f) => f.type === 'knowledge.audited')).toBe(true);
      expect(frames.some((f) => f.type === 'knowledge.claimDetail')).toBe(true);

      ws.send(JSON.stringify({ type: 'knowledge.undo', id: acted.entry.id }));
      await waitFor(() => frames.some((f) => f.type === 'knowledge.undone' && f.ok === true));
      expect(nar.beliefs.get('(bird --> animal)')).toEqual({ f: 0.7, c: 0.8 });

      ws.send(JSON.stringify({ type: 'knowledge.redo', id: acted.entry.id }));
      await waitFor(() => frames.some((f) => f.type === 'knowledge.redone' && f.ok === true));
      expect(nar.beliefs.has('(bird --> animal)')).toBe(false);
      ws.close();
    } finally {
      await server.close();
    }

    const bare = await startUI(undefined, {
      port: 0,
      backends: [createAdaptiveBackend()],
      activeBackendId: 'adaptive',
    });
    try {
      const { ws, frames } = await connect(bare.address().port);
      ws.send(JSON.stringify({ type: 'knowledge.act', term: '(a --> b)', action: 'retract' }));
      ws.send(JSON.stringify({ type: 'knowledge.audit' }));
      ws.send(JSON.stringify({ type: 'knowledge.undo', id: 'cur-1' }));
      ws.send(JSON.stringify({ type: 'knowledge.redo', id: 'cur-1' }));
      await waitFor(() => frames.filter((f) => f.type === 'server.error').length >= 4);
      expect(frames.filter((f) => f.type === 'server.error').every((f) => f.code === 'not_available')).toBe(true);
      ws.close();
    } finally {
      await bare.close();
    }
  }, 20000);
});
