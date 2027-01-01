// @vitest-environment node
import { WebSocket } from 'ws';
import { describe, expect, it } from 'vitest';
import { createAdaptiveBackend } from '../../src/server/backends/adaptive';
import { createNarKnowledgeOps } from '../../src/server/backends/nar';
import {
  createMettaBrowse,
  createNotebookArtifacts,
  createShareLinks,
} from '../../src/server/knowledge-artifacts';
import { createKnowledgeCuration } from '../../src/server/knowledge-curation';
import { startUI } from '../../src/server/index';
import type { NarLike } from '../../src/server/server-utils';

const fakeNar = (): NarLike & { beliefs: Map<string, { f: number; c: number }> } => {
  const beliefs = new Map<string, { f: number; c: number }>([
    ['(robin --> bird)', { f: 0.9, c: 0.9 }],
    ['(bird --> animal)', { f: 0.8, c: 0.8 }],
  ]);
  return {
    beliefs,
    getBeliefs: () => [...beliefs.entries()].map(([term, truth]) => ({ term: { toString: () => term }, truth })),
    believe: async (term, truth) => { beliefs.set(term, truth); },
    revise: async (term, truth) => { beliefs.set(term, truth); },
    retract: (term) => beliefs.delete(term),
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
  const frames: Record<string, any>[] = [];
  ws.on('message', (raw) => frames.push(JSON.parse(raw.toString())));
  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
  });
  return { ws, frames };
};

describe('P6 MeTTa browse, notebook export/share and NAR curation wiring', () => {
  it('browses and evaluates MeTTa expressions over NAR beliefs', async () => {
    const nar = fakeNar();
    const metta = createMettaBrowse(() => nar);
    const all = await metta('');
    expect(all.atoms).toEqual(['(bird --> animal)', '(robin --> bird)']);
    expect(all.mode).toBe('auto');
    expect(all.format).toBe('list');
    expect(all.space).toBe('nar-beliefs');
    expect((await metta('robin')).atoms).toEqual(['(robin --> bird)']);
    expect((await metta('robin')).format).toBe('list');
    expect((await metta('(+ 2 3)')).result).toBe('5');
    expect((await metta('(+ 2 3)')).format).toBe('eval');
    expect((await metta('(invalid')).error).toBeTruthy();
    expect((await metta('(invalid')).format).toBe('error');
    const forcedFilter = await metta('(+ 2 3)', { mode: 'filter' });
    expect(forcedFilter.format).toBe('list');
    expect(forcedFilter.atoms).toEqual([]);
    const badSpace = await metta('robin', { space: 'unknown-space' });
    expect(badSpace.format).toBe('error');
    expect(badSpace.space).toBe('unknown-space');
    expect(badSpace.error).toContain('Unknown MeTTa space');
  });

  it('exports notebook briefs in markdown, mermaid and narsese and creates share links', async () => {
    const nar = fakeNar();
    const curation = createKnowledgeCuration(() => nar);
    const ops = createNarKnowledgeOps(() => nar, curation);
    await curation.act('(robin --> bird)', 'revise', { frequency: 0.95, confidence: 0.9 });

    const artifacts = createNotebookArtifacts(() => nar, () => curation.audit());
    expect((await ops.audit?.())?.length).toBe(1);
    expect((await artifacts.list())[0]).toMatchObject({ id: 'notebook-brief', format: 'markdown' });
    expect((await artifacts.read('notebook-brief'))?.content).toContain('(robin --> bird)');
    expect((await artifacts.export('markdown')).content).toContain('## Curation audit');
    expect((await artifacts.export('mermaid')).content).toContain('graph LR');
    expect((await artifacts.export('narsese')).content).toContain('(robin --> bird). %0.95;0.90%');

    const share = createShareLinks();
    const created = await share.create({ title: 'Brief', focus: '(robin --> bird)' });
    expect(created.url).toContain('focus=');
    expect(created.id).toMatch(/^share-/);
  });

  it('serves artifacts.*, share.create and knowledge.metta.query over WS', async () => {
    const nar = fakeNar();
    const curation = createKnowledgeCuration(() => nar);
    const backend = createAdaptiveBackend({
      knowledge: {
        ...createNarKnowledgeOps(() => nar, curation),
        metta: createMettaBrowse(() => nar),
      },
      artifacts: createNotebookArtifacts(() => nar, () => curation.audit()),
      share: createShareLinks(),
    });
    const server = await startUI(undefined, { port: 0, backends: [backend], activeBackendId: 'adaptive' });
    try {
      const { ws, frames } = await connect(server.address().port);
      ws.send(JSON.stringify({ type: 'artifacts.list' }));
      ws.send(JSON.stringify({ type: 'artifacts.read', id: 'notebook-brief' }));
      ws.send(JSON.stringify({ type: 'artifacts.export', format: 'narsese' }));
      ws.send(JSON.stringify({ type: 'share.create', title: 'Brief', focus: '(robin --> bird)' }));
      ws.send(JSON.stringify({ type: 'knowledge.metta.query', query: '(+ 2 3)' }));
      await waitFor(() =>
        ['artifacts.listed', 'artifacts.content', 'artifacts.exported', 'share.created', 'knowledge.mettaResult']
          .every((type) => frames.some((f) => f.type === type))
      );
      expect(frames.find((f) => f.type === 'artifacts.exported')?.content).toContain('(robin --> bird).');
      expect(frames.find((f) => f.type === 'share.created')?.url).toContain('focus=');
      expect(frames.find((f) => f.type === 'knowledge.mettaResult')?.result).toBe('5');
      ws.close();
    } finally {
      await server.close();
    }
  });
});
