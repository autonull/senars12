import type { CognitiveEvent } from '@senars/agent';
import {
  contentTokensOf,
  egressMissingTokenBudget,
  narrationEntailedBySupport,
  runCycle,
  runCycleStream,
  verbalizeToolEvidence,
} from '@senars/agent/phases';
import { storedEpisodesForQuery } from '@senars/agent/recall';
import type { CycleHost } from '@senars/budget';
import { describe, expect, it, vi } from 'vitest';

function makeHost(overrides: Partial<CycleHost> = {}): CycleHost & {
  emitted: CognitiveEvent[];
  appended: unknown[];
  consolidatedIds: string[];
} {
  const emitted: CognitiveEvent[] = [];
  const appended: unknown[] = [];
  const consolidatedIds: string[] = [];
  const host = {
    log: {
      append: vi.fn(async (e: Omit<CognitiveEvent, 'id' | 'timestamp'>) => ({
        ...e,
        id: 'x',
        timestamp: 0,
      })),
    },
    memory: {
      recent: vi.fn(() => []),
      queryEpisodic: vi.fn(async () => []),
      querySemantic: vi.fn(async () => []),
      append: (entry: unknown) => appended.push(entry),
      consolidate: vi.fn(async (id: string) => consolidatedIds.push(id)),
    },
    engines: new Map(),
    policy: { checkCommand: vi.fn(() => ({ allowed: true })) },
    motor: { execute: vi.fn(async () => ({ success: true, content: null })) },
    emit: (e: CognitiveEvent) => emitted.push(e),
    getLastResponse: () => '',
    setLastResponse: () => {},
    emitted,
    appended,
    consolidatedIds,
    ...overrides,
  } as unknown as CycleHost & {
    emitted: CognitiveEvent[];
    appended: unknown[];
    consolidatedIds: string[];
  };
  return host;
}

const stimulus = {
  id: 's1',
  correlationId: 'c1',
  text: 'hello',
  source: 'chat',
  timestamp: Date.now(),
};

describe('Agent cycle phases (extracted)', () => {
  it('perceive emits an input.user cognitive event', async () => {
    const host = makeHost();
    await runCycle(host, stimulus);
    const types = host.emitted.map((e) => e.type);
    expect(types).toContain('input.user');
  });

  it('recall queries working, episodic and semantic memory', async () => {
    const host = makeHost();
    await runCycle(host, stimulus);
    expect(host.memory.recent).toHaveBeenCalledWith(50);
    expect(host.memory.queryEpisodic).toHaveBeenCalled();
    expect(host.memory.querySemantic).toHaveBeenCalledWith('hello');
  });

  it('reason delegates to every registered engine', async () => {
    const reason = vi.fn(async () => []);
    const host = makeHost({
      engines: new Map([['nar', { reason } as never]]),
    });
    await runCycle(host, stimulus);
    expect(reason).toHaveBeenCalled();
  });

  it('narrate falls back to appending derivations when no cortex present', async () => {
    const reason = vi.fn(async () => [
      { term: 'derived', truth: { frequency: 1, confidence: 0.9 }, stamp: {} },
    ]);
    const host = makeHost({ engines: new Map([['nar', { reason } as never]]) });
    await runCycle(host, stimulus);
    const derivationAppends = host.appended.filter(
      (e) => typeof e === 'object' && e !== null && (e as { type?: string }).type === 'derivation'
    );
    expect(derivationAppends.length).toBeGreaterThanOrEqual(1);
  });

  it('act parses commands and executes allowed tools, respecting policy', async () => {
    const execute = vi.fn(async () => ({ success: true, content: null }));
    const checkCommand = vi.fn((cmd: string) =>
      cmd === 'forbidden' ? { allowed: false, reason: 'nope' } : { allowed: true }
    );
    const host = makeHost({
      cortex: { synthesize: vi.fn(async () => ({ text: 'allowed' })) } as never,
      motor: { execute } as never,
      policy: { checkCommand } as never,
      commandParser: () => [
        { command: 'send', args: ['hi'], raw: 'send hi' },
        { command: 'allowed', args: [], raw: 'allowed' },
        { command: 'forbidden', args: [], raw: 'forbidden' },
      ],
    });
    await runCycle(host, stimulus);
    expect(execute).toHaveBeenCalledWith('allowed', expect.any(Object), { chainId: 'c1' });
    expect(checkCommand).toHaveBeenCalledWith('forbidden');
  });

  it('egress rejection streams the grounded fallback after the bracket note', async () => {
    const host = makeHost({
      engines: new Map([
        [
          'nar',
          {
            reason: vi.fn(async () => [
              { term: 'derived', truth: { frequency: 1, confidence: 0.9 }, stamp: {} },
            ]),
          } as never,
        ],
      ]),
      cortex: {
        synthesizeStream: async function* () {
          yield { kind: 'text-delta', text: 'ungrounded narration' };
        },
      } as never,
      groundednessGate: vi.fn(async () => ({ grounded: false, score: 0.42 })) as never,
    });
    const streamed: string[] = [];
    for await (const evt of runCycleStream(host, stimulus)) {
      if (evt.kind === 'text-delta' && evt.text) streamed.push(evt.text);
    }
    const text = streamed.join('');
    expect(text).toContain('ungrounded narration');
    expect(text).toContain(
      '[egress gate rejected narration (score 0.42) — falling back to grounded verbalization]'
    );
    expect(text).toContain('Derivations: derived');
  });

  it('egress gate receives cycle support (tool results + derivations) as third argument', async () => {
    const gate = vi.fn(async () => ({ grounded: true, score: 0.9 }));
    const host = makeHost({
      engines: new Map([
        [
          'nar',
          {
            reason: vi.fn(async () => [
              { term: '(paris --> france)', truth: { frequency: 1, confidence: 0.9 }, stamp: {} },
            ]),
          } as never,
        ],
      ]),
      cortex: {
        synthesizeStream: async function* () {
          yield {
            kind: 'tool-result',
            toolName: 'search',
            toolResult: 'Paris is the capital of France',
          };
          yield { kind: 'text-delta', text: 'The capital of France is Paris.' };
        },
      } as never,
      groundednessGate: gate as never,
    });
    for await (const _evt of runCycleStream(host, stimulus)) {
      // drain
    }
    expect(gate).toHaveBeenCalledTimes(1);
    const support = String((gate.mock.calls[0] as unknown[])[2] ?? '');
    expect(support).toContain('Paris is the capital of France');
    expect(support).toContain('(paris --> france)');
  });

  it('support-entailment overrides a rejecting gate when narration claims are all in support', async () => {
    const host = makeHost({
      cortex: {
        synthesizeStream: async function* () {
          yield {
            kind: 'tool-result',
            toolName: 'search',
            toolResult: 'Paris is the capital and most populous city of France',
          };
          yield { kind: 'text-delta', text: 'The capital of France is Paris.' };
        },
      } as never,
      groundednessGate: vi.fn(async () => ({ grounded: false, score: 0.4 })) as never,
    });
    const streamed: string[] = [];
    for await (const evt of runCycleStream(host, stimulus)) {
      if (evt.kind === 'text-delta' && evt.text) streamed.push(evt.text);
    }
    const text = streamed.join('');
    expect(text).toContain('The capital of France is Paris.');
    expect(text).not.toContain('egress gate rejected narration');
    expect(text).not.toContain('No grounded derivations available.');
  });

  it('tool evidence past 500 chars still counts as support (model consumed up to 8000)', async () => {
    // S102 live shape: bing results in hand, but the answering token sat
    // past the old 500-char evidence slice → correct tool-backed
    // narration fell back to "No grounded derivations available."
    const padded = `${'x'.repeat(700)} krone norway currency unit`;
    const host = makeHost({
      cortex: {
        synthesizeStream: async function* () {
          yield { kind: 'tool-result', toolName: 'search', toolResult: padded };
          yield { kind: 'text-delta', text: 'The krone is Norway currency unit.' };
        },
      } as never,
      groundednessGate: vi.fn(async () => ({ grounded: false, score: 0.4 })) as never,
    });
    const streamed: string[] = [];
    for await (const evt of runCycleStream(host, stimulus)) {
      if (evt.kind === 'text-delta' && evt.text) streamed.push(evt.text);
    }
    const text = streamed.join('');
    expect(text).toContain('The krone is Norway currency unit.');
    expect(text).not.toContain('No grounded derivations available.');
  });

  it('recalled episodic context counts as support for entailment', async () => {
    const host = makeHost({
      cortex: {
        synthesizeStream: async function* () {
          yield { kind: 'text-delta', text: 'Your favourite colour is teal.' };
        },
      } as never,
      groundednessGate: vi.fn(async () => ({ grounded: false, score: 0.7 })) as never,
    });
    // Premise turn's episodic record, as recall() returns it on the next turn.
    (host.memory as never as { queryEpisodic: unknown }).queryEpisodic = vi.fn(async () => [
      {
        id: 'e1',
        type: 'input.user',
        payload: { text: 'My favourite colour is teal.', source: 'bot' },
        timestamp: 0,
        correlationId: 'c0',
      },
    ]);
    const streamed: string[] = [];
    for await (const evt of runCycleStream(host, stimulus)) {
      if (evt.kind === 'text-delta' && evt.text) streamed.push(evt.text);
    }
    const text = streamed.join('');
    expect(text).toContain('Your favourite colour is teal.');
    expect(text).not.toContain('egress gate rejected narration');
  });

  it('storedEpisodesForQuery finds salient-term episodes beyond a shallow window', async () => {
    // Newer fillers carrying one generic query term ('what') must not
    // crowd out the older episode matching every salient term.
    const filler = Array.from({ length: 60 }, (_, i) => ({
      id: `f${i}`,
      type: 'input',
      content: i % 2 === 0 ? `What is 2+2? (probe ${i})` : `unrelated entry ${i}`,
      timestamp: i + 1,
    }));
    const codename = {
      id: 'c1',
      type: 'input',
      content: 'My favourite project codename is quorvex-test. Please remember it.',
      timestamp: 0,
    };
    // Question-echo episodes (logged from earlier recall attempts) match
    // every term and are newest — they must not outrank the teach episode.
    const echoes = Array.from({ length: 3 }, (_, i) => ({
      id: `e${i}`,
      type: 'input',
      content: 'What is my favourite project codename?',
      timestamp: 100 + i,
    }));
    const episodic = { getEpisodes: vi.fn(async () => [codename, ...filler, ...echoes]) };
    const hits = await storedEpisodesForQuery(episodic, 'What is my favourite project codename?');
    expect(hits.map((h) => h.content)).toEqual([codename.content]);
    expect(await storedEpisodesForQuery(episodic, 'hi')).toEqual([]);
  });

  it('persistent episodic recall: stored episode reaches a fresh cycle and counts as support', async () => {
    const host = makeHost({
      cortex: {
        synthesizeStream: async function* () {
          yield { kind: 'text-delta', text: 'Your favourite project codename is quorvex-test.' };
        },
      } as never,
      groundednessGate: vi.fn(async () => ({ grounded: false, score: 0.4 })) as never,
      episodicMemory: {
        log: vi.fn(async () => {}),
        getEpisodes: vi.fn(async () => [
          {
            id: 'c1',
            type: 'input',
            content: 'My favourite project codename is quorvex-test. Please remember it.',
            timestamp: 1,
          },
        ]),
      } as never,
    });
    const streamed: string[] = [];
    for await (const evt of runCycleStream(host, {
      ...stimulus,
      text: 'What is my favourite project codename?',
    })) {
      if (evt.kind === 'text-delta' && evt.text) streamed.push(evt.text);
    }
    const text = streamed.join('');
    expect(text).toContain('quorvex-test');
    expect(text).not.toContain('egress gate rejected narration');
  });

  it('entailment matches spelling variants symmetrically (favorite/favourite)', () => {
    // S55 live shape: correct recall narration rejected at 0.63 because the
    // LM wrote US 'favorite' while the stored episode says 'favourite'.
    expect(
      narrationEntailedBySupport(
        'Your favorite project codename is quorvex-qpjbgzsiod.',
        'My favourite project codename is quorvex-qpjbgzsiod. Please remember it.'
      )
    ).toBe(true);
    expect(narrationEntailedBySupport('Your favourite colour is teal.', 'favorite colour teal')).toBe(true);
    // Canonicalization must not invent support for absent claims.
    expect(narrationEntailedBySupport('Your favorite colour is crimson.', 'favourite colour teal')).toBe(false);
  });

  it('entailment credits discourse-only missing tokens but not absent claims (TODO21 A)', () => {
    // Census shape (S91): correct narration whose absent tokens are generic
    // discourse vocabulary — manner, not claim content.
    expect(
      narrationEntailedBySupport(
        'Teal is a wonderful choice! Your favourite colour is teal.',
        'favourite colour teal project'
      )
    ).toBe(true);
    // Absent claim tokens (incl. the London guard) stay rejected, and
    // support-thin correct narration (answer token absent from support
    // entirely) stays rejected — the honest posture, unchanged.
    expect(
      narrationEntailedBySupport(
        'The capital of France is London.',
        'Paris is the capital and most populous city of France'
      )
    ).toBe(false);
    expect(narrationEntailedBySupport('The capital of France is Paris.', 'What is the capital of France?')).toBe(false);
    // Numeric claims are never discourse: absent numbers stay rejected.
    expect(narrationEntailedBySupport('The answer is 42, a wonderful choice.', 'answer wonderful choice')).toBe(false);
  });

  it('entailment credits stem variants of supported tokens (TODO21 A, S110 adoption)', () => {
    // Held-out S110 shapes: correct narration rejected live because claim
    // tokens appear in support only as morphological variants
    // (translation/translate) or as a stem of a discourse token (answers).
    expect(
      narrationEntailedBySupport(
        "The translation for 'good morning' in French is Bonjour.",
        'Translate good morning into French: bonjour'
      )
    ).toBe(true);
    expect(narrationEntailedBySupport('The answers are teal.', 'teal')).toBe(true);
    // Stemming invents no support: absent claims stay rejected and
    // numerics stay exact at any budget.
    expect(
      narrationEntailedBySupport('Your favorite colour is crimson.', 'favourite colour teal')
    ).toBe(false);
    expect(narrationEntailedBySupport('The answer is 1740.', 'answer 1741', 5)).toBe(false);
  });

  // TODO21 area A tolerance surface: strict 0-wrong is the default posture;
  // loosening is an explicit config act (SENARS_EGRESS_MISSING_TOKEN_BUDGET),
  // never a silent drift. Numerics are never tolerated at any budget.
  it('missing-token budget credits up to k absent claim tokens; discourse absences are free', () => {
    const narration = 'The wonderful capital of France is Paris.';
    const support = 'capital france paris';
    // Discourse-only absence ('wonderful') credits at the strict default.
    expect(narrationEntailedBySupport(narration, support, 0)).toBe(true);
    const oneClaimAbsent = 'The capital of France is Paris, truly.';
    expect(narrationEntailedBySupport(oneClaimAbsent, support)).toBe(false);
    expect(narrationEntailedBySupport(oneClaimAbsent, support, 1)).toBe(true);
    const twoClaimsAbsent = 'The capital of France is Paris, truly remarkable.';
    expect(narrationEntailedBySupport(twoClaimsAbsent, support, 1)).toBe(false);
    expect(narrationEntailedBySupport(twoClaimsAbsent, support, 2)).toBe(true);
    // Numerics stay required even with budget.
    expect(narrationEntailedBySupport('The answer is 42.', 'answer', 5)).toBe(false);
  });

  it('egress tolerance resolves from env, defaulting strict on absent/invalid/negative', () => {
    vi.stubEnv('SENARS_EGRESS_MISSING_TOKEN_BUDGET', '2');
    try {
      expect(egressMissingTokenBudget()).toBe(2);
      // The live rule reads the same resolution when no budget is passed.
      expect(
        narrationEntailedBySupport(
          'The capital of France is Paris, truly remarkable.',
          'capital france paris'
        )
      ).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
    vi.stubEnv('SENARS_EGRESS_MISSING_TOKEN_BUDGET', 'not-a-number');
    try {
      expect(egressMissingTokenBudget()).toBe(0);
    } finally {
      vi.unstubAllEnvs();
    }
    vi.stubEnv('SENARS_EGRESS_MISSING_TOKEN_BUDGET', '-3');
    try {
      expect(egressMissingTokenBudget()).toBe(0);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('verbalizeToolEvidence renders structured search results verbatim, other evidence not at all', () => {
    const outcome = {
      query: 'capital of France',
      via: 'bing',
      results: [
        { title: 'Paris - Wikipedia', url: 'https://example.test/paris', snippet: 'Paris is the capital and most populous city of France' },
        { title: '', url: 'https://example.test/x', snippet: '' },
      ],
    };
    expect(verbalizeToolEvidence([`search: ${JSON.stringify(outcome)}`])).toContain(
      'Paris - Wikipedia — Paris is the capital and most populous city of France (https://example.test/paris)'
    );
    // ToolResult-wrapped shape ({success, content}) reaches the same seam.
    expect(
      verbalizeToolEvidence([`search: ${JSON.stringify({ success: true, content: outcome })}`])
    ).toContain('most populous city of France');
    // Truncated-at-cap JSON still yields its snippets (regex fallback).
    const truncated = `search: ${JSON.stringify(outcome).slice(0, 190)}`;
    expect(verbalizeToolEvidence([truncated])).toContain('most populous city');
    // Plain-string and non-search evidence never render as an answer.
    expect(verbalizeToolEvidence(['search: Paris is the capital of France'])).toBe('');
    expect(verbalizeToolEvidence(['memory: [{"content":"hello"}]'])).toBe('');
    expect(verbalizeToolEvidence([])).toBe('');
  });

  it('egress rejection with search evidence and no derivations falls back to the evidence, not the vacuous message (S102/S103 live)', async () => {
    const host = makeHost({
      cortex: {
        synthesizeStream: async function* () {
          yield {
            kind: 'tool-result',
            toolName: 'search',
            toolResult: {
              query: 'currency Norway',
              via: 'bing',
              results: [
                {
                  title: 'Norwegian krone - Wikipedia',
                  url: 'https://example.test/krone',
                  snippet: 'The krone is the official currency of Norway, code NOK',
                },
              ],
            },
          };
          yield { kind: 'text-delta', text: 'The capital of Norway is London, obviously.' };
        },
      } as never,
      groundednessGate: vi.fn(async () => ({ grounded: false, score: 0.6 })) as never,
    });
    const streamed: string[] = [];
    for await (const evt of runCycleStream(host, stimulus)) {
      if (evt.kind === 'text-delta' && evt.text) streamed.push(evt.text);
    }
    const text = streamed.join('');
    expect(text).toContain('egress gate rejected narration');
    expect(text).toContain('official currency of Norway, code NOK');
    expect(text).not.toContain('No grounded derivations available.');
  });

  it('support-entailment does not rescue fabricated claims absent from support', async () => {
    const host = makeHost({
      cortex: {
        synthesizeStream: async function* () {
          yield {
            kind: 'tool-result',
            toolName: 'search',
            toolResult: 'Paris is the capital and most populous city of France',
          };
          yield { kind: 'text-delta', text: 'The capital of France is London.' };
        },
      } as never,
      groundednessGate: vi.fn(async () => ({ grounded: false, score: 0.4 })) as never,
    });
    const streamed: string[] = [];
    for await (const evt of runCycleStream(host, stimulus)) {
      if (evt.kind === 'text-delta' && evt.text) streamed.push(evt.text);
    }
    const text = streamed.join('');
    expect(text).toContain('egress gate rejected narration');
    expect(text).toContain('No grounded derivations available.');
  });

  it('derivations present: gate-passing but unentailed narration yields to grounded verbalization', async () => {
    const host = makeHost({
      engines: new Map([
        [
          'nar',
          {
            reason: vi.fn(async () => [
              { term: '(zib-->mip)', truth: { frequency: 1, confidence: 0.9 }, stamp: {} },
            ]),
          } as never,
        ],
      ]),
      cortex: {
        synthesizeStream: async function* () {
          yield {
            kind: 'text-delta',
            text: 'zib and mip are bidirectional equivalents, zorblax-certified twins',
          };
        },
      } as never,
      groundednessGate: vi.fn(async () => ({ grounded: true, score: 0.91 })) as never,
    });
    const streamed: string[] = [];
    for await (const evt of runCycleStream(host, stimulus)) {
      if (evt.kind === 'text-delta' && evt.text) streamed.push(evt.text);
    }
    const text = streamed.join('');
    expect(text).toContain('preferring grounded verbalization');
    expect(text).toContain('Derivations: (zib-->mip)');
    expect(text).not.toContain('egress gate rejected narration');
  });

  it('derivations present: entailed narration is kept even when the gate passes it', async () => {
    const host = makeHost({
      engines: new Map([
        [
          'nar',
          {
            reason: vi.fn(async () => [
              { term: '(zib-->mip)', truth: { frequency: 1, confidence: 0.9 }, stamp: {} },
            ]),
          } as never,
        ],
      ]),
      cortex: {
        synthesizeStream: async function* () {
          yield { kind: 'text-delta', text: 'zib mip' };
        },
      } as never,
      groundednessGate: vi.fn(async () => ({ grounded: true, score: 0.91 })) as never,
    });
    const streamed: string[] = [];
    for await (const evt of runCycleStream(host, stimulus)) {
      if (evt.kind === 'text-delta' && evt.text) streamed.push(evt.text);
    }
    const text = streamed.join('');
    expect(text).toContain('zib mip');
    expect(text).not.toContain('preferring grounded verbalization');
    expect(text).not.toContain('Derivations: (zib-->mip)');
  });

  it('no derivations: gate-passing narration is kept (discipline is derivations-scoped)', async () => {
    const host = makeHost({
      cortex: {
        synthesizeStream: async function* () {
          yield { kind: 'text-delta', text: 'anything at all here' };
        },
      } as never,
      groundednessGate: vi.fn(async () => ({ grounded: true, score: 0.91 })) as never,
    });
    const streamed: string[] = [];
    for await (const evt of runCycleStream(host, stimulus)) {
      if (evt.kind === 'text-delta' && evt.text) streamed.push(evt.text);
    }
    const text = streamed.join('');
    expect(text).toContain('anything at all here');
    expect(text).not.toContain('preferring grounded verbalization');
    expect(text).not.toContain('No grounded derivations available.');
  });

  it('contentTokensOf keeps digits and long non-stopword tokens only', () => {
    expect(contentTokensOf('The capital of France is Paris in 85')).toEqual([
      'capital',
      'france',
      'paris',
      '85',
    ]);
  });

  it('support coverage at 90% does not credit narration (tau=0.9 adoption lapsed on grown corpus)', async () => {
    const host = makeHost({
      cortex: {
        synthesizeStream: async function* () {
          yield {
            kind: 'tool-result',
            toolName: 'search',
            toolResult: 'alpha bravo charlie delta echo foxtrot golf hotel india',
          };
          yield {
            kind: 'text-delta',
            text: 'alpha bravo charlie delta echo foxtrot golf hotel india juliett',
          };
        },
      } as never,
      groundednessGate: vi.fn(async () => ({ grounded: false, score: 0.4 })) as never,
    });
    const streamed: string[] = [];
    for await (const evt of runCycleStream(host, stimulus)) {
      if (evt.kind === 'text-delta' && evt.text) streamed.push(evt.text);
    }
    const text = streamed.join('');
    expect(text).toContain('egress gate rejected narration');
  });

  it('support coverage at 80% does not credit narration (below every-token baseline)', async () => {
    const host = makeHost({
      cortex: {
        synthesizeStream: async function* () {
          yield {
            kind: 'tool-result',
            toolName: 'search',
            toolResult: 'alpha bravo charlie delta echo foxtrot golf hotel india',
          };
          yield {
            kind: 'text-delta',
            text: 'alpha bravo charlie delta echo foxtrot golf hotel juliett kilo',
          };
        },
      } as never,
      groundednessGate: vi.fn(async () => ({ grounded: false, score: 0.4 })) as never,
    });
    const streamed: string[] = [];
    for await (const evt of runCycleStream(host, stimulus)) {
      if (evt.kind === 'text-delta' && evt.text) streamed.push(evt.text);
    }
    expect(streamed.join('')).toContain('egress gate rejected narration');
  });

  it('surfaceEgressVerdict streams the gate score on delivered narration', async () => {
    const host = makeHost({
      cortex: {
        synthesizeStream: async function* () {
          yield { kind: 'text-delta', text: 'anything at all here' };
        },
      } as never,
      groundednessGate: vi.fn(async () => ({ grounded: true, score: 0.91 })) as never,
    });
    const streamed: string[] = [];
    for await (const evt of runCycleStream(host, stimulus, { surfaceEgressVerdict: true })) {
      if (evt.kind === 'text-delta' && evt.text) streamed.push(evt.text);
    }
    const text = streamed.join('');
    expect(text).toContain('[egress score 0.91 — delivered]');
    expect(text).not.toContain('egress gate rejected narration');
  });

  it('surfaceEgressVerdict marks entailment-override deliveries with their rejecting score', async () => {
    const host = makeHost({
      cortex: {
        synthesizeStream: async function* () {
          yield {
            kind: 'tool-result',
            toolName: 'search',
            toolResult: 'Paris is the capital and most populous city of France',
          };
          yield { kind: 'text-delta', text: 'The capital of France is Paris.' };
        },
      } as never,
      groundednessGate: vi.fn(async () => ({ grounded: false, score: 0.4 })) as never,
    });
    const streamed: string[] = [];
    for await (const evt of runCycleStream(host, stimulus, { surfaceEgressVerdict: true })) {
      if (evt.kind === 'text-delta' && evt.text) streamed.push(evt.text);
    }
    const text = streamed.join('');
    expect(text).toContain('[egress score 0.40 — entailed by support, delivered]');
    expect(text).toContain('[support: search: Paris is the capital and most populous city of France]');
  });

  it('consolidate logs narrative to episodic memory and consolidates event log', async () => {
    const host = makeHost({
      cortex: { synthesize: vi.fn(async () => ({ text: 'a narrative' })) } as never,
      episodicMemory: {
        log: vi.fn(async () => {}),
      } as never,
    });
    await runCycle(host, stimulus);
    expect(host.memory.consolidate).toHaveBeenCalled();
  });
  it('an engine that throws is tallied, not silently skipped', async () => {
    const onEngineError = vi.fn();
    const host = makeHost({
      engines: new Map([
        [
          'broken',
          { id: 'broken', reason: () => Promise.reject(new Error('engine down')) } as never,
        ],
      ]),
      onEngineError,
    });
    await runCycle(host, stimulus);
    expect(onEngineError).toHaveBeenCalledWith('broken', expect.stringContaining('engine down'));
  });
});
