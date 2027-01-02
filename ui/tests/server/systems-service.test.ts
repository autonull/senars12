// @vitest-environment node
import { WebSocket } from 'ws';
import { describe, expect, it } from 'vitest';
import { RLFPLearner } from '@senars/rlfp';
import { createSystemsService, type SystemsRuntime } from '../../src/server/systems-service';
import { createServerProtocolCatalog } from '../../src/server/protocol-server';
import { PROTOCOL_SPECS } from '../../src/client/core/protocol-defs';
import {
  SYSTEMS_STATUS_CHANNELS,
  systemsListedType,
  systemsRequestType,
} from '../../src/shared/systems-status';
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
      getSystemAnalysis: async () => ({
        performance: { ruleExecution: 1.5, memoryUsage: 2048, throughput: 'increasing' },
        resourceUsage: {
          conceptCount: 4,
          avgConceptPriority: 0.6,
          memoryUsage: { heapUsed: 1024, heapTotal: 2048, rss: 4096 },
        },
        patterns: {
          frequentPatterns: [{ term: 'robin --> bird', frequency: 3, avgPriority: 0.7, lastSeen: 100 }],
          inefficientChains: [
            { startTerm: 'a', endTerm: 'b', length: 2, success: true, duration: 1500 },
          ],
          successfulStrategies: ['deduction'],
          taskProcessingPatterns: { avgProcessingTime: 0.5, queueDepth: 0, dropRate: 0 },
          resourceUsage: { highPriorityConcepts: 1, lowPriorityConcepts: 2 },
        },
      }),
      assessQuality: async () => ({
        overall: 0.8,
        coherence: 0.9,
        relevance: 0.7,
        completeness: 0.6,
        timestamp: 12,
      }),
      getCapabilitySnapshot: async () => ({
        timestamp: 13,
        activeRules: ['deduction'],
        activeTools: ['search'],
        lmProviders: ['none'],
        pipelineStages: ['InputNormalizer'],
        memoryState: { concepts: 4, beliefs: 6, episodes: 0 },
      }),
      identifyIssues: async () => ({
        contradictions: [],
        inefficiencies: [
          {
            type: 'slow_inference_chain',
            severity: 'medium',
            description: 'chain slow',
            startTerm: 'a',
            endTerm: 'b',
            duration: 1500,
          },
        ],
        resourceIssues: [{ type: 'high_concept_count', severity: 'high', description: 'too many', value: 4 }],
        performanceIssues: [],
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
    getFocusBag: () => ({
      capacity: 10,
      getTotalWeight: () => 1.5,
      getFocusWeights: () => new Map([['focus-a', 1.5]]),
      all: () => [{ id: 'focus-a', weight: 1.5, tasks: { size: 2 }, memory: { size: 3 } }],
    }),
    getAttachedGames: () => ['snake'],
    getSelfMetaGame: () => ({}),
    getFacultyEngine: () => ({}),
    getFormalizer: () => ({ constructor: { name: 'LmFormalizer' } }),
    getLMClient: () => ({ provider: 'llamacpp', available: true }),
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

  it('reads analysis snapshots and RL baseline catalogs without fabricating values', async () => {
    const runtime = fullRuntime();
    const analysis = await service.analysis(runtime);
    expect(analysis.availability.available).toBe(true);
    expect(analysis.capabilities.snapshot?.memoryState.beliefs).toBe(6);
    expect(analysis.quality.assessment?.overall).toBe(0.8);
    expect(analysis.performance.throughput).toBe('increasing');
    expect(analysis.performance.successfulStrategies).toEqual(['deduction']);
    expect(analysis.patterns.frequentPatterns[0]?.term).toBe('robin --> bird');
    expect(analysis.patterns.inefficientChains[0]?.duration).toBe(1500);
    expect(analysis.resources.highPriorityConcepts).toBe(1);
    expect(analysis.resources.memoryUsage.heapUsed).toBe(1024);
    expect(analysis.issues.inefficiencies[0]?.type).toBe('slow_inference_chain');
    expect(analysis.issues.resourceIssues[0]?.value).toBe(4);

    const absent = await service.analysis(undefined);
    expect(absent.availability.available).toBe(false);
    expect(absent.capabilities.snapshot).toBeNull();
    expect(absent.issues.inefficiencies).toEqual([]);

    const rl = service.rl();
    expect(rl.availability.available).toBe(true);
    expect(rl.algorithms.map((item) => item.id)).toEqual(
      expect.arrayContaining(['epsilon-greedy', 'ucb1', 'q-learning', 'sarsa'])
    );
    expect(rl.algorithms.find((item) => item.id === 'epsilon-greedy')?.config.epsilon).toBe(0.1);
    expect(rl.parityHarness.available).toBe(false);
    expect(rl.parityHarness.reason).toContain('CLI/test runner');
  });

  it('reads live focus bag and game focus state with honest unattached components', () => {
    const runtime = fullRuntime();
    const focus = service.focus(runtime);
    expect(focus.availability.available).toBe(true);
    expect(focus.bag.availability.available).toBe(true);
    expect(focus.bag.capacity).toBe(10);
    expect(focus.bag.totalWeight).toBe(1.5);
    expect(focus.bag.items[0]).toEqual({ id: 'focus-a', weight: 1.5, tasks: 2, memory: 3 });
    expect(focus.games.attached).toEqual(['snake']);
    expect(focus.games.selfMetaGame.available).toBe(true);
    expect(focus.scheduler.available).toBe(false);
    expect(focus.scheduler.reason).toContain('FocusScheduler');
    expect(focus.nalAb.available).toBe(false);
    expect(focus.beliefSeeding.available).toBe(true);

    const absent = service.focus(undefined);
    expect(absent.availability.available).toBe(false);
    expect(absent.bag.items).toEqual([]);
    expect(absent.games.attached).toEqual([]);

    const bare: SystemsRuntime = { getCycleCount: () => 0 };
    const partial = service.focus(bare);
    expect(partial.availability.available).toBe(true);
    expect(partial.bag.availability.available).toBe(false);
    expect(partial.games.availability.available).toBe(false);
  });

  it('lists the faculty catalog and reports engine attachment honestly', () => {
    const runtime = fullRuntime();
    const faculty = service.faculty(runtime);
    expect(faculty.availability.available).toBe(true);
    expect(faculty.engine.available).toBe(true);
    expect(faculty.items.length).toBeGreaterThanOrEqual(20);
    const inference = faculty.items.find((item) => item.name === 'inference');
    expect(inference?.oracleOperation).toBeTruthy();
    expect(inference?.hasFallback).toBe(true);
    expect(inference?.enabled).toBe(true);
    expect(faculty.items.every((item) => item.category && item.description)).toBe(true);

    const unattached = service.faculty({ getCycleCount: () => 0 });
    expect(unattached.availability.available).toBe(true);
    expect(unattached.engine.available).toBe(false);
    expect(unattached.engine.reason).toContain('FacultyEngine');
    expect(unattached.items.length).toBe(faculty.items.length);
  });

  it('reports NL pipeline components and formalizer availability honestly', () => {
    const runtime = fullRuntime();
    const nl = service.nl(runtime);
    expect(nl.availability.available).toBe(true);
    expect(nl.formalizer.availability.available).toBe(true);
    expect(nl.formalizer.kind).toBe('LmFormalizer');
    expect(nl.formalizer.lmAvailable).toBe(true);
    expect(nl.components).toHaveLength(10);
    expect(nl.components.find((item) => item.id === 'nl.formalizer')?.availability.available).toBe(true);
    expect(nl.components.find((item) => item.id === 'nl.classifier')?.availability.available).toBe(true);

    const absent = service.nl(undefined);
    expect(absent.availability.available).toBe(true);
    expect(absent.formalizer.availability.available).toBe(false);
    expect(absent.formalizer.availability.reason).toContain('No NAR runtime');
    expect(absent.components.find((item) => item.id === 'nl.formalizer')?.availability.available).toBe(false);

    const noFormalizer = service.nl({ getCycleCount: () => 0 });
    expect(noFormalizer.formalizer.availability.available).toBe(false);
    expect(noFormalizer.formalizer.availability.reason).toContain('formalizer');
  });

  it('lists premise primitives, pipeline vocabulary and strategy modules', () => {
    const premise = service.premise();
    expect(premise.availability.available).toBe(true);
    expect(premise.primitives.length).toBeGreaterThanOrEqual(8);
    const resolution = premise.primitives.find((item) => item.name === 'resolution');
    expect(resolution?.description).toContain('resolution');
    expect(resolution?.filters).toContain('inheritanceOnly');
    expect(premise.sources.length).toBeGreaterThan(0);
    expect(premise.scorers.length).toBeGreaterThan(0);
    expect(premise.filters).toContain('inheritanceOnly');
    expect(premise.termLink.available).toBe(true);
    expect(premise.prologResolution.available).toBe(true);
    expect(premise.selection.available).toBe(true);
  });

  it('lists all schema contract modules honestly', () => {
    const schema = service.schema();
    expect(schema.availability.available).toBe(true);
    expect(schema.contracts).toHaveLength(10);
    expect(schema.contracts.find((item) => item.id === 'schema.truth')?.source).toBe(
      'packages/schemas/src/truth.ts'
    );
    expect(schema.contracts.every((item) => item.availability.available)).toBe(true);
    expect(schema.contracts.every((item) => item.name && item.description)).toBe(true);
  });

  it('reports UI server transports and detached CLI transports honestly', () => {
    const transport = service.transport();
    expect(transport.availability.available).toBe(true);
    expect(transport.channels).toHaveLength(6);
    const byId = Object.fromEntries(transport.channels.map((channel) => [channel.id, channel]));
    expect(byId['transport.http']?.availability.available).toBe(true);
    expect(byId['transport.ws']?.availability.available).toBe(true);
    expect(byId['transport.cli']?.availability.available).toBe(false);
    expect(byId['transport.cli']?.availability.reason).toContain('separate process');
    expect(byId['transport.irc']?.availability.available).toBe(false);
    expect(byId['transport.mcp']?.availability.available).toBe(false);
    expect(byId['transport.stdio']?.availability.available).toBe(false);
  });

  it('reports live detached transport availability from an attached connection bridge', () => {
    const connections = {
      getConnections: () =>
        new Map([
          [
            'cli-1',
            {
              id: 'cli-1',
              name: 'CLI',
              type: 'cli',
              state: 'connected' as const,
              getStatus: () => ({ state: 'connected' as const, messageCount: 1, errorCount: 0 }),
            },
          ],
          [
            'irc-1',
            {
              id: 'irc-1',
              name: 'IRC',
              type: 'irc',
              state: 'error' as const,
              getStatus: () => ({ state: 'error' as const, messageCount: 0, errorCount: 2 }),
            },
          ],
        ]),
    };
    const transport = service.transport(connections);
    const byId = Object.fromEntries(transport.channels.map((channel) => [channel.id, channel]));
    expect(byId['transport.http']?.availability.available).toBe(true);
    expect(byId['transport.cli']?.availability).toEqual({
      available: true,
      reason: 'Connected connection(s): cli-1.',
    });
    expect(byId['transport.irc']?.availability.available).toBe(false);
    expect(byId['transport.irc']?.availability.reason).toContain('irc-1 (error)');
    expect(byId['transport.mcp']?.availability.reason).toContain('not configured');
  });

  it('registers systems frames with directions and handlers', () => {
    const catalog = createServerProtocolCatalog();
    for (const type of [
      'autonomy.status',
      'self.status',
      'learning.status',
      'rlfp.status',
      'loop.status',
      'analysis.status',
      'rl.status',
      'focus.status',
      'faculty.status',
      'nl.status',
      'premise.status',
      'schema.status',
      'transport.status',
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
      'analysis.statusListed',
      'rl.statusListed',
      'focus.statusListed',
      'faculty.statusListed',
      'nl.statusListed',
      'premise.statusListed',
      'schema.statusListed',
      'transport.statusListed',
    ] as const) {
      expect(PROTOCOL_SPECS[type]?.direction, type).toBe('toClient');
    }
    for (const [id, spec] of Object.entries(PROTOCOL_SPECS)) {
      if (spec.direction !== 'toServer') continue;
      expect(catalog.get(id as never)?.handleServer, id).toBeTypeOf('function');
    }
  });

  it('derives every status channel from the shared descriptor registry', () => {
    const catalog = createServerProtocolCatalog();
    for (const channel of SYSTEMS_STATUS_CHANNELS) {
      const requestType = systemsRequestType(channel);
      const listedType = systemsListedType(channel);
      expect(PROTOCOL_SPECS[requestType]?.direction, requestType).toBe('toServer');
      expect(PROTOCOL_SPECS[requestType]?.label).toBe(`${channel.label} Status`);
      expect(PROTOCOL_SPECS[requestType]?.schema).toBe(channel.request);
      expect(PROTOCOL_SPECS[listedType]?.direction, listedType).toBe('toClient');
      expect(PROTOCOL_SPECS[listedType]?.label).toBe(`${channel.label} Status Listed`);
      expect(PROTOCOL_SPECS[listedType]?.schema).toBe(channel.listed);
      expect(catalog.get(requestType as never)?.handleServer, requestType).toBeTypeOf('function');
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
        'analysis.status',
        'rl.status',
        'focus.status',
        'faculty.status',
        'nl.status',
        'premise.status',
        'schema.status',
        'transport.status',
      ]) {
        ws.send(JSON.stringify({ type }));
      }
      const expected = [
        'autonomy.statusListed',
        'self.statusListed',
        'learning.statusListed',
        'rlfp.statusListed',
        'loop.statusListed',
        'analysis.statusListed',
        'rl.statusListed',
        'focus.statusListed',
        'faculty.statusListed',
        'nl.statusListed',
        'premise.statusListed',
        'schema.statusListed',
        'transport.statusListed',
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
      expect(listed['analysis.statusListed']?.status.availability.available).toBe(false);
      expect(listed['analysis.statusListed']?.status.availability.reason).toContain('No NAR runtime');
      expect(listed['rl.statusListed']?.status.availability.available).toBe(true);
      expect(listed['rl.statusListed']?.status.algorithms.length).toBeGreaterThan(0);
      expect(listed['focus.statusListed']?.status.availability.available).toBe(false);
      expect(listed['focus.statusListed']?.status.availability.reason).toContain('No NAR runtime');
      expect(listed['faculty.statusListed']?.status.availability.available).toBe(true);
      expect(listed['faculty.statusListed']?.status.items.length).toBeGreaterThan(20);
      expect(listed['faculty.statusListed']?.status.engine.available).toBe(false);
      expect(listed['nl.statusListed']?.status.availability.available).toBe(true);
      expect(listed['nl.statusListed']?.status.components).toHaveLength(10);
      expect(listed['nl.statusListed']?.status.formalizer.availability.available).toBe(false);
      expect(listed['premise.statusListed']?.status.availability.available).toBe(true);
      expect(listed['premise.statusListed']?.status.primitives.length).toBeGreaterThan(0);
      expect(listed['schema.statusListed']?.status.availability.available).toBe(true);
      expect(listed['schema.statusListed']?.status.contracts).toHaveLength(10);
      expect(listed['transport.statusListed']?.status.availability.available).toBe(true);
      expect(listed['transport.statusListed']?.status.channels).toHaveLength(6);
      expect(listed['transport.statusListed']?.status.channels.find((c: any) => c.id === 'transport.http')?.availability.available).toBe(true);
      ws.close();
    } finally {
      await server.close();
    }
  });
});
