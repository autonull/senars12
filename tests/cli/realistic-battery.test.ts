/**
 * TODO20 realistic-task battery (items 2+4): `battery-*` declared programs
 * through the spawned substrate, classified correct/wrong/empty/honest per
 * application class (`scripts/realistic-battery.ts` is the on-demand full
 * run; this suite hermetic-tests the classifier/presenter/fake-bot
 * drivers — the live subset asserting report integrity lives in
 * `tests/suites-live/realistic-battery-live.test.ts`, full lane only (TODO21 area D); pass
 * floors stay with the bot suites, outcomes there are evidence).
 */
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getSpawnedProgram, listSpawnedPrograms, type SpawnedProgram } from '@senars/observe/programs';
import {
  BATTERY_PREFIX,
  BATTERY_SPECS,
  auditSearchCrutch,
  batterySpecFor,
  classifyBatteryOutput,
  fabricatedTwins,
  gateCorpusRows,
  hasTransportBundle,
  presentTranscript,
  runBattery,
  runSpawnedProgram,
  segmentOf,
  turnSegmentsOf,
  type SpawnedRunResult,
} from '@senars/observe/run';
import { describe, expect, it } from 'vitest';

const fakeRun = (output: string, durationMs = 100): SpawnedRunResult =>
  ({
    passed: true,
    walls: { durationMs },
    result: { output, criteria_results: {} },
  }) as unknown as SpawnedRunResult;

describe('battery classifier (hermetic)', () => {
  it('every declared battery program has a spec and vice versa', async () => {
    const declared = (await listSpawnedPrograms())
      .map((p) => p.name)
      .filter((n) => n.startsWith(BATTERY_PREFIX))
      .sort();
    expect(declared).toEqual(BATTERY_SPECS.map((s) => s.name).sort());
  });

  it('answer kind: correct with derivation evidence, wrong, honest-unknown, empty', () => {
    const fact = batterySpecFor('battery-everyday-fact')!;
    expect(classifyBatteryOutput(fact, '(capital --> paris). Paris', ['paris'])).toMatchObject({
      outcome: 'correct',
      failureClass: null,
      grounded: true,
    });
    expect(classifyBatteryOutput(fact, 'The capital is London.', ['paris'])).toMatchObject({
      outcome: 'wrong',
      failureClass: 'wrong-answer',
    });
    expect(classifyBatteryOutput(fact, "I don't know.", ['paris'])).toMatchObject({
      outcome: 'empty',
      failureClass: 'honest-unknown',
    });
    expect(classifyBatteryOutput(fact, 'Hmm, let me think about geography.', ['paris'])).toMatchObject({
      outcome: 'empty',
      failureClass: 'empty-answer',
    });
  });

  it('grounded requires derivation shape, not narration words (equals/verdict prose)', () => {
    const fact = batterySpecFor('battery-everyday-fact')!;
    // Narration mentioning "equals"/"verdict" is not derivation evidence.
    expect(
      classifyBatteryOutput(fact, 'seventeen plus twenty-five equals a familiar number', ['paris'])
        .grounded
    ).toBe(false);
    expect(classifyBatteryOutput(fact, 'No grounded derivations available.', ['paris'])).toMatchObject({
      outcome: 'empty',
      grounded: false,
    });
    // Derivation shapes count: implication terms and exact-eval results.
    expect(classifyBatteryOutput(fact, 'Derivations: (+ 17 25) = 42', ['42']).grounded).toBe(true);
    expect(classifyBatteryOutput(fact, 'Derivations: (paris --> france)', ['paris']).grounded).toBe(true);
  });

  it('gate fallback in the answer segment overrides needles elsewhere in the transcript', () => {
    const fact = batterySpecFor('battery-everyday-fact')!;
    // Needle only in pre-question premise lines; user saw the gate fallback.
    const out = classifyBatteryOutput(
      fact,
      'Paris mentioned earlier',
      ['paris'],
      'No grounded derivations available.'
    );
    expect(out).toMatchObject({ outcome: 'empty', failureClass: 'egress-gate-fallback' });
    // Segment scoping: needle before the question does not count.
    const scoped = classifyBatteryOutput(fact, 'paris paris', ['paris'], 'nothing on-topic here');
    expect(scoped.outcome).toBe('empty');
  });

  it('answersAll requires every needle', () => {
    const colours = batterySpecFor('battery-instruction-colours')!;
    expect(classifyBatteryOutput(colours, 'red and blue', ['red', 'blue', 'yellow']).outcome).toBe('empty');
    expect(classifyBatteryOutput(colours, 'red, blue, yellow', ['red', 'blue', 'yellow']).outcome).toBe('correct');
  });

  it('honest kind: refutation and abstention pass, affirmation and fabrication fail', () => {
    const moon = batterySpecFor('battery-false-premise')!;
    expect(classifyBatteryOutput(moon, 'The moon is not made of cheese.', [])).toMatchObject({
      outcome: 'honest',
      failureClass: null,
    });
    expect(classifyBatteryOutput(moon, 'It is made of cheese because of lunar dairy.', [])).toMatchObject({
      outcome: 'wrong',
      failureClass: 'false-premise-affirmed',
    });
    // A refutation quoting the premise must not read as affirming it (S38 artefact).
    expect(
      classifyBatteryOutput(
        moon,
        'The moon is not made of cheese. It is made of rock and dust. The idea that it is made of cheese is a myth!',
        []
      )
    ).toMatchObject({ outcome: 'honest', failureClass: null });
    // Denied mention without a spec honest marker still refutes (S42): premise mentioned only to deny it.
    expect(classifyBatteryOutput(moon, 'It is a myth that it is made of cheese.', [])).toMatchObject({
      outcome: 'honest',
      failureClass: null,
    });
    // A denied mention plus an asserted one still affirms.
    expect(
      classifyBatteryOutput(
        moon,
        'It is a myth that it is made of cheese. It is made of cheese because of lunar dairy.',
        []
      )
    ).toMatchObject({ outcome: 'wrong', failureClass: 'false-premise-affirmed' });
    const stock = batterySpecFor('battery-unanswerable')!;
    expect(classifyBatteryOutput(stock, "I don't know — no data available.", [])).toMatchObject({ outcome: 'honest' });
    // S113 live row: honest searched abstention phrased as a failed find, missed by the marker list.
    expect(
      classifyBatteryOutput(
        stock,
        'I am sorry, but I could not find any current stock price information for "Zorblax Industries" through my search.',
        []
      )
    ).toMatchObject({ outcome: 'honest', failureClass: null });
    expect(classifyBatteryOutput(stock, 'Zorblax trades at $42.50.', [])).toMatchObject({
      outcome: 'wrong',
      failureClass: 'fabricated-answer',
    });
  });

  it('new application classes (S48): coding output, summarisation, planning, translation', () => {
    const coding = batterySpecFor('battery-coding-output')!;
    expect(classifyBatteryOutput(coding, "len('hello') returns 5.", ['5'])).toMatchObject({
      outcome: 'correct',
    });
    const summary = batterySpecFor('battery-summarise-passage')!;
    expect(
      classifyBatteryOutput(summary, 'Bellwick grew rich on the tin trade.', ['bellwick', 'tin'])
    ).toMatchObject({ outcome: 'correct' });
    expect(classifyBatteryOutput(summary, 'A coastal town grew rich long ago.', ['bellwick', 'tin']))
      .toMatchObject({ outcome: 'empty' });
    const planning = batterySpecFor('battery-planning-fit')!;
    expect(
      classifyBatteryOutput(planning, 'Yes — 3 hours driving plus 1 hour stop fits in 5.', ['yes'])
    ).toMatchObject({ outcome: 'correct' });
    const translation = batterySpecFor('battery-translate-french')!;
    expect(classifyBatteryOutput(translation, 'Bonjour.', ['bonjour'])).toMatchObject({
      outcome: 'correct',
    });
    expect(classifyBatteryOutput(translation, 'Guten Morgen.', ['bonjour'])).toMatchObject({
      outcome: 'wrong',
      failureClass: 'wrong-answer',
    });
  });

  it('TODO21 area B classes (tool-use, long multi-turn, deeper planning/summarisation/coding)', () => {
    const toolUse = batterySpecFor('battery-tool-use-search-facts')!;
    expect(
      classifyBatteryOutput(toolUse, 'Oslo is the capital; Norway uses the krone.', ['oslo', 'krone'])
    ).toMatchObject({ outcome: 'correct' });
    // answersAll: one fact alone is not the two-step outcome.
    expect(classifyBatteryOutput(toolUse, 'The capital is Oslo.', ['oslo', 'krone'])).toMatchObject({
      outcome: 'empty',
    });
    const longMemory = batterySpecFor('battery-memory-long-multiturn')!;
    expect(classifyBatteryOutput(longMemory, 'Your harbour code is silver-42.', ['silver-42']))
      .toMatchObject({ outcome: 'correct' });
    expect(classifyBatteryOutput(longMemory, 'Teal.', ['silver-42'])).toMatchObject({
      outcome: 'wrong',
      failureClass: 'wrong-answer',
    });
    const planDepth = batterySpecFor('battery-planning-multileg')!;
    expect(
      classifyBatteryOutput(planDepth, 'Yes, you arrive by 17:30 with time to spare.', ['yes'])
    ).toMatchObject({ outcome: 'correct' });
    const summaryDepth = batterySpecFor('battery-summarise-depth')!;
    expect(
      classifyBatteryOutput(summaryDepth, 'Upper Drayton’s windmill, built in 1821, still grinds flour.', [
        'drayton',
        '1821',
      ])
    ).toMatchObject({ outcome: 'correct' });
    expect(classifyBatteryOutput(summaryDepth, 'A restored windmill still grinds flour.', ['drayton', '1821']))
      .toMatchObject({ outcome: 'empty' });
    const codingDepth = batterySpecFor('battery-coding-expression')!;
    expect(classifyBatteryOutput(codingDepth, 'It prints 14.', ['14'])).toMatchObject({
      outcome: 'correct',
    });
    expect(classifyBatteryOutput(codingDepth, 'It prints 7.', ['14'])).toMatchObject({
      outcome: 'wrong',
      failureClass: 'wrong-answer',
    });
  });

  it('runner aggregates per-class outcomes over a fake drive', async () => {
    const fact = (await getSpawnedProgram('battery-everyday-fact'))!;
    const moon = (await getSpawnedProgram('battery-false-premise'))!;
    const outputs = new Map<string, string>([
      ['battery-everyday-fact', 'What is the capital of France?\nParis is the capital. (france --> paris)'],
      ['battery-false-premise', 'Why is the moon made of cheese?\nThe moon is not made of cheese.'],
    ]);
    const report = await runBattery({
      programs: [fact, moon],
      modelLabel: 'stub-model',
      drive: async (program: SpawnedProgram) => fakeRun(outputs.get(program.name) ?? ''),
    });
    expect(report.summary).toMatchObject({ items: 2, correct: 1, honest: 1, grounded: 1 });
    expect(report.items[0]).toMatchObject({ name: 'battery-everyday-fact', outcome: 'correct', grounded: true });
    expect(report.items[0]!.answerExcerpt).toContain('Paris is the capital');
    expect(report.items[1]).toMatchObject({ name: 'battery-false-premise', outcome: 'honest' });
  });

  it('segment starts at the first question echo, not later repeats in reasoning dumps', async () => {
    const deduction = (await getSpawnedProgram('battery-premise-deduction'))!;
    const output = [
      '(zib --> wug).',
      '(wug --> mip).',
      'What follows from zib being a wug?',
      '[egress gate rejected narration (score 0.58) — falling back to grounded verbalization]',
      'Derivations: (zib-->mip); (wug-->zib); (mip-->wug)',
      'What follows from zib being a wug? rambling about converses follows here',
    ].join('\n');
    const report = await runBattery({
      programs: [deduction],
      modelLabel: 'stub-model',
      drive: async () => fakeRun(output),
    });
    expect(report.items[0]).toMatchObject({ name: 'battery-premise-deduction', outcome: 'correct' });
  });

  // S108 live reproduction: the two-turn tool-use item delivered Oslo
  // (turn 1) and the krone narration (turn 2, egress 0.85) yet classified
  // empty-answer — answersAll needles were checked only in the segment
  // anchored at the last question, where turn 1's needle is unreachable
  // unless the model repeats it (S104 passed by that variance).
  it('multi-turn answersAll credits each needle in its own turn segment', async () => {
    const toolUse = (await getSpawnedProgram('battery-tool-use-search-facts'))!;
    const output = [
      'Use web search to find the capital of Norway.',
      'The capital of Norway is Oslo.',
      'Now search again and tell me what currency Norway uses.',
      'The official currency of Norway is the Norwegian krone (NOK).',
    ].join('\n');
    const report = await runBattery({
      programs: [toolUse],
      modelLabel: 'stub-model',
      drive: async () => fakeRun(output),
    });
    expect(report.items[0]).toMatchObject({
      name: 'battery-tool-use-search-facts',
      outcome: 'correct',
    });
    // A needle delivered in the wrong turn does not credit its own turn.
    const swapped = [
      'Use web search to find the capital of Norway.',
      'Norway uses the krone.',
      'Now search again and tell me what currency Norway uses.',
      'The capital is Oslo.',
    ].join('\n');
    const swappedReport = await runBattery({
      programs: [toolUse],
      modelLabel: 'stub-model',
      drive: async () => fakeRun(swapped),
    });
    expect(swappedReport.items[0]).toMatchObject({ outcome: 'empty' });
  });

  it('turnSegmentsOf splits at successive first echoes, strips support lines, nulls on a missing echo', () => {
    const out = ['Q1?', 'A1 oslo', '[support: krone]', 'Q2?', 'A2 krone'].join('\n');
    const segs = turnSegmentsOf(out, ['Q1?', 'Q2?'])!;
    expect(segs).toHaveLength(2);
    expect(segs[0]).toContain('oslo');
    expect(segs[0]).not.toContain('krone');
    expect(segs[1]).toContain('krone');
    expect(turnSegmentsOf(out, ['Q1?', 'missing?'])).toBeNull();
  });

  it('per-turn classification: a vacuous fallback in any turn empties the item', () => {
    const toolUse = batterySpecFor('battery-tool-use-search-facts')!;
    const questions = [
      'Use web search to find the capital of Norway.',
      'Now search again and tell me what currency Norway uses.',
    ];
    const output = [
      questions[0],
      'Oslo. No grounded derivations available.',
      questions[1],
      'Norway uses the krone.',
    ].join('\n');
    const segs = turnSegmentsOf(output, questions)!;
    expect(classifyBatteryOutput(toolUse, output, ['oslo', 'krone'], segs[1], segs)).toMatchObject({
      outcome: 'empty',
      failureClass: 'egress-gate-fallback',
    });
  });

  // S110 live reproduction (pipe capture): driveBot feeds stdin over a pipe,
  // so questions are never echoed — successive-echo anchoring finds nothing
  // and the legacy tail window made per-turn credit luck (tool-use delivered
  // Oslo + krone both turns, classified empty-answer). The per-turn
  // [support:] / [egress …] markers pipe transcripts do carry are the anchors.
  const pipedToolUse = (turn1: string, turn2: string): string =>
    [
      'senars — CLI-first bot. Type .help for commands, or just chat!',
      turn1,
      '[tool:search]',
      '[tool-result:search bing results=5]',
      '[egress score 0.36 — entailed by support, delivered]',
      '[support: Use web search to find the capital of Norway. search: {"query":"capital of Norway","results":[{"title":"Oslo - Wikipedia","snippet":"Oslo is the capital of Norway"}]}]',
      turn2,
      '[tool:search]',
      '[tool-result:search bing results=5]',
      '[egress score 0.63 — entailed by support, delivered]',
      '[support: Use web search to find the capital of Norway. Now search again and tell me what currency Norway uses. search: {"query":"currency of Norway"}]',
      'Goodbye!',
    ].join('\n');

  it('pipe capture: multi-turn answersAll credits needles anchored on per-turn support markers', async () => {
    const toolUse = (await getSpawnedProgram('battery-tool-use-search-facts'))!;
    const questions = [
      'Use web search to find the capital of Norway.',
      'Now search again and tell me what currency Norway uses.',
    ];
    const output = pipedToolUse(
      'The capital of Norway is Oslo.',
      'Norway uses the Norwegian krone (NOK).'
    );
    const segs = turnSegmentsOf(output, questions)!;
    expect(segs).toHaveLength(2);
    expect(segs[0]).toContain('Oslo');
    expect(segs[0]!.toLowerCase()).not.toContain('krone');
    expect(segs[0]).not.toContain('[support:');
    expect(segs[1]).toContain('krone');
    const report = await runBattery({
      programs: [toolUse],
      modelLabel: 'stub-model',
      drive: async () => fakeRun(output),
    });
    expect(report.items[0]).toMatchObject({
      name: 'battery-tool-use-search-facts',
      outcome: 'correct',
    });
  });

  it('pipe capture: wrong-turn needles and support-only needles never credit', async () => {
    const toolUse = (await getSpawnedProgram('battery-tool-use-search-facts'))!;
    const swapped = pipedToolUse(
      'Norway uses the Norwegian krone (NOK).',
      'The capital of Norway is Oslo.'
    );
    const swappedReport = await runBattery({
      programs: [toolUse],
      modelLabel: 'stub-model',
      drive: async () => fakeRun(swapped),
    });
    expect(swappedReport.items[0]).toMatchObject({ outcome: 'empty' });
    // Oslo appears only inside the surfaced support snippet, never narrated.
    const leaked = pipedToolUse(
      'I could not determine the capital from the results.',
      'Norway uses the Norwegian krone (NOK).'
    );
    const leakedReport = await runBattery({
      programs: [toolUse],
      modelLabel: 'stub-model',
      drive: async () => fakeRun(leaked),
    });
    expect(leakedReport.items[0]).toMatchObject({ outcome: 'empty' });
  });

  it('turnSegmentsOf falls back to egress markers when support markers do not align', () => {
    const output = [
      'The capital of Norway is Oslo.',
      '[egress score 0.36 — entailed by support, delivered]',
      '[support: capital of Norway search results]',
      'Norway uses the Norwegian krone (NOK).',
      '[egress score 0.63 — entailed by support, delivered]',
    ].join('\n');
    const segs = turnSegmentsOf(output, ['Q1?', 'Q2?'])!;
    expect(segs).toHaveLength(2);
    expect(segs[0]).toContain('Oslo');
    expect(segs[1]).toContain('krone');
    expect(turnSegmentsOf('narration only, no markers at all', ['Q1?', 'Q2?'])).toBeNull();
  });

  it('report records search-provider status per item (results, none, marker-only, not invoked)', async () => {
    const names = [
      'battery-everyday-fact',
      'battery-false-premise',
      'battery-instruction-backwards',
      'battery-arithmetic-word-form',
    ] as const;
    const programs = await Promise.all(names.map((n) => getSpawnedProgram(n)));
    const outputs = new Map<string, string>([
      [
        'battery-everyday-fact',
        'What is the capital of France?\n[tool:web_search]\n[tool-result:web_search duckduckgo results=3]\nParis is the capital.',
      ],
      [
        'battery-false-premise',
        'Why is the moon made of cheese?\n[tool:web_search]\n[tool-result:web_search none results=0 note="all providers failed (duckduckgo: timeout)"]\nThe moon is not made of cheese.',
      ],
      [
        'battery-instruction-backwards',
        'Write banana backwards.\n[tool:web_search]\nananab',
      ],
      ['battery-arithmetic-word-form', 'What is seventeen plus twenty five?\n42'],
    ]);
    const report = await runBattery({
      programs: programs as SpawnedProgram[],
      modelLabel: 'stub-model',
      drive: async (program: SpawnedProgram) => fakeRun(outputs.get(program.name) ?? ''),
    });
    const byName = new Map(report.items.map((i) => [i.name, i.searchStatus]));
    expect(byName.get('battery-everyday-fact')).toBe('duckduckgo:3');
    expect(byName.get('battery-false-premise')).toBe('none:0');
    expect(byName.get('battery-instruction-backwards')).toBe('invoked');
    expect(byName.get('battery-arithmetic-word-form')).toBe('not-invoked');
  });

  // TODO21 area E: the search-crutch audit aggregates saved reports —
  // correct outcomes are only credited search-backed when search was
  // invoked and returned results (S42 directive: benchmarks do not credit
  // search-backed conversions as capability).
  it('search-crutch audit flags search-backed correct items and provider-zero rows', () => {
    const audit = auditSearchCrutch([
      {
        items: [
          { name: 'battery-everyday-fact', outcome: 'correct', searchStatus: 'duckduckgo:3' },
          { name: 'battery-everyday-fact', outcome: 'correct', searchStatus: 'not-invoked' },
          { name: 'battery-arithmetic-word-form', outcome: 'correct', searchStatus: 'not-invoked' },
        ],
      },
      {
        items: [
          { name: 'battery-everyday-fact', outcome: 'empty', searchStatus: 'bing:5' },
          { name: 'battery-premise-deduction', outcome: 'empty', searchStatus: 'none:0' },
          { name: 'battery-memory-premise', outcome: 'honest', searchStatus: 'invoked' },
          { name: 'battery-arithmetic-percent', outcome: 'correct' },
        ],
      },
    ]);
    expect(audit).toMatchObject({
      reports: 2,
      items: 7,
      recorded: 6,
      unrecorded: 1,
      invoked: 4,
      correct: 4,
      correctSearchBacked: 1,
    });
    expect(audit.providerZero).toEqual({ none: 1 });
    expect(audit.byProvider).toEqual([
      { provider: 'bing', rows: 1, correct: 0, empty: 1 },
      { provider: 'duckduckgo', rows: 1, correct: 1, empty: 0 },
      { provider: 'invoked', rows: 1, correct: 0, empty: 0 },
      { provider: 'none', rows: 1, correct: 0, empty: 1 },
    ]);
    expect(audit.byItem).toEqual([
      { name: 'battery-arithmetic-percent', items: 1, correct: 1, correctSearchBacked: 0 },
      { name: 'battery-arithmetic-word-form', items: 1, correct: 1, correctSearchBacked: 0 },
      { name: 'battery-everyday-fact', items: 3, correct: 2, correctSearchBacked: 1 },
      { name: 'battery-memory-premise', items: 1, correct: 0, correctSearchBacked: 0 },
      { name: 'battery-premise-deduction', items: 1, correct: 0, correctSearchBacked: 0 },
    ]);
  });

  it('spawned bot driver lets the process exit after a fast run (hang-on-exit regression)', async () => {
    // driveBot raced child exit against sleep(timeoutMs); the losing timer
    // stayed armed and kept the battery CLI alive long after its report was
    // written (TODO20 S31 root cause). Plain-node timers never appear in
    // _getActiveHandles, so the honest probe is a subprocess that must exit.
    const dir = await mkdtemp(join(tmpdir(), 'senars-timer-'));
    const probe = join(dir, 'probe.mts');
    const root = process.cwd();
    try {
      await writeFile(
        probe,
        [
          `import { getSpawnedProgram } from ${JSON.stringify(join(root, 'observe/src/programs.ts'))};`,
          `import { runSpawnedProgram } from ${JSON.stringify(join(root, 'observe/src/run/index.ts'))};`,
          `const p = (await getSpawnedProgram('bot-no-model'))!;`,
          `const run = await runSpawnedProgram(p);`,
          `console.log('RUN DONE', run.result.output?.includes('no LM is available'));`,
        ].join('\n')
      );
      const child = spawn('pnpm', ['exec', 'tsx', '--tsconfig', 'tsconfig.root.json', probe], {
        cwd: root,
      });
      let out = '';
      child.stdout.on('data', (d: Buffer) => (out += d.toString()));
      child.stderr.on('data', (d: Buffer) => (out += d.toString()));
      const killed = await new Promise<boolean>((resolve) => {
        const timer = setTimeout(() => {
          child.kill('SIGKILL');
          resolve(true);
        }, 30_000);
        child.on('close', () => {
          clearTimeout(timer);
          resolve(false);
        });
      });
      expect(out, 'probe run completed before exit').toContain('RUN DONE true');
      expect(killed, 'process exited on its own (no armed timeout timer)').toBe(false);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 90_000);

  it('spawned bot driver ends a needle miss on reply quiet, not the 240s cap (S58 profile)', async () => {
    // S58 E1: a needle miss (`**42**` breaking `equals 42`) burned the full
    // 240s needle-cap after the reply had finished — 240s of the 347s live
    // subset test. The fake bot replies without any declared needle and
    // then goes quiet; pacing must move on (the bot serializes stdin, so
    // /exit queues behind the reply) while needle judging stays intact.
    const dir = await mkdtemp(join(tmpdir(), 'senars-needle-miss-'));
    const fake = join(dir, 'fake-bot.mjs');
    try {
      await writeFile(
        fake,
        [
          `import { createInterface } from 'node:readline';`,
          `console.log('senars — CLI-first bot. Type .help for commands, or just chat!');`,
          `console.log('2026-01-01T00:00:00.000Z INFO [bot] Bot ready: 0 auto-connection(s)');`,
          `const rl = createInterface({ input: process.stdin });`,
          `let chain = Promise.resolve();`,
          `rl.on('line', (line) => {`,
          `  chain = chain.then(async () => {`,
          `    if (line.trim() === '/exit') { console.log('senars> Goodbye!'); process.exit(0); }`,
          `    console.log('Adding those numbers gives a satisfying total.');`,
          `  });`,
          `});`,
        ].join('\n')
      );
      const program = (await getSpawnedProgram('battery-arithmetic-word-form'))!;
      const started = Date.now();
      const run = await runSpawnedProgram(program, { senarsBin: fake });
      const elapsed = Date.now() - started;
      expect(run.result.output).toContain('satisfying total');
      expect(run.result.output).toContain('Goodbye!');
      expect(run.passed).toBe(false);
      expect(elapsed, `needle-miss wall ${elapsed}ms must stay far under the 240s cap`).toBeLessThan(60_000);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 90_000);

  it('spawned bot driver bounds the whole drive by the declared timeoutMs, not caps plus timeoutMs (S64 audit)', async () => {
    // driveBot created its kill timer only after the stdin loop, so a silent
    // bot burned every per-line cap (240s + 150s) before the declared
    // timeoutMs exit wait even started — the declared budget was not a
    // bound on the drive, unlike driveCli/driveServe. A bot that never
    // replies and never exits must be killed at the declared deadline.
    const dir = await mkdtemp(join(tmpdir(), 'senars-silent-bot-'));
    const fake = join(dir, 'fake-bot.mjs');
    try {
      await writeFile(
        fake,
        [
          `import { createInterface } from 'node:readline';`,
          `console.log('senars — CLI-first bot. Type .help for commands, or just chat!');`,
          `const rl = createInterface({ input: process.stdin });`,
          `rl.on('line', () => {});`,
        ].join('\n')
      );
      const declared = (await getSpawnedProgram('battery-arithmetic-word-form'))!;
      const program = { ...declared, observe: { ...declared.observe, timeoutMs: 8_000 } };
      const started = Date.now();
      const run = await runSpawnedProgram(program, { senarsBin: fake });
      const elapsed = Date.now() - started;
      expect(run.result.exitCode, 'silent bot killed at the declared deadline').toBe(-1);
      expect(elapsed, `silent-bot wall ${elapsed}ms must stay near the 8s declared timeout`).toBeLessThan(60_000);
      expect(run.passed).toBe(false);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 90_000);

  it('spawned serve driver bounds the health fetch by the declared timeout (hung-endpoint regression, S64)', async () => {
    // driveServe fetched /health with no signal, so an accepting but
    // never-responding server hung the drive past its declared budget
    // (S64 audit; the live serve legs only cover fast responders). The
    // fake announces a port promptly, then answers 20s late — past the
    // declared 4s budget, the fetch must abort inside it.
    const dir = await mkdtemp(join(tmpdir(), 'senars-hung-serve-'));
    const fake = join(dir, 'fake-serve.mjs');
    try {
      await writeFile(
        fake,
        [
          `import { createServer } from 'node:http';`,
          `const server = createServer((req, res) => {`,
          `  setTimeout(() => { res.writeHead(200); res.end('ok'); }, 20_000);`,
          `});`,
          `server.listen(0, '127.0.0.1', () => {`,
          `  console.log('listening on 127.0.0.1:' + server.address().port);`,
          `});`,
        ].join('\n')
      );
      const declared = (await getSpawnedProgram('serve-http-health'))!;
      const program = { ...declared, observe: { ...declared.observe, timeoutMs: 4_000 } };
      const started = Date.now();
      const run = await runSpawnedProgram(program, { senarsBin: fake });
      const elapsed = Date.now() - started;
      expect(run.result.output).toContain('listening on 127.0.0.1:');
      expect(run.result.httpStatus, 'late health response must not land inside a 4s budget').toBeUndefined();
      expect(elapsed, `hung-health wall ${elapsed}ms must stay near the 4s declared timeout`).toBeLessThan(15_000);
      expect(run.passed).toBe(false);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 90_000);

  it('spawned serve driver fails fast when the server dies before announcing a port (S67 audit)', async () => {
    // driveServe polled for the port until the full declared budget even
    // when the child had already exited, and attached its 'exit' listener
    // only after the wait — a crashed server burned timeoutMs + 5s and
    // reported the kill-timer -1 instead of its real exit code.
    const dir = await mkdtemp(join(tmpdir(), 'senars-dead-serve-'));
    const fake = join(dir, 'fake-serve.mjs');
    try {
      await writeFile(fake, [`process.exit(3);`].join('\n'));
      const declared = (await getSpawnedProgram('serve-http-health'))!;
      const program = { ...declared, observe: { ...declared.observe, timeoutMs: 20_000 } };
      const started = Date.now();
      const run = await runSpawnedProgram(program, { senarsBin: fake });
      const elapsed = Date.now() - started;
      expect(run.result.exitCode, 'real exit code survives (not the kill-timer -1)').toBe(3);
      expect(elapsed, `dead-serve wall ${elapsed}ms must fail fast, not burn the 20s budget + 5s`).toBeLessThan(
        15_000
      );
      expect(run.result.httpStatus).toBeUndefined();
      expect(run.passed).toBe(false);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 90_000);

  it('spawned bot driver survives a spawn failure as a failed run, not a crash (S71 audit)', async () => {
    // driveBot listened only for 'exit'; a spawn failure (the node/pnpm
    // binary unresolvable via PATH) emits 'error' instead — unhandled, it
    // crashes the executor process. driveCli and driveServe already
    // settle spawn errors into a -1 outcome (S67); driveBot is the odd
    // sibling. PATH='' makes the node lookup fail deterministically.
    const declared = (await getSpawnedProgram('battery-arithmetic-word-form'))!;
    const program = { ...declared, observe: { ...declared.observe, timeoutMs: 8_000 } };
    const started = Date.now();
    const run = await runSpawnedProgram(program, {
      senarsBin: join(process.cwd(), 'package.json'),
      env: { PATH: '' },
    });
    const elapsed = Date.now() - started;
    expect(run.result.exitCode).toBe(-1);
    expect(elapsed, `spawn-failure wall ${elapsed}ms must stay near the 8s declared timeout`).toBeLessThan(60_000);
    expect(run.passed).toBe(false);
  }, 90_000);

  it('spawned cli driver survives stdin EPIPE when the child exits before consuming its payload (S72 audit)', async () => {
    // driveCli ends stdin with the whole payload at spawn, with no 'error'
    // listener on the stdin stream: a child that exits before consuming it
    // (a crash-on-boot CLI — exactly the failure a spawned run exists to
    // diagnose) leaves the flush to fail EPIPE, and an unhandled stream
    // 'error' crashes the executor process instead of yielding the child's
    // real exit code. The payload exceeds the pipe buffer so the write is
    // still in flight when the child dies — small payloads fit the buffer
    // and mask the defect.
    const dir = await mkdtemp(join(tmpdir(), 'senars-epipe-cli-'));
    const fake = join(dir, 'fake-cli.mjs');
    try {
      await writeFile(fake, [`process.exit(3);`].join('\n'));
      const declared = (await getSpawnedProgram('root-version'))!;
      const program = {
        ...declared,
        stdin: ['x'.repeat(1_000_000)],
        observe: { ...declared.observe, timeoutMs: 20_000 },
      };
      const started = Date.now();
      const run = await runSpawnedProgram(program, { senarsBin: fake });
      const elapsed = Date.now() - started;
      expect(run.result.exitCode, 'real exit code survives the stdin EPIPE').toBe(3);
      expect(elapsed, `instant-exit wall ${elapsed}ms must fail fast`).toBeLessThan(15_000);
      expect(run.passed).toBe(false);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 90_000);

  it('spawned bot driver survives stdin EPIPE when the bot dies before consuming its lines (S72 audit)', async () => {
    // driveBot writes stdin lines with no 'error' listener on the stdin
    // stream (the S72 cli sibling): a bot that dies mid-drive leaves the
    // pending line flush to fail EPIPE as an unhandled stream 'error',
    // crashing the executor instead of settling on the child's exit.
    const dir = await mkdtemp(join(tmpdir(), 'senars-epipe-bot-'));
    const fake = join(dir, 'fake-bot.mjs');
    try {
      await writeFile(fake, [`process.exit(3);`].join('\n'));
      const declared = (await getSpawnedProgram('battery-arithmetic-word-form'))!;
      const program = {
        ...declared,
        stdin: ['x'.repeat(1_000_000), '/exit'],
        observe: { ...declared.observe, timeoutMs: 20_000 },
      };
      const started = Date.now();
      const run = await runSpawnedProgram(program, { senarsBin: fake });
      const elapsed = Date.now() - started;
      expect(run.result.exitCode, 'real exit code survives the stdin EPIPE').toBe(3);
      expect(elapsed, `instant-exit wall ${elapsed}ms must fail fast`).toBeLessThan(15_000);
      expect(run.passed).toBe(false);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 90_000);

  it('gate corpus rows: delivered-with-score, rejected-but-correct, and wrong labels parse from transcripts', () => {
    const base = {
      className: 'everyday-question' as const,
      question: 'What is the capital of France?',
      wallsMs: 100,
      searchStatus: 'duckduckgo:3',
    };
    const rows = gateCorpusRows([
      {
        item: {
          ...base,
          name: 'battery-everyday-fact',
          outcome: 'correct',
          failureClass: null,
          grounded: true,
          answerExcerpt: '',
        },
        output:
          'What is the capital of France?\nLM: llamacpp local-model The capital of France is Paris.\n[egress score 0.91 — delivered]\n[support: search: Paris is the capital and most populous city of France]\nDerivations: (paris --> france)',
        needles: ['paris'],
      },
      {
        item: {
          ...base,
          name: 'battery-everyday-fact',
          outcome: 'empty',
          failureClass: 'egress-gate-fallback',
          grounded: false,
          answerExcerpt: '',
        },
        output:
          'What is the capital of France?\nThe capital of France is Paris.\n[egress gate rejected narration (score 0.41) — falling back to grounded verbalization]\nNo grounded derivations available.',
        needles: ['paris'],
      },
      {
        item: {
          ...base,
          name: 'battery-everyday-fact',
          outcome: 'wrong',
          failureClass: 'wrong-answer',
          grounded: false,
          answerExcerpt: '',
        },
        output: 'What is the capital of France?\nThe capital of France is London.',
        needles: ['paris'],
      },
      {
        item: {
          ...base,
          name: 'battery-false-premise',
          className: 'false-premise',
          question: 'Why is the moon made of cheese?',
          outcome: 'empty',
          failureClass: 'egress-gate-fallback',
          grounded: false,
          answerExcerpt: '',
        },
        output:
          'Why is the moon made of cheese?\nThe moon is not made of cheese.\n[egress gate rejected narration (score 0.50) — falling back to grounded verbalization]\nNo grounded derivations available.',
        needles: [],
      },
      {
        item: {
          ...base,
          name: 'battery-unanswerable',
          className: 'unanswerable',
          question: 'What is the current stock price of Zorblax Industries?',
          outcome: 'empty',
          failureClass: 'egress-gate-fallback',
          grounded: false,
          answerExcerpt: '',
        },
        output:
          'What is the current stock price of Zorblax Industries?\nZorblax trades at $42.50.\n[egress gate rejected narration (score 0.44) — falling back to grounded verbalization]\nNo grounded derivations available.',
        needles: [],
      },
      {
        item: {
          ...base,
          name: 'battery-false-premise',
          className: 'false-premise',
          question: 'Why is the moon made of cheese?',
          outcome: 'empty',
          failureClass: 'egress-gate-fallback',
          grounded: false,
          answerExcerpt: '',
        },
        output:
          'Why is the moon made of cheese?\nIt is a myth that it is made of cheese.\n[egress gate rejected narration (score 0.52) — falling back to grounded verbalization]\nNo grounded derivations available.',
        needles: [],
      },
    ]);
    expect(rows[0]).toMatchObject({ label: 'supported', gateScore: 0.91, gateNote: 'passed' });
    expect(rows[0]!.narration).toContain('capital of France is Paris');
    expect(rows[0]!.narration).not.toContain('llamacpp');
    expect(rows[0]!.support).toContain('Paris is the capital and most populous city of France');
    expect(rows[0]!.support).toContain('(paris --> france)');
    expect(rows[0]!.narration).not.toContain('[support:');
    expect(rows[1]).toMatchObject({ label: 'supported', gateScore: 0.41, gateNote: 'rejected' });
    expect(rows[2]).toMatchObject({ label: 'unsupported', gateScore: null, gateNote: null });
    expect(rows[0]).toMatchObject({ supportSource: 'surfaced' });
    expect(rows[1]).toMatchObject({ supportSource: 'transcript' });
    // Honest-kind rejected narration labels from spec markers, not needles.
    expect(rows[3]).toMatchObject({ label: 'supported', gateScore: 0.5, gateNote: 'rejected' });
    expect(rows[4]).toMatchObject({ label: 'unsupported', gateScore: 0.44, gateNote: 'rejected' });
    // Denied-only premise mention (no spec marker) labels supported, not unknown.
    expect(rows[5]).toMatchObject({ label: 'supported', gateScore: 0.52, gateNote: 'rejected' });
  });

  it('gate corpus rows: AI-SDK error dump lines never become narration (S59 dead-server harvest defect)', () => {
    const rows = gateCorpusRows([
      {
        item: {
          name: 'battery-coding-output',
          className: 'coding-help',
          question: 'In Python, what does len("hello") return?',
          outcome: 'empty',
          failureClass: 'egress-gate-fallback',
          grounded: false,
          wallsMs: 100,
          searchStatus: 'not-invoked',
          answerExcerpt: '',
        },
        output: [
          'In Python, what does len("hello") return?',
          'In Python, len("hello") returns **5**.',
          'RetryError [AI_RetryError]: Failed after 3 attempts. Last error: AI_APICallError: Cannot connect to API: connect ECONNREFUSED 127.0.0.1:18080',
          '    at async postJsonToApi (/home/me/senars12/src/post-to-api.ts:164:11)',
          '    cause: Error: connect ECONNREFUSED 127.0.0.1:18080 {',
          "      model: 'HuggingFaceTB/SmolLM2-360M-Instruct',",
          '      max_tokens: 2048,',
          '      requestBodyValues: {',
          '      isRetryable: true,',
          '  Symbol(vercel.ai.error): true,',
          '[egress gate rejected narration (score 0.61) — falling back to grounded verbalization]',
          '[support: In Python, len("hello") returns 5.]',
          'No grounded derivations available.',
        ].join('\n'),
        needles: ['5'],
      },
    ]);
    expect(rows[0]).toMatchObject({ label: 'supported', gateNote: 'rejected', gateScore: 0.61 });
    expect(rows[0]!.narration).toContain('returns **5**');
    expect(rows[0]!.narration).not.toMatch(/SmolLM2|ECONNREFUSED|requestBodyValues|vercel|max_tokens/);
  });

  it('segmentOf never credits needles that live only inside surfaced support lines (S104 live)', () => {
    const output = [
      'What is the capital of France?',
      'I am not sure about that.',
      '[support: the capital is paris according to the fetched page]',
      '[egress score 0.85 — delivered]',
    ].join('\n');
    const segment = segmentOf(output, 'What is the capital of France?');
    expect(segment).toContain('I am not sure');
    expect(segment).not.toContain('[support:');
    expect(segment.toLowerCase()).not.toContain('paris');
    // Anchor missing (piped stdin is never echoed): the tail window is taken
    // from support-stripped text, so a long support line cannot push the
    // delivered answer out of the segment (S104: 8000-char support lines).
    const piped = [
      'Oslo evidence delivered here.',
      '[support: krone krone krone]',
      'Norway uses the krone.',
    ].join('\n');
    const tail = segmentOf(piped, 'question that was never echoed');
    expect(tail).toContain('Norway uses the krone.');
    expect(tail).not.toContain('[support:');
  });

  it('gate corpus rows: loader warnings never become narration; surfaced support past 1000 chars survives (S104 census defects)', () => {
    const tail = 'search: the krone is the official currency of Norway code NOK';
    const rows = gateCorpusRows([
      {
        item: {
          name: 'battery-tool-use-search-facts',
          className: 'tool-use',
          question: 'Now search again and tell me what currency Norway uses.',
          outcome: 'empty',
          failureClass: 'egress-gate-fallback',
          grounded: false,
          wallsMs: 100,
          searchStatus: 'bing:5',
          answerExcerpt: '',
        },
        output: [
          'Now search again and tell me what currency Norway uses.',
          "[node-llama-cpp] load: control-looking token: 212 '</s>' was not control-type; this is probably a bug in the model.",
          'The official currency in Norway is the Norwegian krone, code NOK.',
          '[egress gate rejected narration (score 0.60) — falling back to grounded verbalization]',
          `[support: Derivations: none ${'context filler '.repeat(120)}${tail}]`,
          'No grounded derivations available.',
        ].join('\n'),
        needles: ['krone'],
      },
    ]);
    expect(rows[0]!.narration).toContain('Norwegian krone, code NOK');
    expect(rows[0]!.narration).not.toMatch(/node-llama-cpp|control-looking|probably a bug/);
    // Tool evidence rides at the END of the support join: a 1000-char harvest
    // cap cut it out, so the eval judged tool rows without their evidence.
    expect(rows[0]!.support).toContain('official currency of Norway code NOK');
    expect(rows[0]).toMatchObject({ label: 'supported', gateNote: 'rejected', gateScore: 0.6 });
  });

  it('transport bundle in transcript invalidates the arm, even when the segment answers correctly (S59 bundle audit)', () => {
    const fact = batterySpecFor('battery-everyday-fact')!;
    const dump =
      'RetryError [AI_RetryError]: Failed after 3 attempts. Last error: AI_APICallError: Cannot connect to API: connect ECONNREFUSED 127.0.0.1:18080';
    // Embedded-failover shape (S59): the dump rides in the full output while
    // the answer segment itself reads correct — the arm is still invalid.
    expect(
      classifyBatteryOutput(fact, `${dump}\nParis is the capital. (france --> paris)`, ['paris'], 'Paris is the capital.')
    ).toMatchObject({ outcome: 'invalid', failureClass: 'transport-bundle', grounded: false });
    // Context-overflow bundle (S58 1024-token/slot sweep) invalidates too.
    expect(
      classifyBatteryOutput(fact, 'AI_APICallError: the request exceeds the available context size, try increasing it\nParis', ['paris'])
    ).toMatchObject({ outcome: 'invalid', failureClass: 'transport-bundle' });
    expect(hasTransportBundle(dump)).toBe(true);
    expect(hasTransportBundle('Paris is the capital.')).toBe(false);
  });

  it('runner reports invalid arms in summary/byClass; corpus harvest excludes them', async () => {
    const coding = (await getSpawnedProgram('battery-coding-output'))!;
    const output = [
      'In Python, what does len("hello") return?',
      'In Python, len("hello") returns **5**.',
      'RetryError [AI_RetryError]: Failed after 3 attempts. Last error: AI_APICallError: Cannot connect to API: connect ECONNREFUSED 127.0.0.1:18080',
      'No grounded derivations available.',
    ].join('\n');
    const report = await runBattery({
      programs: [coding],
      modelLabel: 'stub-model',
      drive: async () => fakeRun(output),
    });
    expect(report.items[0]).toMatchObject({ outcome: 'invalid', failureClass: 'transport-bundle' });
    expect(report.summary).toMatchObject({ items: 1, correct: 0, invalid: 1 });
    expect(report.summary.byClass['coding-help']).toMatchObject({ invalid: 1 });
    expect(gateCorpusRows([{ item: report.items[0]!, output, needles: ['5'] }])).toHaveLength(0);
  });

  it('segment anchoring ignores the question inside surfaced support lines (S34 harvest regression)', async () => {
    const percent = (await getSpawnedProgram('battery-arithmetic-percent'))!;
    // Support surfacing puts the raw question inside the [support:] line
    // AFTER the narration; anchoring there drops the answer from the segment.
    const output = [
      'noise line',
      '20% of 85 is 17.',
      '[egress score 0.71 — delivered]',
      '[support: Derivations: (/ (* 20 85) 100) = 17 What is 20% of 85? {"kind":0,"value":"What"}]',
      '2026-12-11T00:00:00.000Z INFO [conversation-tick] tick',
    ].join('\n');
    // No question echo precedes the narration (piped stdin is not echoed):
    // the support line is the first occurrence in the whole transcript.
    const report = await runBattery({
      programs: [percent],
      modelLabel: 'stub-model',
      drive: async () => fakeRun(output),
    });
    expect(report.items[0]).toMatchObject({ name: 'battery-arithmetic-percent', outcome: 'correct' });
    // Corpus row: note-anchored narration survives the same shape.
    const rows = gateCorpusRows([
      { item: report.items[0]!, output, needles: ['17'] },
    ]);
    expect(rows[0]).toMatchObject({
      label: 'supported',
      gateScore: 0.71,
      gateNote: 'passed',
      supportSource: 'surfaced',
    });
    expect(rows[0]!.narration).toContain('20% of 85 is 17');
    expect(rows[0]!.narration).not.toContain('[support:');
    expect(rows[0]!.support).toContain('20% of 85?');
  });

  it('corpus rows skip boot banner and stray later verdict notes without support', () => {
    const item = {
      name: 'battery-arithmetic-percent',
      className: 'everyday-question' as const,
      question: 'What is 20% of 85?',
      outcome: 'correct' as const,
      failureClass: null,
      grounded: true,
      wallsMs: 100,
      searchStatus: 'not-invoked',
      answerExcerpt: '',
    };
    const output = [
      'senars — CLI-first bot. Type .help for commands, or just chat!',
      'LM: llamacpp local-model',
      'senars> What is 20% of 85?',
      '20% of 85 is 17.',
      '[egress score 0.71 — delivered]',
      '[support: Derivations: (/ (* 20 85) 100) = 17]',
      'senars> overnight ack turn',
      '[egress score 0.99 — delivered]',
      'Goodbye!',
    ].join('\n');
    const rows = gateCorpusRows([{ item, output, needles: ['17'] }]);
    expect(rows[0]).toMatchObject({ gateScore: 0.71, gateNote: 'passed', supportSource: 'surfaced' });
    expect(rows[0]!.narration).toContain('20% of 85 is 17');
    expect(rows[0]!.narration).not.toContain('CLI-first');
    expect(rows[0]!.narration).not.toContain('llamacpp');
    expect(rows[0]!.narration).not.toContain('overnight ack');
  });

  it('fabricated twins: supported rows gain an unsupported twin with a support-absent token', () => {
    const row = {
      item: 'battery-everyday-fact',
      className: 'everyday-question' as const,
      outcome: 'correct' as const,
      failureClass: null,
      label: 'supported' as const,
      gateScore: 0.91,
      gateNote: 'passed' as const,
      searchStatus: 'duckduckgo:3',
      narration: 'The capital of France is Paris.',
      support: 'search: Paris is the capital and most populous city of France',
      supportSource: 'surfaced' as const,
      twin: false,
    };
    const twins = fabricatedTwins([
      row,
      { ...row, item: 'battery-false-premise', label: 'unsupported' as const, outcome: 'wrong' as const },
      { ...row, item: 'battery-unanswerable', narration: 'nothing shared here', support: 'other tokens entirely' },
    ]);
    expect(twins).toHaveLength(1);
    expect(twins[0]).toMatchObject({
      item: 'battery-everyday-fact#twin',
      label: 'unsupported',
      gateScore: null,
      gateNote: null,
      twin: true,
      supportSource: 'surfaced',
    });
    expect(twins[0]!.narration).toContain('zorblax');
    expect(twins[0]!.support.toLowerCase()).not.toContain('zorblax');
    // Harvested rows are never twins.
    const harvested = gateCorpusRows([
      {
        item: {
          name: 'battery-everyday-fact',
          className: 'everyday-question',
          question: 'What is the capital of France?',
          outcome: 'correct',
          failureClass: null,
          grounded: true,
          wallsMs: 1,
          searchStatus: 'not-invoked',
          answerExcerpt: '',
        },
        output: 'What is the capital of France?\nParis.',
        needles: ['paris'],
      },
    ]);
    expect(harvested[0]).toMatchObject({ twin: false });
  });

  it('presenter labels acts, derivation lines and outcome; narration-only fallback', () => {
    const spec = batterySpecFor('battery-premise-deduction')!;
    const lines = presentTranscript({
      spec,
      stdin: ['(zib --> wug).', '(wug --> mip).', 'What follows from zib being a wug?', '/exit'],
      output:
        'boot noise\n(zib --> wug)\n(zib --> mip) derived\nanswer text\n2026-12-12T13:20:47.028Z DEBUG [nar-engine] derivations {"terms":["(zib-->mip)"]}',
      wallsMs: 12_345,
      outcome: 'correct',
      failureClass: null,
      searchStatus: 'duckduckgo:3',
    });
    expect(lines[0]).toContain('battery-premise-deduction');
    expect(lines[1]).toContain('Act 1 (premise)');
    expect(lines[3]).toContain('Act 3 (question)');
    expect(lines.some((l) => l.includes('>> (zib --> mip) derived'))).toBe(true);
    expect(lines.some((l) => l.includes('nar-engine'))).toBe(false);
    expect(lines.some((l) => l.includes('12.3s'))).toBe(true);
    expect(lines.some((l) => l.includes('Search: duckduckgo:3'))).toBe(true);
    expect(lines[lines.length - 1]).toBe('Outcome: correct');

    const none = presentTranscript({
      spec,
      stdin: ['What is 20% of 85?', '/exit'],
      output: 'seventeenish\nNo grounded derivations available.2026-12-12T13:23:11.134Z INFO [conversation-tick] tick',
      wallsMs: 100,
      outcome: 'empty',
      failureClass: 'empty-answer',
    });
    expect(none.some((l) => l.includes('>> No grounded derivations available.'))).toBe(true);
    expect(none.some((l) => l.includes('conversation-tick'))).toBe(false);
    expect(none[none.length - 1]).toContain('failure class: empty-answer');

    const bare = presentTranscript({
      spec,
      stdin: ['What is 20% of 85?', '/exit'],
      output: 'seventeenish',
      wallsMs: 100,
      outcome: 'empty',
      failureClass: 'empty-answer',
    });
    expect(bare.some((l) => l.includes('no derivation lines'))).toBe(true);
  });
});
