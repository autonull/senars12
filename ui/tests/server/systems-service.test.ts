// @vitest-environment node
import { WebSocket } from 'ws';
import { describe, expect, it } from 'vitest';
import { RLFPLearner } from '@senars/rlfp';
import { createSystemsService, type SystemsRuntime } from '../../src/server/systems-service';
import { createServerProtocolCatalog } from '../../src/server/protocol-server';
import { PROTOCOL_SPECS } from '../../src/client/core/protocol-defs';
import { startUI } from '../../src/server/index';
import { createAdaptiveBackend } from '../../src/server/backends/adaptive';

const waitFor = async (predicate: () => boolean, timeoutMs = 10_000): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('timed out waiting for condition');
    await new Promise((resolve) => setTimeout(resolve, 10));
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

const autonomyConfig = {
  enabled: true,
  mode: 'stepping' as const,
  hz: 2,
  maxCyclesPerWindow: 50,
  maxWallClockMsPerWindow: 30_000,
  backpressureThreshold: 0.7,
  policies: { heartbeat: true, curiosity: false, consolidation: true },
  curiosity: { maxQuestionsPerWindow: 2, maxConfidence: 0.3 },
  consolidation: { intervalCycles: 20 },
};

const fullRuntime = (): SystemsRuntime => {
  const rlfp = new RLFPLearner({ rng: () => 0.5 });
  return {
    getCycleCount: () => 12,
    getAutonomyStatus: () => ({
      config: autonomyConfig,
      running: true,
      lastTick: { stepped: 2, question: 'unknown?', consolidated: false, halted: 'cycle-budget' },
      ticks: 4,
    }),
    getSelfAnalyzer: () => ({
      isRunning: true,
      querySystemState: () => ({
        reasoningTrace: [
          { timestamp: 10, stepData: { type: 'task_processed', ruleId: 'r1', duration: 2, success: true } },
        ],
        performanceTrend: 'improving',
        currentContext: { memorySize: 3, conceptCount: 4 },
        performanceMonitors: { throughput: 5, memoryUsage: { heapUsed: 1024, heapTotal: 2048 } },
      }),
      getReasoningState: () => ({
        active: true,
        reasoningSteps: 1,
        performance: 'good',
        lastUpdate: 11,
        monitorsActive: 2,
        pendingMetaTasks: 0,
      }),
    }),
    getSchemaInductor: () => ({
      chainPressure: 0.4,
      getSchemas: () => [
        {
          id: 's1',
          template: '?V1:bird → ?V2:animal',
          variables: ['?V1', '?V2'],
          examples: ['bird → animal'],
          confidence: 0.9,
          usageCount: 2,
          lastUsed: 100,
        },
      ],
    }),
    getDerivationChains: () => [[], []],
    getMiningBag: () => ({
      size: 2,
      pressure: 0.3,
      peek: () => [{ rubric: 'conflict', text: 'a --> b', source: 'contradiction', margin: 0.8 }],
    }),
    getEpisodeConsolidator: () => ({ size: 1, pressure: 0.2 }),
    getProposalLog: () => [{}, {}],
    getRLFP: () => rlfp,
  };
};

describe('P2 systems inspection service', () => {
  const service = createSystemsService();

  it('reports absent runtime honestly across every subsystem', () => {
    const autonomy = service.autonomy(undefined);
    expect(autonomy.availability).toMatchObject({ available: false });
    expect(autonomy.availability.reason).toContain('No NAR runtime');
    expect(autonomy.config).toBeNull();
    expect(autonomy.lastTick).toBeNull();

    const self = service.self(undefined);
    expect(self.availability.available).toBe(false);
    expect(self.reasoning).toBeNull();
    expect(self.proposals.availability.available).toBe(false);

    const learning = service.learning(undefined);
    expect(learning.availability.available).toBe(false);
    expect(learning.schemaInduction.availability.available).toBe(false);
    expect(learning.mining.candidates).toEqual([]);

    const rlfp = service.rlfp(undefined);
    expect(rlfp.availability.available).toBe(false);
    expect(rlfp.knobs).toEqual([]);

    const loop = service.loop(undefined);
    expect(loop.availability.available).toBe(true);
    expect(loop.contracts.items.length).toBeGreaterThan(5);
    expect(loop.callSites.items.map((site) => site.id)).toContain('authorize.admission-order');
    expect(loop.records.availability.available).toBe(false);
    expect(loop.selfModel.available).toBe(false);
    expect(loop.vocabulary.recordTypes).toContain('appraisal');
  });

  it('reads live autonomy, self, learning and RLFP state without fabricating values', () => {
    const runtime = fullRuntime();
    const autonomy = service.autonomy(runtime);
    expect(autonomy.availability.available).toBe(true);
    expect(autonomy.config?.mode).toBe('stepping');
    expect(autonomy.running).toBe(true);
    expect(autonomy.ticks).toBe(4);
    expect(autonomy.lastTick?.halted).toBe('cycle-budget');
    expect(autonomy.policyOptimizer.available).toBe(false);
    expect(autonomy.policyOptimizer.reason).toContain('not attached');

    const self = service.self(runtime);
    expect(self.availability.available).toBe(true);
    expect(self.reasoning?.performanceTrend).toBe('improving');
    expect(self.reasoning?.trace[0]).toMatchObject({ type: 'task_processed', ruleId: 'r1', duration: 2 });
    expect(self.reasoning?.heapUsed).toBe(1024);

    const learning = service.learning(runtime, {
      proposals: {
        availability: { available: true },
        items: [
          {
            id: 'p1',
            at: 1,
            kind: 'config',
            title: 'Tune knob',
            rationale: 'higher reward',
            confidence: 0.8,
            status: 'proposed',
            evidence: ['trace-1'],
          },
        ],
        stats: { feedback: 2, proposed: 1, applied: 0, rejected: 0 },
      },
    });
    expect(learning.schemaInduction.availability.available).toBe(true);
    expect(learning.schemaInduction.derivationChains).toBe(2);
    expect(learning.schemaInduction.schemas[0]?.template).toContain('bird');
    expect(learning.mining.candidates[0]?.margin).toBe(0.8);
    expect(learning.episodeConsolidation.size).toBe(1);
    expect(learning.proposals.items[0]?.title).toBe('Tune knob');
    expect(learning.proposalLogCount).toBe(2);
    expect(learning.domainLearners.availability.available).toBe(false);

    const rlfp = service.rlfp(runtime);
    expect(rlfp.availability.available).toBe(true);
    expect(rlfp.knobs.length).toBeGreaterThan(0);
    expect(rlfp.knobs.every((knob) => knob.max >= knob.min)).toBe(true);
    expect(rlfp.policyOptimizer.available).toBe(true);
    expect(rlfp.policyOptimizer.strategies.map((item) => item.name)).toContain('default');
    expect(rlfp.policyOptimizer.bestStrategy).toBeTruthy();
    expect(rlfp.rewardModel.available).toBe(true);
  });

  it('marks disabled optional subsystems unavailable with their config reason', () => {
    const runtime: SystemsRuntime = {
      getCycleCount: () => 1,
      getAutonomyConfig: () => ({ ...autonomyConfig, enabled: false, mode: 'manual' }),
      getRLFP: () => undefined,
      getDerivationChains: () => [],
      getProposalLog: () => [],
    };
    expect(service.autonomy(runtime).availability.available).toBe(true);
    expect(service.self(runtime).availability.reason).toContain('ReasoningAboutReasoning');
    expect(service.learning(runtime).schemaInduction.availability.reason).toContain('SchemaInductor');
    expect(service.learning(runtime).mining.availability.reason).toContain('Hard-negative mining');
    expect(service.rlfp(runtime).availability.reason).toContain('enableRLFP');
  });

  it('registers systems frames with directions and handlers', () => {
    const catalog = createServerProtocolCatalog();
    for (const type of [
      'autonomy.status',
      'self.status',
      'learning.status',
      'rlfp.status',
      'loop.status',
    ] as const) {
      expect(PROTOCOL_SPECS[type]?.direction, type).toBe('toServer');
      expect(catalog.get(type as never)?.handleServer, type).toBeTypeOf('function');
    }
    for (const type of [
      'autonomy.statusListed',
      'self.statusListed',
      'learning.statusListed',
      'rlfp.statusListed',
      'loop.statusListed',
    ] as const) {
      expect(PROTOCOL_SPECS[type]?.direction, type).toBe('toClient');
    }
    for (const [id, spec] of Object.entries(PROTOCOL_SPECS)) {
      if (spec.direction !== 'toServer') continue;
      expect(catalog.get(id as never)?.handleServer, id).toBeTypeOf('function');
    }
  });

  it('serves systems status frames over the real websocket', async () => {
    const server = await startUI(undefined, {
      port: 0,
      backends: [createAdaptiveBackend()],
      activeBackendId: 'adaptive',
    });
    try {
      const { ws, frames } = await connect(server.address().port);
      for (const type of [
        'autonomy.status',
        'self.status',
        'learning.status',
        'rlfp.status',
        'loop.status',
      ]) {
        ws.send(JSON.stringify({ type }));
      }
      const expected = [
        'autonomy.statusListed',
        'self.statusListed',
        'learning.statusListed',
        'rlfp.statusListed',
        'loop.statusListed',
      ];
      await waitFor(() => expected.every((type) => frames.some((frame) => frame.type === type)));
      const listed = Object.fromEntries(frames.map((frame) => [frame.type, frame]));
      expect(listed['autonomy.statusListed']?.status.availability.available).toBe(false);
      expect(listed['autonomy.statusListed']?.status.availability.reason).toBeTruthy();
      expect(listed['self.statusListed']?.status.availability.available).toBe(false);
      expect(listed['learning.statusListed']?.status.availability.available).toBe(false);
      expect(listed['rlfp.statusListed']?.status.availability.available).toBe(false);
      expect(listed['loop.statusListed']?.status.availability.available).toBe(true);
      expect(listed['loop.statusListed']?.status.contracts.items.length).toBeGreaterThan(0);
      ws.close();
    } finally {
      await server.close();
    }
  });
});
