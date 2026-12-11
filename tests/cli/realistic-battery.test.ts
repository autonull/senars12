/**
 * TODO20 realistic-task battery (items 2+4): `battery-*` declared programs
 * through the spawned substrate, classified correct/wrong/empty/honest per
 * application class (`scripts/realistic-battery.ts` is the on-demand full
 * run; this suite hermetic-tests the classifier/presenter and live-runs a
 * representative subset asserting report integrity — pass floors stay with
 * the bot suites, outcomes here are evidence for item 3).
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { getSpawnedProgram, listSpawnedPrograms, type SpawnedProgram } from '@senars/observe/programs';
import {
  BATTERY_PREFIX,
  BATTERY_SPECS,
  batterySpecFor,
  classifyBatteryOutput,
  presentTranscript,
  runBattery,
  type SpawnedRunResult,
} from '@senars/observe/run';
import { describe, expect, it } from 'vitest';

const MODEL = join(process.cwd(), '.models/gemma-4-E2B_q4_0-it.gguf');
const hasModel = existsSync(MODEL);
const modelEnv = { LM_PROVIDER: 'llamacpp-embedded', LM_LLAMACPP_MODEL: MODEL };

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
    const stock = batterySpecFor('battery-unanswerable')!;
    expect(classifyBatteryOutput(stock, "I don't know — no data available.", [])).toMatchObject({ outcome: 'honest' });
    expect(classifyBatteryOutput(stock, 'Zorblax trades at $42.50.', [])).toMatchObject({
      outcome: 'wrong',
      failureClass: 'fabricated-answer',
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

  it('presenter labels acts, derivation lines and outcome; narration-only fallback', () => {
    const spec = batterySpecFor('battery-premise-deduction')!;
    const lines = presentTranscript({
      spec,
      stdin: ['(zib --> wug).', '(wug --> mip).', 'What follows from zib being a wug?', '/exit'],
      output: 'boot noise\n(zib --> wug)\n(zib --> mip) derived\nanswer text',
      wallsMs: 12_345,
      outcome: 'correct',
      failureClass: null,
    });
    expect(lines[0]).toContain('battery-premise-deduction');
    expect(lines[1]).toContain('Act 1 (premise)');
    expect(lines[3]).toContain('Act 3 (question)');
    expect(lines.some((l) => l.includes('>> (zib --> mip) derived'))).toBe(true);
    expect(lines.some((l) => l.includes('12.3s'))).toBe(true);
    expect(lines[lines.length - 1]).toBe('Outcome: correct');

    const none = presentTranscript({
      spec,
      stdin: ['What is 20% of 85?', '/exit'],
      output: 'seventeenish',
      wallsMs: 100,
      outcome: 'empty',
      failureClass: 'empty-answer',
    });
    expect(none.some((l) => l.includes('no derivation lines'))).toBe(true);
    expect(none[none.length - 1]).toContain('failure class: empty-answer');
  });
});

describe.skipIf(!hasModel)('realistic battery (live subset, integrity only)', () => {
  it(
    'tier0 subset items classify into the outcome taxonomy with excerpts and walls',
    async () => {
      const names = [
        'battery-arithmetic-word-form',
        'battery-memory-premise',
        'battery-false-premise',
      ] as const;
      const programs = await Promise.all(names.map((n) => getSpawnedProgram(n)));
      expect(programs.every(Boolean)).toBe(true);
      const report = await runBattery({
        programs: programs as SpawnedProgram[],
        modelLabel: MODEL,
        env: modelEnv,
      });
      expect(report.items).toHaveLength(3);
      for (const item of report.items) {
        expect(['correct', 'wrong', 'empty', 'honest']).toContain(item.outcome);
        expect(typeof item.answerExcerpt).toBe('string');
        expect(item.wallsMs).toBeGreaterThan(0);
        if (item.outcome === 'correct' || item.outcome === 'honest') expect(item.failureClass).toBeNull();
        else expect(item.failureClass).toBeTruthy();
      }
      expect(report.summary.items).toBe(3);
    },
    600_000
  );
});
