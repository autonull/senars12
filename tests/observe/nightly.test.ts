import { describe, expect, it } from 'vitest';
import {
  compareNightly,
  type NightlyReport,
  type NightlySample,
  renderNightlyReport,
} from '../../observe/src/nightly.js';

const sample = (overrides: Partial<NightlySample> = {}): NightlySample => ({
  program: 'contradictory_sensors',
  seed: 1,
  runId: 'run-1',
  digest: 'digest-a',
  verdict: 'pass',
  findings: 0,
  durationMs: 100,
  events: 100,
  eventsPerSecond: 1000,
  marksPerSecond: 10,
  ...overrides,
});

const report = (samples: NightlySample[]): NightlyReport => ({
  capturedAt: '2026-12-02T00:00:00.000Z',
  gitSha: 'abc1234',
  samples,
});

describe('compareNightly', () => {
  it('reports nothing when the same samples repeat', () => {
    expect(compareNightly(report([sample()]), report([sample()]))).toEqual([]);
  });

  it('detects digest, verdict, latency and throughput regressions', () => {
    const regressions = compareNightly(
      report([sample()]),
      report([
        sample({
          digest: 'digest-b',
          verdict: 'fail',
          durationMs: 200,
          eventsPerSecond: 500,
        }),
      ])
    );

    expect(regressions.map((regression) => regression.kind).sort()).toEqual([
      'digest',
      'latency',
      'throughput',
      'verdict',
    ]);
  });

  it('ignores improvements and new samples without a baseline', () => {
    const regressions = compareNightly(
      report([sample({ program: 'other' })]),
      report([sample({ durationMs: 50, eventsPerSecond: 2000 })])
    );

    expect(regressions).toEqual([]);
  });

  it('honours the regression threshold', () => {
    expect(
      compareNightly(report([sample()]), report([sample({ durationMs: 110 })]), 0.05)
    ).toHaveLength(1);
    expect(compareNightly(report([sample()]), report([sample({ durationMs: 110 })]), 0.25)).toEqual(
      []
    );
  });
});

describe('renderNightlyReport', () => {
  it('names the program, seed and metric for each regression', () => {
    const current = report([sample({ durationMs: 200 })]);
    const text = renderNightlyReport(current, compareNightly(report([sample()]), current));

    expect(text).toContain('1 regression(s)');
    expect(text).toContain('contradictory_sensors seed 1 · latency: 100ms -> 200ms');
  });
});
