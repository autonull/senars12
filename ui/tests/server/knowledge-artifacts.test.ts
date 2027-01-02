// @vitest-environment node
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { describe, expect, it } from 'vitest';
import { createAdaptiveBackend } from '../../src/server/backends/adaptive';
import { createNarBackend, createNarKnowledgeOps } from '../../src/server/backends/nar';
import {
  createMettaBrowse,
  createMettaSession,
  createMettaStatus,
  createNotebookArtifacts,
  createShareLinks,
  MAX_METTA_ATOMS,
} from '../../src/server/knowledge-artifacts';
import { createFileMettaRuleStore, mettaRulesFile } from '../../src/server/knowledge-metta-store';
import { createServerProtocolCatalog } from '../../src/server/protocol-server';
import { PROTOCOL_SPECS } from '../../src/client/core/protocol-defs';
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

  it('stores MeTTa definitions and evaluates rewrite traces over them', async () => {
    const nar = fakeNar();
    const metta = createMettaBrowse(() => nar);

    const defineBase = await metta('(= (add $x 0) $x)', { mode: 'define' });
    expect(defineBase.format).toBe('define');
    expect(defineBase.result).toContain('Defined (add $x 0) -> $x');
    const defineStep = await metta('(= (add $x (succ $y)) (succ (add $x $y)))', {
      mode: 'define',
    });
    expect(defineStep.format).toBe('define');

    const invalid = await metta('(= broken)', { mode: 'define' });
    expect(invalid.format).toBe('error');
    expect(invalid.error).toContain('Definition must be');

    const rewritten = await metta('(add (succ 0) (succ 0))', { mode: 'eval' });
    expect(rewritten.result).toBe('(succ (succ 0))');
    expect(rewritten.format).toBe('eval');
    expect(rewritten.trace?.length).toBeGreaterThan(0);
    expect(rewritten.trace?.[0]).toContain('(add (succ 0) (succ 0))');
  });

  it('shares definitions between status and browse, and resets them', async () => {
    const nar = fakeNar();
    const session = createMettaSession(() => nar);
    await session.browse('(= (add $x 0) $x)', { mode: 'define' });
    expect((await session.status()).rules).toEqual(['(= (add $x 0) $x)']);

    const reset = await session.browse('', { mode: 'reset' });
    expect(reset.format).toBe('reset');
    expect(reset.result).toContain('Cleared');
    expect((await session.status()).rules).toEqual([]);
  });

  it('persists MeTTa definitions across sessions and clears stored rules on reset', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'senars-metta-rules-'));
    try {
      const nar = fakeNar();
      const store = () => createFileMettaRuleStore(mettaRulesFile(dir));
      const first = createMettaSession(() => nar, { ruleStore: store() });
      await first.browse('(= (add $x 0) $x)', { mode: 'define' });
      await first.browse('(= (add $x (succ $y)) (succ (add $x $y)))', { mode: 'define' });

      const second = createMettaSession(() => nar, { ruleStore: store() });
      expect((await second.status()).rules).toEqual([
        '(= (add $x 0) $x)',
        '(= (add $x (succ $y)) (succ (add $x $y)))',
      ]);
      expect((await second.browse('(add (succ 0) (succ 0))', { mode: 'eval' })).result).toBe(
        '(succ (succ 0))'
      );

      await second.browse('', { mode: 'reset' });
      const third = createMettaSession(() => nar, { ruleStore: store() });
      expect((await third.status()).rules).toEqual([]);
      expect(JSON.parse(await readFile(mettaRulesFile(dir), 'utf8'))).toEqual({
        version: 1,
        rules: [],
      });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('shares one knowledge runtime per NAR backend and wires workspace rule persistence', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'senars-nar-metta-'));
    try {
      const agent = {
        capabilities: () => ({ supports: {} }),
        on: () => () => undefined,
      } as unknown as Parameters<typeof createNarBackend>[0];
      const nar = fakeNar();
      const backend = createNarBackend(agent, () => nar, { workspaceRoot: dir });
      expect(backend.knowledge?.()).toBe(backend.knowledge?.());

      await backend.knowledge?.().metta?.('(= (double $x) (add $x $x))', { mode: 'define' });
      expect((await backend.knowledge?.().mettaStatus?.())?.rules).toEqual(['(= (double $x) (add $x $x))']);

      const restarted = createNarBackend(agent, () => nar, { workspaceRoot: dir });
      expect((await restarted.knowledge?.().mettaStatus?.())?.rules).toEqual([
        '(= (double $x) (add $x $x))',
      ]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('inspects MeTTa engine health, spaces and operation availability honestly', async () => {
    const nar = fakeNar();
    const inspect = createMettaStatus(() => nar);
    const status = await inspect();
    expect(status.availability.available).toBe(true);
    expect(status.engine).toMatchObject({ id: 'engine.metta', status: 'available' });
    expect(status.spaces).toEqual([
      {
        id: 'nar-beliefs',
        source: 'nar-beliefs',
        atomCount: 2,
        availability: { available: true },
      },
    ]);
    const ops = Object.fromEntries(status.operations.map((op) => [op.id, op]));
    expect(ops['filter']?.availability.available).toBe(true);
    expect(ops['eval']?.availability.available).toBe(true);
    expect(ops['define']?.availability.available).toBe(true);
    expect(ops['rewrite']?.availability.available).toBe(true);
    expect(ops['rewrite']?.stateless).toBe(true);
    expect(status.maxAtoms).toBe(MAX_METTA_ATOMS);

    const absent = await createMettaStatus(() => undefined)();
    expect(absent.spaces[0]?.availability).toMatchObject({
      available: false,
      reason: expect.stringContaining('No NAR runtime'),
    });
  });

  it('registers MeTTa status frames with directions and handlers', () => {
    const catalog = createServerProtocolCatalog();
    expect(PROTOCOL_SPECS['knowledge.metta.status']?.direction).toBe('toServer');
    expect(catalog.get('knowledge.metta.status' as never)?.handleServer).toBeTypeOf('function');
    expect(PROTOCOL_SPECS['knowledge.mettaStatus']?.direction).toBe('toClient');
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
      ws.send(JSON.stringify({ type: 'knowledge.metta.status' }));
      await waitFor(() =>
        [
          'artifacts.listed',
          'artifacts.content',
          'artifacts.exported',
          'share.created',
          'knowledge.mettaResult',
          'knowledge.mettaStatus',
        ].every((type) => frames.some((f) => f.type === type))
      );
      expect(frames.find((f) => f.type === 'artifacts.exported')?.content).toContain('(robin --> bird).');
      expect(frames.find((f) => f.type === 'share.created')?.url).toContain('focus=');
      expect(frames.find((f) => f.type === 'knowledge.mettaResult')?.result).toBe('5');
      expect(frames.find((f) => f.type === 'knowledge.mettaResult')?.trace?.[0]).toContain(
        '(+ 2 3) -> 5'
      );
      const mettaStatus = frames.find((f) => f.type === 'knowledge.mettaStatus')?.status;
      expect(mettaStatus?.engine?.status).toBe('available');
      expect(mettaStatus?.spaces?.[0]?.atomCount).toBe(2);
      ws.close();
    } finally {
      await server.close();
    }
  });

  it('reports unavailable MeTTa inspection for backends without status support', async () => {
    const backend = createAdaptiveBackend({
      knowledge: {
        contradictions: async () => [],
        claim: async () => undefined,
        metta: async () => ({ query: '', atoms: [] }),
      },
    });
    const server = await startUI(undefined, { port: 0, backends: [backend], activeBackendId: 'adaptive' });
    try {
      const { ws, frames } = await connect(server.address().port);
      ws.send(JSON.stringify({ type: 'knowledge.metta.status' }));
      await waitFor(() => frames.some((f) => f.type === 'knowledge.mettaStatus'));
      const status = frames.find((f) => f.type === 'knowledge.mettaStatus')?.status;
      expect(status?.availability.available).toBe(false);
      expect(status?.availability.reason).toContain('unavailable for the active backend');
      ws.close();
    } finally {
      await server.close();
    }
  });
});
