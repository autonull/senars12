import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAgent } from '@senars/agent/index';
import { createMockLMService } from '@senars/lm';
import { MettaEngine } from '@senars/metta/index';
import { EpisodicMemory } from '@senars/memory/EpisodicMemory';
import type { NAR } from '@senars/nar';
import { createTestNAR } from '@senars/nar';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const scriptedLM = createMockLMService({
  available: true,
  generateTextFn: async (prompt: string) => {
    if (prompt.toLowerCase().includes('hello')) return 'Hi there!';
    return 'Mock response.';
  },
});

function makeEpisodicMemory(): { ep: EpisodicMemory; basePath: string } {
  const basePath = mkdtempSync(join(tmpdir(), 'episodic-'));
  return {
    ep: new EpisodicMemory({ enabled: true, basePath, retentionDays: 1, maxEntriesPerFile: 100 }),
    basePath,
  };
}

async function collectChat(
  agent: Awaited<ReturnType<typeof createAgent>>,
  input: string
): Promise<string> {
  let result = '';
  for await (const evt of agent.chat(input)) {
    if (evt.kind === 'text-delta' && evt.text) result += evt.text;
  }
  return result;
}

describe('Agent (v6 harness)', () => {
  let nar: NAR;
  const created: Awaited<ReturnType<typeof createAgent>>[] = [];

  beforeEach(() => {
    nar = createTestNAR({ maxConcepts: 20 });
  });

  afterEach(async () => {
    while (created.length) await created.pop()?.stop();
  });

  // ── Parse gate ──────────────────────────────────────────

  it('feeds Narsese belief directly to NAR without LM', async () => {
    const { ep, basePath } = makeEpisodicMemory();
    const agent = await createAgent({ nar, episodicMemory: ep });
    created.push(agent);
    const text = await collectChat(agent, '(cat-->animal).');
    // N13-S2: a bare statement echoes no derivation — the admitted input is
    // stored as a belief, not verbalized back as a conclusion.
    expect(text).toContain('No grounded derivations available.');
    expect(nar.getBeliefs().length).toBeGreaterThan(0);
    rmSync(basePath, { recursive: true, force: true });
  });

  it('parses goal (!) correctly', async () => {
    const { ep, basePath } = makeEpisodicMemory();
    const agent = await createAgent({ nar, episodicMemory: ep });
    created.push(agent);
    const text = await collectChat(agent, '(call_mom)!');
    // N13-S2: the goal term itself is not echoed as a derivation.
    expect(text).toContain('No grounded derivations available.');
    expect(nar.getGoals().length).toBeGreaterThan(0);
    rmSync(basePath, { recursive: true, force: true });
  });

  it('parses question (?) and checks existing beliefs', async () => {
    const { ep, basePath } = makeEpisodicMemory();
    const agent = await createAgent({ nar, episodicMemory: ep });
    created.push(agent);
    await nar.input('(cat-->animal).');
    const text = await collectChat(agent, '(cat-->?)?');
    expect(text).toMatch(/cat/);
    rmSync(basePath, { recursive: true, force: true });
  });

  it('rejects invalid Narsese and falls back to LM', async () => {
    const { ep, basePath } = makeEpisodicMemory();
    const agent = await createAgent({ nar, lmService: scriptedLM, episodicMemory: ep });
    created.push(agent);
    const text = await collectChat(agent, 'hello world');
    expect(text).toBe('Hi there!');
    rmSync(basePath, { recursive: true, force: true });
  });

  // ── recall ──────────────────────────────────────────────

  it('recall() returns empty without episodic memory', async () => {
    const agent = await createAgent({ nar });
    created.push(agent);
    const episodes = await agent.recall();
    expect(episodes).toEqual([]);
  });

  it('recall() searches episodic memory after chat', async () => {
    const { ep, basePath } = makeEpisodicMemory();
    const agent = await createAgent({ nar, lmService: scriptedLM, episodicMemory: ep });
    created.push(agent);
    await collectChat(agent, 'hello there friend');
    await new Promise((r) => setTimeout(r, 50));
    const episodes = await agent.recall('hello');
    expect(episodes.length).toBeGreaterThan(0);
    expect(episodes.some((e) => e.content.includes('hello'))).toBe(true);
    rmSync(basePath, { recursive: true, force: true });
  });

  // ── Throttle ────────────────────────────────────────────

  it('setThrottle() clamps to 0-100', async () => {
    const agent = await createAgent({ nar });
    created.push(agent);
    agent.setThrottle(150);
    expect(agent.getThrottle()).toBe(100);
    agent.setThrottle(-5);
    expect(agent.getThrottle()).toBe(0);
    agent.setThrottle(50);
    expect(agent.getThrottle()).toBe(50);
  });

  it('start() works', async () => {
    const agent = await createAgent({ nar });
    created.push(agent);
    await agent.start();
    await agent.stop();
  });

  it('start()/stop() works without NAR (no-op)', async () => {
    const agent = await createAgent({});
    created.push(agent);
    await agent.start();
    await agent.stop();
  });

  // ── Context ─────────────────────────────────────────────

  it('works without NAR (NL still goes to LM)', async () => {
    const agent = await createAgent({ lmService: scriptedLM });
    created.push(agent);
    const text = await collectChat(agent, 'hello');
    expect(text).toBe('Hi there!');
  });

  // ── Graceful degradation ────────────────────────────────

  it('works without LM (Narsese only)', async () => {
    const agent = await createAgent({ nar });
    created.push(agent);
    await collectChat(agent, '(cat-->mammal).');
    await collectChat(agent, '(mammal-->animal).');
    // N13-S2: the derived transitive conclusion is what comes back.
    const text = await collectChat(agent, '(cat-->animal)?');
    expect(text).toContain('(cat-->animal)');
  });

  it('MeTTa engine in the sweep grounds arithmetic chat without LM (N13-S3)', async () => {
    const agent = await createAgent({ nar });
    created.push(agent);
    const metta = new MettaEngine();
    await metta.initialize();
    agent.registerEngine('metta', metta);
    const text = await collectChat(agent, 'What is 2+2?');
    expect(text).toContain('(+ 2 2) = 4');
  });

  it('MeTTa engine in the sweep grounds word-form arithmetic without LM', async () => {
    const agent = await createAgent({ nar });
    created.push(agent);
    const metta = new MettaEngine();
    await metta.initialize();
    agent.registerEngine('metta', metta);
    expect(await collectChat(agent, 'What is seventeen plus twenty-five?')).toContain(
      '(+ 17 25) = 42'
    );
    expect(await collectChat(agent, 'What is 17 times 25?')).toContain('(* 17 25) = 425');
  });

  it('MeTTa engine in the sweep grounds chained and hundred-form arithmetic without LM', async () => {
    const agent = await createAgent({ nar });
    created.push(agent);
    const metta = new MettaEngine();
    await metta.initialize();
    agent.registerEngine('metta', metta);
    expect(await collectChat(agent, 'What is 2+3*4?')).toContain('(+ 2 (* 3 4)) = 14');
    expect(await collectChat(agent, 'What is seventeen plus twenty-five minus five?')).toContain(
      '(- (+ 17 25) 5) = 37'
    );
    expect(await collectChat(agent, 'What is one hundred twenty-three plus forty-five?')).toContain(
      '(+ 123 45) = 168'
    );
  });

  it('MeTTa engine in the sweep grounds brackets and percent-of without LM', async () => {
    const agent = await createAgent({ nar });
    created.push(agent);
    const metta = new MettaEngine();
    await metta.initialize();
    agent.registerEngine('metta', metta);
    expect(await collectChat(agent, 'What is (2+3)*4?')).toContain('(* (+ 2 3) 4) = 20');
    expect(await collectChat(agent, 'What is 15% of 200?')).toContain(
      '(/ (* 15 200) 100) = 30'
    );
    expect(await collectChat(agent, 'What is 1,000 + 5?')).toContain('(+ 1000 5) = 1005');
  });

  it('works without NAR (LM only)', async () => {
    const agent = await createAgent({ lmService: scriptedLM });
    created.push(agent);
    const text = await collectChat(agent, 'hello');
    expect(text).toBe('Hi there!');
  });

  it('works without episodic memory', async () => {
    const agent = await createAgent({ nar, lmService: scriptedLM });
    created.push(agent);
    const text = await collectChat(agent, 'hello');
    expect(text).toBe('Hi there!');
  });

  // ── believe ─────────────────────────────────────────────

  it('believe() parses Narsese and feeds NAR', async () => {
    const { ep, basePath } = makeEpisodicMemory();
    const agent = await createAgent({ nar, episodicMemory: ep });
    created.push(agent);
    await agent.believe('(cat-->animal).');
    expect(nar.getBeliefs().length).toBeGreaterThan(0);
    rmSync(basePath, { recursive: true, force: true });
  });

  // ── accessors ───────────────────────────────────────────

  it('getNAR() returns the NAR instance', async () => {
    const agent = await createAgent({ nar });
    created.push(agent);
    expect(agent.getNAR()).toBe(nar);
  });

  it('getEpisodicMemory() returns the memory instance', async () => {
    const { ep, basePath } = makeEpisodicMemory();
    const agent = await createAgent({ nar, episodicMemory: ep });
    created.push(agent);
    expect(agent.getEpisodicMemory()).toBe(ep);
    rmSync(basePath, { recursive: true, force: true });
  });
});
