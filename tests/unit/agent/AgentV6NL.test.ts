import { createAgent } from '@senars/agent';
import { createMockLMService } from '@senars/lm';
import { EpisodicMemory } from '@senars/memory/EpisodicMemory';
import type { NAR } from '@senars/nar';
import { createTestNAR } from '@senars/nar';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

function makeEpisodicMemory(): { ep: EpisodicMemory; basePath: string } {
  const basePath = mkdtempSync(join(tmpdir(), 'episodic-nl-'));
  return {
    ep: new EpisodicMemory({ enabled: true, basePath, retentionDays: 1, maxEntriesPerFile: 1000 }),
    basePath,
  };
}

describe('Agent v6 — NL integration (real ModelRunner loop)', () => {
  let nar: NAR;
  let ep: EpisodicMemory;
  let basePath: string;

  beforeEach(() => {
    nar = createTestNAR({ maxConcepts: 50 });
    const mem = makeEpisodicMemory();
    ep = mem.ep;
    basePath = mem.basePath;
  });

  afterEach(() => {
    rmSync(basePath, { recursive: true, force: true });
  });

  it('NL chat → no tool needed → LM replies directly (parse gate path is Narsese-only)', async () => {
    const lm = createMockLMService({
      generateTextFn: async () => 'Hello! How can I help you today?',
    });
    const agent = await createAgent({ nar, lmService: lm, episodicMemory: ep });
    let reply = '';
    for await (const evt of agent.chat('Hello there')) {
      if (evt.kind === 'text-delta' && evt.text) reply += evt.text;
    }
    expect(reply).toContain('Hello');
  });

  it('NL chat with empty LM response still logs to episodic memory', async () => {
    const lm = createMockLMService({ generateTextFn: async () => '' });
    const agent = await createAgent({ nar, lmService: lm, episodicMemory: ep });
    for await (const _evt of agent.chat('Hello there')) {
      void _evt;
    }
    const episodes = await ep.getEpisodes({ limit: 10 });
    expect(episodes.length).toBeGreaterThan(0);
    // N13-S5: empty LM with no derivations logs the explicit ungrounded label, not a stimulus echo.
    const logged = episodes.map((e) => e.content ?? JSON.stringify(e)).join('\n');
    expect(logged).toContain('No grounded derivations available.');
  });
});
