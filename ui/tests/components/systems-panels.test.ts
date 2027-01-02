import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../src/client/components/instrument/systems-panels';
import '../../src/client/components/instrument/lazy-systems-panels';
import { applyServerMessage } from '../../src/client/core/store-bindings';
import {
  $agentBudget,
  $agentDelegations,
  $analysisStatus,
  $autonomyStatus,
  $facultyStatus,
  $focusStatus,
  $knowledgeAudit,
  $nlStatus,
  $premiseStatus,
  $schemaStatus,
  $transportStatus,
  $learningStatus,
  $loopStatus,
  $rlfpStatus,
  $rlStatus,
  $selfStatus,
} from '../../src/client/core/store';
import { frames, startFakeWs, stopFakeWs } from '../framework/utils/fake-ws';

const mount = async <T extends HTMLElement>(tag: string) => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const el = document.createElement(tag) as T & { updateComplete: Promise<boolean> };
  host.appendChild(el);
  await el.updateComplete;
  return { host, el };
};

const autonomyStatus = {
  availability: { available: true },
  config: {
    enabled: true,
    mode: 'stepping',
    hz: 2,
    maxCyclesPerWindow: 50,
    maxWallClockMsPerWindow: 30000,
    backpressureThreshold: 0.7,
    policies: { heartbeat: true, curiosity: false, consolidation: true },
    curiosity: { maxQuestionsPerWindow: 2, maxConfidence: 0.3 },
    consolidation: { intervalCycles: 20 },
  },
  running: true,
  cycle: 12,
  lastTick: { stepped: 2, question: 'unknown?', consolidated: false, halted: 'cycle-budget' },
  ticks: 4,
  policyOptimizer: { available: false, reason: 'AutonomyPolicyOptimizer is not attached to this runtime.' },
};

const selfStatus = {
  availability: { available: true },
  reasoning: {
    running: true,
    active: true,
    performanceTrend: 'improving',
    performance: 'good',
    reasoningSteps: 1,
    monitorsActive: 2,
    pendingMetaTasks: 0,
    lastUpdate: 11,
    throughput: 5,
    memorySize: 3,
    conceptCount: 4,
    heapUsed: 2048,
    heapTotal: 4096,
    trace: [{ timestamp: 10, type: 'task_processed', ruleId: 'r1', duration: 2, success: true }],
  },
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
        shadow: { ok: true, passed: 10, failed: 0, total: 10, typecheckPassed: true, lintPassed: true },
      },
    ],
    stats: { feedback: 2, proposed: 1, applied: 0, rejected: 0 },
  },
  selfMod: { availability: { available: true }, enabled: true, allowedPaths: ['ui/src/client'] },
};

const learningStatus = {
  availability: { available: true },
  schemaInduction: {
    availability: { available: true },
    schemas: [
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
    chainPressure: 0.4,
    derivationChains: 2,
  },
  mining: {
    availability: { available: true },
    size: 2,
    pressure: 0.3,
    candidates: [{ rubric: 'conflict', text: 'a --> b', source: 'contradiction', margin: 0.8 }],
  },
  episodeConsolidation: { availability: { available: true }, size: 1, pressure: 0.2 },
  domainLearners: { availability: { available: false, reason: 'No domain learner registry is attached.' }, domains: [] },
  surprise: { available: false, reason: 'No surprise detector is attached.' },
  proposals: {
    availability: { available: false, reason: 'No learning proposal service is active for this backend.' },
    items: [],
    stats: null,
  },
  proposalLogCount: 2,
};

const rlfpStatus = {
  availability: { available: true },
  trajectoryCount: 7,
  lastOptimizeTime: 50,
  preferenceCount: 1,
  preferences: [
    { preference: 'A', timestamp: 60, files: { A: 'a.json', B: 'b.json' }, stepsA: 3, stepsB: 4 },
  ],
  policyOptimizer: {
    available: true,
    config: {
      explorationRate: 0.1,
      learningRate: 0.01,
      discountFactor: 0.9,
      maxIterations: 1000,
      convergenceThreshold: 0.001,
    },
    strategies: [{ name: 'default', priority: 1, successRate: 0.5, avgReward: 0.4 }],
    bestStrategy: 'default',
  },
  rewardModel: { available: true, featureImportance: [{ feature: 'length', weight: 0.25 }] },
  knobs: [{ name: 'maxDerivationsPerStep', current: 100, min: 10, max: 10000, step: 10 }],
};

const loopStatus = {
  availability: { available: true },
  cycle: 12,
  contracts: {
    availability: { available: true },
    items: [
      {
        id: 'budget-positive',
        name: 'Budget Positive',
        type: 'invariant',
        severity: 'error',
        description: 'Budget must remain positive.',
        tags: ['budget'],
        enabled: true,
      },
    ],
  },
  callSites: {
    availability: { available: true },
    items: [
      {
        id: 'authorize.admission-order',
        file: 'packages/nar/src/nar-execution.ts',
        contains: 'await askSafely(this.decision,',
        query: 'classify',
        axis: 'epistemic',
        position: 'cycle',
        budget: 'decision-derivations',
        timeoutMs: 250,
        rationale: 'Reorders candidates.',
      },
    ],
  },
  records: { availability: { available: false, reason: 'No live loop record store attached.' }, count: 0 },
  selfModel: { available: false, reason: 'No loop self-model manager attached.' },
  vocabulary: {
    contractTypes: ['precondition', 'postcondition'],
    recordTypes: ['iteration', 'repair'],
    appraisalDimensions: ['efficiency', 'safety'],
    decisionAxes: ['epistemic', 'pragmatic'],
    decisionPositions: ['cycle', 'boundary'],
    decisionQueries: ['classify', 'evaluate', 'synthesize'],
  },
};

const analysisStatus = {
  availability: { available: true },
  capabilities: {
    availability: { available: true },
    snapshot: {
      timestamp: 13,
      activeRules: ['deduction'],
      activeTools: ['search'],
      lmProviders: ['none'],
      pipelineStages: ['InputNormalizer'],
      memoryState: { concepts: 4, beliefs: 6, episodes: 0 },
    },
  },
  quality: {
    availability: { available: true },
    assessment: { overall: 0.8, coherence: 0.9, relevance: 0.7, completeness: 0.6, timestamp: 12 },
  },
  performance: {
    availability: { available: true },
    ruleExecution: 1.5,
    memoryUsage: 2048,
    throughput: 'increasing',
    successfulStrategies: ['deduction'],
    taskProcessing: { avgProcessingTime: 0.5, queueDepth: 0, dropRate: 0 },
  },
  patterns: {
    availability: { available: true },
    frequentPatterns: [{ term: 'robin --> bird', frequency: 3, avgPriority: 0.7, lastSeen: 100 }],
    inefficientChains: [{ startTerm: 'a', endTerm: 'b', length: 2, success: true, duration: 1500 }],
  },
  resources: {
    availability: { available: true },
    conceptCount: 4,
    avgConceptPriority: 0.6,
    highPriorityConcepts: 1,
    lowPriorityConcepts: 2,
    memoryUsage: { heapUsed: 1024, heapTotal: 2048, rss: 4096 },
  },
  issues: {
    availability: { available: true },
    contradictions: [],
    inefficiencies: [
      { type: 'slow_inference_chain', severity: 'medium', description: 'chain slow', duration: 1500 },
    ],
    resourceIssues: [{ type: 'high_concept_count', severity: 'high', description: 'too many', value: 4 }],
    performanceIssues: [],
  },
};

const rlStatus = {
  availability: { available: true },
  algorithms: [
    {
      id: 'epsilon-greedy',
      name: 'Epsilon-Greedy (ε=0.1)',
      algorithm: 'epsilon-greedy',
      habitatType: 'bandit',
      config: { numArms: 3, epsilon: 0.1, seed: 123 },
      available: true,
    },
  ],
  parityHarness: {
    available: false,
    reason: 'RL parity harness is a CLI/test runner; no live harness is attached to this runtime.',
  },
};

const focusStatus = {
  availability: { available: true },
  focus: { available: true },
  bag: {
    availability: { available: true },
    capacity: 10,
    totalWeight: 1.5,
    items: [{ id: 'focus-a', weight: 1.5, tasks: 2, memory: 3 }],
  },
  games: {
    availability: { available: true },
    attached: ['snake'],
    selfMetaGame: { available: true },
  },
  scheduler: { available: false, reason: 'No live FocusScheduler is attached to this runtime.' },
  tree: { available: false, reason: 'No live FocusTree is attached to this runtime.' },
  metaFocus: { available: false, reason: 'No live MetaFocus is attached to this runtime.' },
  nalAb: { available: false, reason: 'NAL A/B testing is a CLI/test harness; no live run is attached.' },
  schemaStore: { available: false, reason: 'No live SchemaStore is attached to this runtime.' },
  beliefSeeding: { available: true, reason: 'Pure focus library function; invoked during focus steps.' },
  episodeSchemas: { available: true, reason: 'Pure focus library function; invoked during episode consolidation.' },
};

const facultyStatus = {
  availability: { available: true },
  engine: {
    available: false,
    reason: 'No live FacultyEngine is attached to this runtime; the catalog is read-only.',
  },
  items: [
    {
      name: 'inference',
      description: 'Deductive inference over beliefs',
      category: 'reasoning',
      oracleOperation: 'inference',
      hasFallback: true,
      enabled: true,
      priority: 1,
      budgetCost: 1,
      maxConcurrency: 4,
      timeoutMs: 30000,
    },
    {
      name: 'grounding',
      description: 'Ground terms in perception',
      category: 'perception',
      oracleOperation: 'grounding',
      hasFallback: false,
      enabled: true,
      priority: 2,
      budgetCost: 1,
      maxConcurrency: 2,
      timeoutMs: 5000,
    },
  ],
};

const nlStatus = {
  availability: { available: true },
  formalizer: { availability: { available: true }, kind: 'LmFormalizer', lmAvailable: true },
  components: [
    {
      id: 'nl.classifier',
      name: 'Input classifier',
      description: 'Classifies input.',
      availability: { available: true, reason: 'Library module; no live state attached.' },
    },
    {
      id: 'nl.formalizer',
      name: 'Formalizer',
      description: 'Converts natural language.',
      availability: { available: true },
    },
  ],
};

const premiseStatus = {
  availability: { available: true },
  primitives: [
    {
      name: 'resolution',
      description: 'Inheritance-focused resolution strategy',
      sampleSize: 15,
      limit: 5,
      filters: ['inheritanceOnly'],
    },
    {
      name: 'goal-driven',
      description: 'Prioritize high-confidence beliefs related to goals',
      sampleSize: 20,
      limit: 5,
      filters: [{ highConfidence: 0.7 }],
    },
  ],
  sources: ['concepts', 'bag'],
  scorers: ['priority', 'recency'],
  filters: ['inheritanceOnly', 'sharedAtoms'],
  termLink: { available: true, reason: 'Library strategies; no live selection attached.' },
  prologResolution: { available: true, reason: 'Library strategy; no live selection attached.' },
  selection: { available: true, reason: 'Library strategies; no live selection attached.' },
};

const schemaStatus = {
  availability: { available: true },
  contracts: [
    {
      id: 'schema.truth',
      name: 'Truth Schema',
      description: 'Validates truth values and source quality.',
      source: 'packages/schemas/src/truth.ts',
      availability: { available: true, reason: 'Schema contract module; no live state attached.' },
    },
    {
      id: 'schema.task',
      name: 'Task Schema',
      description: 'Validates task types and punctuation.',
      source: 'packages/schemas/src/task.ts',
      availability: { available: true, reason: 'Schema contract module; no live state attached.' },
    },
  ],
};

const transportStatus = {
  availability: { available: true },
  channels: [
    {
      id: 'transport.http',
      name: 'HTTP transport',
      description: 'HTTP/REST transport for remote access.',
      availability: { available: true, reason: 'UI server serves HTTP/REST endpoints while running.' },
    },
    {
      id: 'transport.cli',
      name: 'CLI transport',
      description: 'Command-line interface transport.',
      availability: { available: false, reason: 'CLI REPL runs in a separate process.' },
    },
  ],
};

describe('P2 systems inspector panels', () => {
  beforeEach(() => {
    startFakeWs();
    $autonomyStatus.set(null);
    $selfStatus.set(null);
    $learningStatus.set(null);
    $rlfpStatus.set(null);
    $loopStatus.set(null);
    $analysisStatus.set(null);
    $rlStatus.set(null);
    $focusStatus.set(null);
    $facultyStatus.set(null);
    $nlStatus.set(null);
    $premiseStatus.set(null);
    $schemaStatus.set(null);
    $transportStatus.set(null);
    $agentBudget.set(null);
    $agentDelegations.set([]);
    $knowledgeAudit.set([]);
  });

  afterEach(() => stopFakeWs());

  it('mounts each panel, requests its snapshot and shows honest loading state', async () => {
    for (const [tag, type] of [
      ['s-autonomy-panel', 'autonomy.status'],
      ['s-self-panel', 'self.status'],
      ['s-learning-panel', 'learning.status'],
      ['s-rlfp-panel', 'rlfp.status'],
      ['s-loop-panel', 'loop.status'],
      ['s-analysis-panel', 'analysis.status'],
      ['s-rl-panel', 'rl.status'],
      ['s-focus-panel', 'focus.status'],
      ['s-faculty-panel', 'faculty.status'],
      ['s-nl-panel', 'nl.status'],
      ['s-premise-panel', 'premise.status'],
      ['s-schema-panel', 'schema.status'],
      ['s-transport-panel', 'transport.status'],
    ] as const) {
      const { host, el } = await mount(tag);
      expect(frames).toContainEqual({ type });
      expect(el.shadowRoot?.querySelector('s-empty-state')).toBeTruthy();
      host.remove();
    }
  });

  it('exposes descriptor-bound snapshots through the surface test API', async () => {
    const { host } = await mount('s-autonomy-panel');
    $autonomyStatus.set(autonomyStatus as never);
    const api = (
      window as unknown as { __testApi: Record<string, { snapshot: () => Record<string, unknown> }> }
    ).__testApi['autonomy-panel']!;
    expect(api.snapshot().status).toEqual(autonomyStatus);
    host.remove();
  });

  it('lazy wrapper loads the inspector chunk on mount', async () => {
    const { host, el } = await mount('lazy-autonomy-panel');
    const deadline = Date.now() + 2000;
    while (!el.shadowRoot?.querySelector('s-autonomy-panel') && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 5));
      await el.updateComplete;
    }
    expect(el.shadowRoot?.querySelector('s-autonomy-panel')).toBeTruthy();
    host.remove();
  });

  it('renders autonomy mode, policies, last tick and halt reason', async () => {
    const { host, el } = await mount('s-autonomy-panel');
    applyServerMessage({ type: 'autonomy.statusListed', status: autonomyStatus });
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-action="autonomy-mode"]')?.textContent).toBe('stepping');
    expect(el.shadowRoot?.querySelector('[data-policy="curiosity"]')?.textContent).toContain('off');
    expect(el.shadowRoot?.querySelector('[data-action="autonomy-halt-reason"]')?.textContent).toContain('cycle-budget');
    expect(el.shadowRoot?.querySelector('[data-action="autonomy-optimizer-reason"]')?.textContent).toContain('not attached');
    host.remove();
  });

  it('renders self metrics, proposals, shadow CI, and routes apply/reject through learning gates', async () => {
    const { host, el } = await mount('s-self-panel');
    applyServerMessage({ type: 'self.statusListed', status: selfStatus });
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-action="self-performance"]')?.textContent).toBe('improving');
    expect(el.shadowRoot?.querySelector('[data-action="self-trace-row"]')?.textContent).toContain('r1');
    expect(el.shadowRoot?.querySelector('[data-shadow-ci]')?.textContent).toContain('tests 10/10');
    expect(el.shadowRoot?.querySelector('[data-action="selfmod-state"]')?.textContent).toContain('ui/src/client');

    frames.length = 0;
    (el.shadowRoot?.querySelector('[data-action="self-proposal-apply"]') as HTMLButtonElement).click();
    expect(frames).toContainEqual({ type: 'learning.decide', id: 'p1', decision: 'apply' });
    (el.shadowRoot?.querySelector('[data-action="self-proposal-reject"]') as HTMLButtonElement).click();
    expect(frames).toContainEqual({ type: 'learning.decide', id: 'p1', decision: 'reject' });

    frames.length = 0;
    (el.shadowRoot?.querySelector('[data-action="self-audit-refresh"]') as HTMLButtonElement).click();
    expect(frames).toContainEqual({ type: 'knowledge.audit' });

    applyServerMessage({
      type: 'knowledge.audited',
      entries: [
        { id: 'a1', at: 1, term: 'robin --> bird', action: 'promote', ok: true, undoable: true, undone: false },
      ],
    });
    await el.updateComplete;
    frames.length = 0;
    (el.shadowRoot?.querySelector('[data-action="self-audit-undo"]') as HTMLButtonElement).click();
    expect(frames).toContainEqual({ type: 'knowledge.undo', id: 'a1' });
    host.remove();
  });

  it('renders learning schemas, mining reports and honest unavailable proposals', async () => {
    const { host, el } = await mount('s-learning-panel');
    applyServerMessage({ type: 'learning.statusListed', status: learningStatus });
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-action="learning-schema-row"]')?.textContent).toContain('bird');
    expect(el.shadowRoot?.querySelector('[data-action="learning-mining-row"]')?.textContent).toContain('a --> b');
    expect(el.shadowRoot?.querySelector('[data-action="learning-proposals-reason"]')?.textContent).toContain('No learning proposal service');
    expect(el.shadowRoot?.textContent).toContain('Kernel proposal log: 2');
    host.remove();
  });

  it('renders RLFP diagnostics, preferences and read-only knobs', async () => {
    const { host, el } = await mount('s-rlfp-panel');
    applyServerMessage({ type: 'rlfp.statusListed', status: rlfpStatus });
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-action="rlfp-trajectories"]')?.textContent).toBe('7');
    expect(el.shadowRoot?.querySelector('[data-strategy="default"]')?.textContent).toContain('0.500');
    expect(el.shadowRoot?.querySelector('[data-action="rlfp-preference-row"]')?.textContent).toContain('a.json');
    expect(el.shadowRoot?.querySelector('[data-knob="maxDerivationsPerStep"]')?.textContent).toContain('100');
    host.remove();
  });

  it('renders loop contracts, decision call sites and honest record availability', async () => {
    const { host, el } = await mount('s-loop-panel');
    applyServerMessage({ type: 'loop.statusListed', status: loopStatus });
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-contract="budget-positive"]')?.textContent).toContain('Budget must remain positive');
    expect(el.shadowRoot?.querySelector('[data-call-site="authorize.admission-order"]')?.textContent).toContain('decision-derivations');
    expect(el.shadowRoot?.querySelector('[data-action="loop-records-reason"]')?.textContent).toContain('No live loop record store');
    expect(el.shadowRoot?.querySelector('[data-action="loop-governance-budget-reason"]')?.textContent).toContain('No governance budget');
    expect(el.shadowRoot?.querySelector('[data-action="loop-delegation-reason"]')?.textContent).toContain('peer cooperation');
    expect(el.shadowRoot?.querySelector('[data-action="loop-economy-reason"]')?.textContent).toContain('Economy');
    host.remove();
  });

  it('inspects governance budget, decisions and delegations read-only', async () => {
    const { host, el } = await mount('s-loop-panel');
    applyServerMessage({ type: 'loop.statusListed', status: loopStatus });
    await el.updateComplete;
    frames.length = 0;
    (el.shadowRoot?.querySelector('[data-action="loop-governance-budget"]') as HTMLButtonElement).click();
    (el.shadowRoot?.querySelector('[data-action="loop-governance-decisions"]') as HTMLButtonElement).click();
    (el.shadowRoot?.querySelector('[data-action="loop-delegations"]') as HTMLButtonElement).click();
    expect(frames).toContainEqual({ type: 'governance.budget' });
    expect(frames).toContainEqual({ type: 'governance.decisions' });
    expect(frames).toContainEqual({ type: 'delegation.list' });

    applyServerMessage({
      type: 'governance.budgeted',
      runId: 'run-1',
      budget: { maxSteps: 10, maxTokens: 1000, usedSteps: 4, usedTokens: 250, pressure: 0.25 },
      decisions: [{ at: 1, runId: 'run-1', kind: 'budget.warn', reason: 'token pressure high' }],
    });
    applyServerMessage({
      type: 'delegation.listed',
      delegations: [
        {
          plan: {
            parentId: 'p1',
            childId: 'c1',
            role: 'researcher',
            task: 'inspect sources',
            depth: 1,
            maxSteps: 5,
            instruction: 'read only',
          },
          status: 'running',
        },
      ],
    });
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-action="loop-governance-budget-snapshot"]')?.textContent).toContain(
      '250/1000'
    );
    expect(el.shadowRoot?.querySelector('[data-action="loop-governance-decision"]')?.textContent).toContain(
      'token pressure high'
    );
    expect(el.shadowRoot?.querySelector('[data-action="loop-delegation-row"]')?.textContent).toContain(
      'inspect sources'
    );
    host.remove();
  });

  it('renders analysis snapshots, quality, patterns, resources and issues', async () => {
    const { host, el } = await mount('s-analysis-panel');
    applyServerMessage({ type: 'analysis.statusListed', status: analysisStatus });
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-action="analysis-rules"]')?.textContent).toContain('deduction');
    expect(el.shadowRoot?.querySelector('[data-action="analysis-memory"]')?.textContent).toContain('6 beliefs');
    expect(el.shadowRoot?.querySelector('[data-action="analysis-quality-overall"]')?.textContent).toBe('0.80');
    expect(el.shadowRoot?.querySelector('[data-action="analysis-performance"]')?.textContent).toContain('increasing');
    expect(el.shadowRoot?.querySelector('[data-action="analysis-pattern-row"]')?.textContent).toContain('robin --> bird');
    expect(el.shadowRoot?.querySelector('[data-action="analysis-issue-row"]')?.textContent).toContain('slow_inference_chain');
    host.remove();
  });

  it('renders RL baseline configs and honest parity harness availability', async () => {
    const { host, el } = await mount('s-rl-panel');
    applyServerMessage({ type: 'rl.statusListed', status: rlStatus });
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-algorithm="epsilon-greedy"]')?.textContent).toContain('epsilon=0.1');
    expect(el.shadowRoot?.querySelector('[data-action="rl-parity-reason"]')?.textContent).toContain('CLI/test runner');
    host.remove();
  });

  it('renders live focus bag, attached games and honest unattached component reasons', async () => {
    const { host, el } = await mount('s-focus-panel');
    applyServerMessage({ type: 'focus.statusListed', status: focusStatus });
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-action="focus-bag-summary"]')?.textContent).toContain('capacity 10');
    expect(el.shadowRoot?.querySelector('[data-focus-id="focus-a"]')?.textContent).toContain('1.500');
    expect(el.shadowRoot?.querySelector('[data-action="focus-games"]')?.textContent).toContain('snake');
    expect(el.shadowRoot?.querySelector('[data-component="scheduler"]')?.textContent).toContain('FocusScheduler');
    expect(el.shadowRoot?.querySelector('[data-component="belief-seeding"]')?.textContent).toContain('available');
    host.remove();
  });

  it('renders faculty catalog specs, engine availability and category filtering', async () => {
    const { host, el } = await mount('s-faculty-panel');
    applyServerMessage({ type: 'faculty.statusListed', status: facultyStatus });
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-action="faculty-engine-reason"]')?.textContent).toContain(
      'FacultyEngine'
    );
    expect(el.shadowRoot?.querySelector('[data-faculty="inference"]')?.textContent).toContain('oracle: inference');
    expect(el.shadowRoot?.querySelector('[data-faculty="grounding"]')?.textContent).toContain('fallback none');

    const select = el.shadowRoot?.querySelector('[data-filter="faculty-category"]') as HTMLSelectElement;
    select.value = 'perception';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-faculty="grounding"]')).toBeTruthy();
    expect(el.shadowRoot?.querySelector('[data-faculty="inference"]')).toBeNull();
    host.remove();
  });

  it('renders NL formalizer state and pipeline components', async () => {
    const { host, el } = await mount('s-nl-panel');
    applyServerMessage({ type: 'nl.statusListed', status: nlStatus });
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-action="nl-formalizer-kind"]')?.textContent).toBe(
      'LmFormalizer'
    );
    expect(el.shadowRoot?.querySelector('[data-action="nl-formalizer-lm"]')?.textContent).toContain(
      'available'
    );
    expect(el.shadowRoot?.querySelector('[data-component="nl.classifier"]')?.textContent).toContain(
      'Input classifier'
    );
    expect(el.shadowRoot?.querySelector('[data-component="nl.formalizer"]')?.textContent).toContain(
      'Formalizer'
    );
    host.remove();
  });

  it('renders premise primitives, vocabulary and strategy modules', async () => {
    const { host, el } = await mount('s-premise-panel');
    applyServerMessage({ type: 'premise.statusListed', status: premiseStatus });
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-primitive="resolution"]')?.textContent).toContain(
      'inheritanceOnly'
    );
    expect(el.shadowRoot?.querySelector('[data-primitive="goal-driven"]')?.textContent).toContain(
      'highConfidence:0.7'
    );
    expect(el.shadowRoot?.querySelector('[data-action="premise-sources"]')?.textContent).toContain(
      'concepts'
    );
    expect(el.shadowRoot?.querySelector('[data-module="term-link"]')?.textContent).toContain(
      'available'
    );
    host.remove();
  });

  it('renders schema contract modules and sources', async () => {
    const { host, el } = await mount('s-schema-panel');
    applyServerMessage({ type: 'schema.statusListed', status: schemaStatus });
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-schema="schema.truth"]')?.textContent).toContain(
      'packages/schemas/src/truth.ts'
    );
    expect(el.shadowRoot?.querySelector('[data-schema="schema.task"]')?.textContent).toContain(
      'Task Schema'
    );
    host.remove();
  });

  it('renders transport channels and honest detached reasons', async () => {
    const { host, el } = await mount('s-transport-panel');
    applyServerMessage({ type: 'transport.statusListed', status: transportStatus });
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-channel="transport.http"]')?.textContent).toContain(
      'available'
    );
    expect(el.shadowRoot?.querySelector('[data-channel="transport.cli"]')?.textContent).toContain(
      'separate process'
    );
    host.remove();
  });

  it('shows explicit unavailable reasons instead of fabricated statistics', async () => {
    const { host, el } = await mount('s-rlfp-panel');
    applyServerMessage({
      type: 'rlfp.statusListed',
      status: {
        availability: { available: false, reason: 'RLFP learner is not configured (enableRLFP is false).' },
        trajectoryCount: 0,
        lastOptimizeTime: null,
        preferenceCount: 0,
        preferences: [],
        policyOptimizer: { available: false, config: null, strategies: [], bestStrategy: null },
        rewardModel: { available: false, featureImportance: [] },
        knobs: [],
      },
    });
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('s-empty-state')?.getAttribute('description')).toContain('enableRLFP');
    expect(el.shadowRoot?.querySelector('[data-action="rlfp-trajectories"]')).toBeNull();
    host.remove();
  });
});
