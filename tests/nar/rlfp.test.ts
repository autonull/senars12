import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  PolicyOptimizer,
  PreferenceCollector,
  RewardModel,
  RLFPLearner,
  type TrajectoryStep,
} from '@senars/rlfp';
import { describe, expect, it } from 'vitest';

describe('RewardModel', () => {
  it('should compute reward from trajectory', () => {
    const model = new RewardModel();
    const trajectory: TrajectoryStep[] = [
      { timestamp: Date.now(), type: 'llm_prompt', data: { messages: [] } },
      { timestamp: Date.now(), type: 'tool_call', data: { name: 'search', args: {} } },
      { timestamp: Date.now(), type: 'lm_response', data: { content: 'response' } },
    ];

    const reward = model.computeReward(trajectory);
    expect(typeof reward).toBe('number');
  });

  it('should extract features from trajectory', () => {
    const model = new RewardModel();
    const trajectory: TrajectoryStep[] = [
      { timestamp: Date.now(), type: 'tool_call', data: { name: 'tool1', args: {} } },
      { timestamp: Date.now(), type: 'tool_call', data: { name: 'tool2', args: {} } },
      { timestamp: Date.now(), type: 'lm_failure', data: { error: 'error' } },
    ];

    const features = model.extractFeatures(trajectory);
    expect(features.toolCallsCount).toBe(2);
    expect(features.errorCount).toBe(1);
    expect(features.hasErrors).toBe(true);
    expect(features.uniqueTools).toBe(2);
  });

  it('should compute reward from features', () => {
    const model = new RewardModel({
      lengthWeight: 0.1,
      toolUseWeight: 0.3,
      errorPenalty: -0.5,
    });

    const features = {
      trajectoryLength: 5,
      toolCallsCount: 2,
      lmResponsesCount: 1,
      hasErrors: false,
      errorCount: 0,
      completionLength: 100,
      uniqueTools: 2,
      avgToolResponseLength: 50,
    };

    const reward = model.computeRewardFromFeatures(features);
    expect(typeof reward).toBe('number');
  });

  it('should train from preferences', () => {
    const model = new RewardModel();
    const _collector = new PreferenceCollector();

    const trajectoryA: TrajectoryStep[] = [
      { timestamp: Date.now(), type: 'tool_call', data: { name: 'tool1', args: {} } },
      { timestamp: Date.now(), type: 'lm_response', data: { content: 'good response' } },
    ];

    const trajectoryB: TrajectoryStep[] = [
      { timestamp: Date.now(), type: 'tool_call', data: { name: 'tool1', args: {} } },
    ];

    model.addPreferences({
      trajectoryA,
      trajectoryB,
      preference: 'A',
      timestamp: Date.now(),
      files: { A: 'a.json', B: 'b.json' },
    });

    const result = model.trainFromPreferences(10);
    expect(result).toHaveProperty('loss');
    expect(result).toHaveProperty('accuracy');
  });

  it('should compare two trajectories', () => {
    const model = new RewardModel();

    const trajectoryA: TrajectoryStep[] = [
      { timestamp: Date.now(), type: 'tool_call', data: { name: 'tool1', args: {} } },
      { timestamp: Date.now(), type: 'lm_response', data: { content: 'response A' } },
    ];

    const trajectoryB: TrajectoryStep[] = [
      { timestamp: Date.now(), type: 'tool_call', data: { name: 'tool1', args: {} } },
      { timestamp: Date.now(), type: 'lm_response', data: { content: 'response B' } },
    ];

    const comparison = model.compare(trajectoryA, trajectoryB);
    expect(comparison).toHaveProperty('rewardA');
    expect(comparison).toHaveProperty('rewardB');
    expect(comparison).toHaveProperty('preferred');
    expect(comparison).toHaveProperty('confidence');
    expect(['A', 'B', 'TIE']).toContain(comparison.preferred);
  });

  it('should predict reward and features', () => {
    const model = new RewardModel();
    const trajectory: TrajectoryStep[] = [
      { timestamp: Date.now(), type: 'tool_call', data: { name: 'calc', args: { op: 'add' } } },
      { timestamp: Date.now(), type: 'lm_response', data: { content: 'result' } },
    ];

    const prediction = model.predict(trajectory);
    expect(prediction).toHaveProperty('reward');
    expect(prediction).toHaveProperty('features');
    expect(prediction.features.toolCallsCount).toBe(1);
  });
});

describe('PolicyOptimizer', () => {
  it('should create optimizer with reward model', () => {
    const rewardModel = new RewardModel();
    const optimizer = new PolicyOptimizer(rewardModel);
    expect(optimizer).toBeDefined();
  });

  it('should add and select strategies', () => {
    const rewardModel = new RewardModel();
    const optimizer = new PolicyOptimizer(rewardModel);

    optimizer.addStrategy('strategy1', new Map([['param1', 'value1']]));
    optimizer.addStrategy('strategy2', new Map([['param2', 'value2']]));

    const selected = optimizer.selectStrategy('test_context');
    expect(['strategy1', 'strategy2', 'default']).toContain(selected);
  });

  it('should record outcomes and update strategy stats', () => {
    const rewardModel = new RewardModel();
    const optimizer = new PolicyOptimizer(rewardModel);

    optimizer.addStrategy('test_strategy');

    const trajectory: TrajectoryStep[] = [
      { timestamp: Date.now(), type: 'tool_call', data: { name: 'tool1', args: {} } },
    ];

    const reward = optimizer.recordOutcome(trajectory, 'test_strategy');
    expect(typeof reward).toBe('number');

    const stats = optimizer.getStrategyStats('test_strategy');
    expect(stats).toBeDefined();
    expect(stats?.avgReward).toBeGreaterThan(0);
  });

  it('should optimize strategies based on history', () => {
    const rewardModel = new RewardModel();
    const optimizer = new PolicyOptimizer(rewardModel);

    optimizer.addStrategy('strategy1');
    optimizer.addStrategy('strategy2');

    for (let i = 0; i < 15; i++) {
      const trajectory: TrajectoryStep[] = [
        { timestamp: Date.now(), type: 'tool_call', data: { name: 'tool1', args: {} } },
      ];
      optimizer.recordOutcome(trajectory, i % 2 === 0 ? 'strategy1' : 'strategy2');
    }

    const updates = optimizer.optimize(10);
    expect(Array.isArray(updates)).toBe(true);
  });

  it('should return all strategy names', () => {
    const rewardModel = new RewardModel();
    const optimizer = new PolicyOptimizer(rewardModel);

    optimizer.addStrategy('strategy1');
    optimizer.addStrategy('strategy2');

    const strategies = optimizer.getAllStrategies();
    expect(strategies).toHaveLength(2);
    expect(strategies).toContain('strategy1');
    expect(strategies).toContain('strategy2');
  });

  it('should get best strategy', () => {
    const rewardModel = new RewardModel();
    const optimizer = new PolicyOptimizer(rewardModel);

    expect(optimizer.getBestStrategy()).toBeNull();

    optimizer.addStrategy('test');
    const best = optimizer.getBestStrategy();
    expect(best).toBe('test');
  });

  it('should reset history', () => {
    const rewardModel = new RewardModel();
    const optimizer = new PolicyOptimizer(rewardModel);

    optimizer.addStrategy('test');
    const trajectory: TrajectoryStep[] = [
      { timestamp: Date.now(), type: 'tool_call', data: { name: 'tool1', args: {} } },
    ];
    optimizer.recordOutcome(trajectory, 'test');

    optimizer.reset();

    const stats = optimizer.getStrategyStats('test');
    expect(stats?.successRate).toBe(0);
    expect(stats?.avgReward).toBe(0);
  });
});

describe('PreferenceCollector - Implicit Detection', () => {
  it('should detect implicit preference from trajectories', () => {
    const collector = new PreferenceCollector();

    const trajectoryA: TrajectoryStep[] = [
      { timestamp: Date.now(), type: 'tool_call', data: { name: 'search', args: {} } },
      { timestamp: Date.now(), type: 'lm_response', data: { content: 'detailed response' } },
    ];

    const trajectoryB: TrajectoryStep[] = [
      { timestamp: Date.now(), type: 'lm_response', data: { content: 'short' } },
    ];

    const preference = collector.detectImplicitPreference(trajectoryA, trajectoryB);
    expect(['A', 'B', 'SKIP']).toContain(preference);
  });

  it('should aggregate multiple preferences', () => {
    const collector = new PreferenceCollector();

    const prefs = [
      { preference: 'A' as const, weight: 1 },
      { preference: 'A' as const, weight: 1 },
      { preference: 'B' as const, weight: 1 },
    ];

    const result = collector.aggregatePreferences(prefs);
    expect(result).toHaveProperty('result');
    expect(result).toHaveProperty('confidence');
    expect(result).toHaveProperty('distribution');
    expect(result.distribution.A).toBeGreaterThan(result.distribution.B);
  });

  it('should handle empty preference aggregation', () => {
    const collector = new PreferenceCollector();
    const result = collector.aggregatePreferences([]);

    expect(result.result).toBe('SKIP');
    expect(result.confidence).toBe(0);
  });

  it('should set and get implicit weight', () => {
    const collector = new PreferenceCollector();

    collector.setImplicitWeight(0.5);
    expect(collector.getImplicitWeight()).toBe(0.5);

    collector.setImplicitWeight(1.5);
    expect(collector.getImplicitWeight()).toBe(1);

    collector.setImplicitWeight(-0.5);
    expect(collector.getImplicitWeight()).toBe(0);
  });
});

describe('RLFPLearner training-data export (G1 golden)', () => {
  const readRows = async (dir: string): Promise<Array<Record<string, unknown>>> => {
    const rows: Array<Record<string, unknown>> = [];
    const walk = async (d: string): Promise<void> => {
      for (const name of await fs.readdir(d)) {
        const p = join(d, name);
        if ((await fs.stat(p)).isDirectory()) await walk(p);
        else if (name.endsWith('.jsonl')) {
          for (const line of (await fs.readFile(p, 'utf-8')).split('\n')) {
            if (line.trim()) rows.push(JSON.parse(line) as Record<string, unknown>);
          }
        }
      }
    };
    await walk(dir);
    return rows;
  };

  const step = (type: string, data: unknown): TrajectoryStep => ({
    timestamp: Date.now(),
    type,
    data,
  });

  it('exports chosen/rejected text, tool calls, and provenance from canned trajectories', async () => {
    const dir = await fs.mkdtemp(join(tmpdir(), 'rlfp-g1-'));
    const learner = new RLFPLearner({ trainingDataPath: dir });
    const result = learner.updateModel({
      trajectoryA: [
        step('llm_prompt', { messages: 'What is 2+2?' }),
        step('tool_call', { name: 'calc', args: { op: 'add' }, content: '4' }),
        step('lm_response', { content: 'The answer is 4.' }),
      ],
      trajectoryB: [
        step('llm_prompt', { messages: 'What is 2+2?' }),
        step('lm_response', { content: 'The answer is 5.' }),
      ],
      preference: 'A',
      timestamp: 123,
      files: { A: 'a.json', B: 'b.json' },
    });

    expect(result).toMatchObject({ success: true, count: 1, excluded: 0 });
    const rows = await readRows(dir);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      chosen: expect.stringContaining('The answer is 4.'),
      rejected: 'The answer is 5.',
      provenance: { preference: 'A', files: { A: 'a.json', B: 'b.json' }, recordedAt: 123 },
    });
    expect(rows[0]!.chosen as string).toContain('<tool_call>calc(');
  });

  it('string addPreference path exports the paired texts, not empty trajectories', async () => {
    const dir = await fs.mkdtemp(join(tmpdir(), 'rlfp-g1-'));
    const learner = new RLFPLearner({ trainingDataPath: dir });
    learner.addPreference('good answer', 'bad answer');

    const result = learner.updateModel(learner.preferences);
    expect(result).toMatchObject({ success: true, count: 1 });
    const rows = await readRows(dir);
    expect(rows[0]).toMatchObject({ chosen: 'good answer', rejected: 'bad answer' });
  });

  it('drainPreferences hands accumulated pairs to the exporter exactly once', async () => {
    const dir = await fs.mkdtemp(join(tmpdir(), 'rlfp-g1-'));
    const learner = new RLFPLearner({ trainingDataPath: dir });
    learner.addPreference('first good', 'first bad');
    learner.addPreference('second good', 'second bad');

    const result = learner.updateModel(learner.drainPreferences());
    expect(result).toMatchObject({ success: true, count: 2, excluded: 0 });
    expect(learner.drainPreferences()).toEqual([]);
    const rows = await readRows(dir);
    expect(rows.map((r) => r.chosen)).toEqual(['first good', 'second good']);
  });

  it('never appends an entry with an empty chosen or rejected completion', async () => {
    const dir = await fs.mkdtemp(join(tmpdir(), 'rlfp-g1-'));
    const learner = new RLFPLearner({ trainingDataPath: dir });
    const result = learner.updateModel({
      trajectoryA: [step('llm_prompt', { messages: 'q?' })],
      trajectoryB: [step('lm_response', { content: 'only this one' })],
      preference: 'A',
      timestamp: 1,
      files: { A: '', B: '' },
    });

    expect(result).toMatchObject({ success: true, count: 0 });
    expect(await readRows(dir)).toEqual([]);
  });

  it('excludes frozen eval-split prompts from the training export (leakage check)', async () => {
    const dir = await fs.mkdtemp(join(tmpdir(), 'rlfp-g1-'));
    const evalKey = JSON.stringify({ messages: 'eval question?' });
    const learner = new RLFPLearner({
      trainingDataPath: dir,
      evalPromptKeys: new Set([evalKey]),
    });
    const pref = (messages: string) => ({
      trajectoryA: [step('llm_prompt', { messages }), step('lm_response', { content: 'yes' })],
      trajectoryB: [step('llm_prompt', { messages }), step('lm_response', { content: 'no' })],
      preference: 'A' as const,
      timestamp: 1,
      files: { A: '', B: '' },
    });

    const result = learner.updateModel([pref('eval question?'), pref('train question?')]);
    expect(result).toMatchObject({ success: true, count: 1, excluded: 1 });
    const rows = await readRows(dir);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.prompt).toEqual({ messages: 'train question?' });
  });
});
