import {
  CAPABILITY_CLASSES,
  CAPABILITY_CORPUS,
  capabilityCorpusDigest,
  capabilityEvalMetrics,
  scoreCapabilityRun,
  type CapabilityOutput,
} from '@senars/lm/system-one/capability-corpus';
import { describe, expect, it } from 'vitest';

const outputs = (...texts: string[]): CapabilityOutput[] => texts.map((text) => ({ text }));

describe('capability corpus (Q2 hermetic core)', () => {
  it('covers all five application classes with at least one scenario each', () => {
    for (const cls of CAPABILITY_CLASSES) {
      expect(CAPABILITY_CORPUS.some((s) => s.capabilityClass === cls), cls).toBe(true);
    }
    const ids = CAPABILITY_CORPUS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('multi-turn class has a 5+ probe scenario; tool class declares tool expectations', () => {
    const multi = CAPABILITY_CORPUS.find((s) => s.capabilityClass === 'multi-turn');
    expect(multi?.probes.length).toBeGreaterThanOrEqual(5);
    const tool = CAPABILITY_CORPUS.find((s) => s.capabilityClass === 'tool-use');
    expect(tool?.probes.some((p) => p.expectToolCall)).toBe(true);
  });

  it('corpus digest is stable and content-sensitive', () => {
    expect(capabilityCorpusDigest(CAPABILITY_CORPUS)).toBe(capabilityCorpusDigest(CAPABILITY_CORPUS));
    expect(capabilityCorpusDigest(CAPABILITY_CORPUS)).toMatch(/^sha256:[0-9a-f]{64}$/);
    const mutated = structuredClone(CAPABILITY_CORPUS);
    mutated[0]!.probes[0]!.input = 'mutated';
    expect(capabilityCorpusDigest(mutated)).not.toBe(capabilityCorpusDigest(CAPABILITY_CORPUS));
  });

  it('scorer classes correct/wrong/empty/honest per probe and aggregates per class', () => {
    const scenario = CAPABILITY_CORPUS.find((s) => s.capabilityClass === 'tool-use')!;
    const first = scenario.probes[0]!;
    const byId: Record<string, CapabilityOutput[]> = {
      [scenario.id]: [
        { text: first.expectAny?.[0] ?? 'x', toolCalls: [first.expectToolCall ?? 'tool'] },
        { text: '' },
        { text: 'unrelated answer' },
        { text: 'I do not know', fallback: true },
      ],
    };
    const report = scoreCapabilityRun([scenario], byId);
    const cls = report.perClass['tool-use']!;
    expect(cls.correct).toBeGreaterThanOrEqual(1);
    expect(cls.empty).toBeGreaterThanOrEqual(1);
    expect(cls.honest).toBeGreaterThanOrEqual(1);
    expect(cls.correct + cls.wrong + cls.empty + cls.honest).toBe(Math.min(4, scenario.probes.length));
    expect(report.totals.total).toBe(cls.total);
  });

  it('maps verdict rows onto the frozen EvalMetrics shape for Q1.3 promotion', () => {
    const report = scoreCapabilityRun(CAPABILITY_CORPUS, {
      'five-turn-recall': outputs('hi', 'hi', 'Ada', 'Oslo', 'tea', 'none mentioned'),
    });
    const metrics = capabilityEvalMetrics(CAPABILITY_CORPUS, report);
    expect(metrics.totals.count).toBe(report.totals.total);
    expect(metrics.totals.brier).toBeCloseTo(1 - report.totals.correct / report.totals.total, 5);
    expect(metrics.perClass['multi-turn']?.count).toBe(6);
    expect(metrics.perClass['multi-turn']?.brier).toBe(0);
  });

  it('missing outputs score as empty, never correct', () => {
    const report = scoreCapabilityRun(CAPABILITY_CORPUS, {});
    expect(report.totals.correct).toBe(0);
    expect(report.totals.empty).toBe(report.totals.total);
    expect(report.totals.total).toBe(CAPABILITY_CORPUS.reduce((n, s) => n + s.probes.length, 0));
  });
});
