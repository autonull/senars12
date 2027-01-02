import type {
  AnalysisStatus,
  AutonomyStatus,
  FacultyStatus,
  FocusStatus,
  ImprovementProposal,
  LearningStats,
  LearningStatus,
  LoopStatus,
  NlStatus,
  PremiseStatus,
  RlStatus,
  SchemaStatus,
  RlfpStatus,
  TransportStatus,
  SelfStatus,
  SystemsAvailability,
} from '@senars/protocol/index';
import { CORE_FACULTIES } from '@senars/faculties';
import { BASELINE_ARM_CONFIGS } from '@senars/rl';
import {
  PREMISE_FILTER_NAMES,
  PREMISE_SCORER_NAMES,
  PREMISE_SOURCE_NAMES,
} from '@senars/strategies/premise/config';
import { PREMISE_PRIMITIVES } from '@senars/strategies/premise/selection-strategies';
import { DECISION_AXES, DECISION_CALL_SITES, DECISION_POSITIONS, DECISION_QUERIES } from '@senars/decision/call-sites';
import { APPRAISAL_DIMENSIONS } from '@senars/loop/appraisal-types';
import { CONTRACT_TYPES, createContractRegistry } from '@senars/loop/contract';
import { RECORD_TYPES } from '@senars/loop/record';

interface AutonomyTickLike {
  stepped: number;
  question: string | null;
  consolidated: boolean;
  halted: string | null;
}

interface AutonomyConfigLike {
  enabled: boolean;
  mode: 'manual' | 'stepping' | 'continuous';
  hz: number;
  maxCyclesPerWindow: number;
  maxWallClockMsPerWindow: number;
  backpressureThreshold: number;
  policies: { heartbeat: boolean; curiosity: boolean; consolidation: boolean };
  curiosity: { maxQuestionsPerWindow: number; maxConfidence: number };
  consolidation: { intervalCycles: number };
}

interface AutonomyRuntime {
  getAutonomyStatus?: () => {
    config: AutonomyConfigLike;
    running: boolean;
    lastTick: AutonomyTickLike | null;
    ticks: number;
  };
  getAutonomyConfig?: () => AutonomyConfigLike;
  getCycleCount?: () => number;
}

interface AnalysisIssueLike {
  type: string;
  severity: string;
  description: string;
  value?: number;
  percentile?: number;
  startTerm?: string;
  endTerm?: string;
  length?: number;
  success?: boolean;
  duration?: number;
}

interface AnalysisSystemAnalysis {
  performance?: { ruleExecution: number; memoryUsage: number; throughput: string };
  resourceUsage?: {
    conceptCount: number;
    avgConceptPriority: number;
    memoryUsage?: { heapUsed?: number; heapTotal?: number; rss?: number };
  };
  patterns?: {
    frequentPatterns?: Array<{ term: string; frequency: number; avgPriority: number; lastSeen: number }>;
    inefficientChains?: Array<{
      startTerm: string;
      endTerm: string;
      length: number;
      success: boolean;
      duration: number;
    }>;
    successfulStrategies?: string[];
    taskProcessingPatterns?: { avgProcessingTime: number; queueDepth: number; dropRate: number };
    resourceUsage?: { highPriorityConcepts: number; lowPriorityConcepts: number };
  };
}

interface ReasoningRuntime {
  isRunning?: boolean;
  querySystemState?: () => {
    reasoningTrace?: unknown[];
    performanceTrend?: string;
    currentContext?: { memorySize?: number; conceptCount?: number };
    performanceMonitors?: { throughput?: number; memoryUsage?: { heapUsed?: number; heapTotal?: number } };
  };
  getReasoningState?: () => {
    active: boolean;
    reasoningSteps: number;
    performance: string;
    lastUpdate: number;
    monitorsActive: number;
    pendingMetaTasks: number;
  };
  getSystemAnalysis?: () => Promise<AnalysisSystemAnalysis>;
  assessQuality?: () => Promise<{
    overall: number;
    coherence: number;
    relevance: number;
    completeness: number;
    timestamp: number;
  }>;
  getCapabilitySnapshot?: () => Promise<{
    timestamp: number;
    activeRules: string[];
    activeTools: string[];
    lmProviders: string[];
    pipelineStages: string[];
    memoryState: { concepts: number; beliefs: number; episodes: number };
  }>;
  identifyIssues?: () => Promise<{
    contradictions?: AnalysisIssueLike[];
    inefficiencies?: AnalysisIssueLike[];
    resourceIssues?: AnalysisIssueLike[];
    performanceIssues?: AnalysisIssueLike[];
  }>;
}

interface SchemaInductorLike {
  getSchemas?: () => Array<{
    id: string;
    template: string;
    variables: string[];
    examples: string[];
    confidence: number;
    usageCount: number;
    lastUsed: number;
  }>;
  chainPressure?: number;
}

interface MiningBagLike {
  size?: number;
  pressure?: number;
  peek?: () => Array<{ rubric: string; text: string; source: 'contradiction' | 'error-episode'; margin?: number }>;
}

interface ConsolidatorLike {
  size?: number;
  pressure?: number;
}

interface RlfpLike {
  trajectoryCount?: number;
  lastOptimizeTime?: number;
  preferences?: Array<{
    preference: 'A' | 'B' | 'SKIP';
    timestamp: number;
    files: { A: string; B: string };
    trajectoryA?: unknown[];
    trajectoryB?: unknown[];
  }>;
  getTunableKnobs?: () => Record<string, { current: number; min: number; max: number; step: number }>;
  policyOptimizerPublic?: {
    getConfig?: () => Record<string, number>;
    getAllStrategies?: () => string[];
    getStrategyStats?: (name: string) => {
      name?: string;
      priority?: number;
      successRate?: number;
      avgReward?: number;
    } | null;
    getBestStrategy?: () => string | null;
  };
  rewardModelPublic?: { getFeatureImportance?: () => Map<string, number> };
}

interface FocusBagLike {
  capacity?: number;
  getTotalWeight?: () => number;
  getFocusWeights?: () => Map<string, number>;
  all?: () => Array<{
    id: string;
    weight?: number;
    tasks?: { size: number };
    memory?: { size: number };
  }>;
}

export interface SystemsRuntime {
  getAutonomyStatus?: AutonomyRuntime['getAutonomyStatus'];
  getAutonomyConfig?: AutonomyRuntime['getAutonomyConfig'];
  getCycleCount?: () => number;
  getSelfAnalyzer?: () => ReasoningRuntime | undefined;
  getSchemaInductor?: () => SchemaInductorLike | undefined;
  getDerivationChains?: (limit?: number) => readonly unknown[];
  getMiningBag?: () => MiningBagLike | undefined;
  getEpisodeConsolidator?: () => ConsolidatorLike | undefined;
  getProposalLog?: () => readonly unknown[];
  getRLFP?: () => RlfpLike | undefined;
  getFocusBag?: () => FocusBagLike | undefined;
  getAttachedGames?: () => string[];
  getSelfMetaGame?: () => unknown;
  getFacultyEngine?: () => unknown;
  getFormalizer?: () => { constructor?: { name?: string } } | undefined;
  getLMClient?: () => { provider?: string; available?: boolean } | undefined;
}

export interface SystemsProposalSnapshot {
  availability: SystemsAvailability;
  items: ImprovementProposal[];
  stats: LearningStats | null;
}

export interface SystemsSelfModSnapshot {
  availability: SystemsAvailability;
  enabled: boolean;
  allowedPaths: string[];
}

export interface SystemsExtras {
  proposals?: SystemsProposalSnapshot;
  selfMod?: SystemsSelfModSnapshot;
}

const unavailable = (reason: string): SystemsAvailability => ({ available: false, reason });

const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const optionalString = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined;

const mapTrace = (trace: unknown[] = []) =>
  trace.slice(-10).map((raw) => {
    const step = raw as { timestamp?: unknown; stepData?: Record<string, unknown> };
    const data = step.stepData ?? {};
    return {
      ...(typeof step.timestamp === 'number' ? { timestamp: step.timestamp } : {}),
      ...(optionalString(data.type) ? { type: String(data.type) } : {}),
      ...(optionalString(data.ruleId) ? { ruleId: String(data.ruleId) } : {}),
      ...(typeof data.duration === 'number' ? { duration: data.duration } : {}),
      ...(typeof data.success === 'boolean' ? { success: data.success } : {}),
      ...(optionalString(data.startTerm) ? { startTerm: String(data.startTerm) } : {}),
      ...(optionalString(data.endTerm) ? { endTerm: String(data.endTerm) } : {}),
      ...(optionalString(data.error) ? { error: String(data.error) } : {}),
    };
  });

export function autonomyStatus(runtime?: SystemsRuntime): AutonomyStatus {
  const base = {
    config: null,
    running: false,
    cycle: runtime?.getCycleCount?.() ?? 0,
    lastTick: null,
    ticks: 0,
    policyOptimizer: {
      available: false,
      reason: 'AutonomyPolicyOptimizer is not attached to this runtime.',
    },
  };
  if (!runtime) return { availability: unavailable('No NAR runtime is active.'), ...base };
  try {
    const snapshot = runtime.getAutonomyStatus?.();
    const config = snapshot?.config ?? runtime.getAutonomyConfig?.();
    if (!config) return { availability: unavailable('Autonomy config is not exposed by this runtime.'), ...base };
    return {
      availability: { available: true },
      config: {
        enabled: config.enabled,
        mode: config.mode,
        hz: config.hz,
        maxCyclesPerWindow: config.maxCyclesPerWindow,
        maxWallClockMsPerWindow: config.maxWallClockMsPerWindow,
        backpressureThreshold: config.backpressureThreshold,
        policies: { ...config.policies },
        curiosity: { ...config.curiosity },
        consolidation: { ...config.consolidation },
      },
      running: snapshot?.running ?? false,
      cycle: runtime.getCycleCount?.() ?? 0,
      lastTick: snapshot?.lastTick ?? null,
      ticks: snapshot?.ticks ?? 0,
      policyOptimizer: {
        available: false,
        reason: 'AutonomyPolicyOptimizer is not attached to this runtime.',
      },
    };
  } catch (error) {
    return { availability: unavailable(`Autonomy inspection failed: ${reasonOf(error)}`), ...base };
  }
}

export function selfStatus(runtime?: SystemsRuntime, extras: SystemsExtras = {}): SelfStatus {
  const proposals = extras.proposals ?? {
    availability: unavailable('No learning proposal service is active for this backend.'),
    items: [],
    stats: null,
  };
  const selfMod = extras.selfMod ?? {
    availability: unavailable('Self-modification status is unavailable for this backend.'),
    enabled: false,
    allowedPaths: [],
  };
  if (!runtime) {
    return {
      availability: unavailable('No NAR runtime is active.'),
      reasoning: null,
      proposals,
      selfMod,
    };
  }
  const analyzer = runtime.getSelfAnalyzer?.();
  if (!analyzer) {
    return {
      availability: unavailable('ReasoningAboutReasoning is not enabled on this runtime.'),
      reasoning: null,
      proposals,
      selfMod,
    };
  }
  try {
    const state = analyzer.querySystemState?.() ?? {};
    const reasoning = analyzer.getReasoningState?.();
    const monitor = state.performanceMonitors ?? {};
    const context = state.currentContext ?? {};
    const usage = monitor.memoryUsage;
    return {
      availability: { available: true },
      reasoning: {
        running: Boolean(analyzer.isRunning),
        active: reasoning?.active ?? false,
        performanceTrend: state.performanceTrend ?? 'unknown',
        performance: reasoning?.performance ?? 'unknown',
        reasoningSteps: reasoning?.reasoningSteps ?? 0,
        monitorsActive: reasoning?.monitorsActive ?? 0,
        pendingMetaTasks: reasoning?.pendingMetaTasks ?? 0,
        lastUpdate: reasoning?.lastUpdate ?? Date.now(),
        throughput: monitor.throughput ?? 0,
        memorySize: context.memorySize ?? 0,
        conceptCount: context.conceptCount ?? 0,
        ...(typeof usage?.heapUsed === 'number' ? { heapUsed: usage.heapUsed } : {}),
        ...(typeof usage?.heapTotal === 'number' ? { heapTotal: usage.heapTotal } : {}),
        trace: mapTrace(state.reasoningTrace ?? []),
      },
      proposals,
      selfMod,
    };
  } catch (error) {
    return {
      availability: unavailable(`Self inspection failed: ${reasonOf(error)}`),
      reasoning: null,
      proposals,
      selfMod,
    };
  }
}

export function learningStatus(runtime?: SystemsRuntime, extras: SystemsExtras = {}): LearningStatus {
  const proposals = extras.proposals ?? {
    availability: unavailable('No learning proposal service is active for this backend.'),
    items: [],
    stats: null,
  };
  const unavailableProposalLog = 0;
  if (!runtime) {
    return {
      availability: unavailable('No NAR runtime is active.'),
      schemaInduction: {
        availability: unavailable('No NAR runtime is active.'),
        schemas: [],
        chainPressure: 0,
        derivationChains: 0,
      },
      mining: {
        availability: unavailable('No NAR runtime is active.'),
        size: 0,
        pressure: 0,
        candidates: [],
      },
      episodeConsolidation: {
        availability: unavailable('No NAR runtime is active.'),
        size: 0,
        pressure: 0,
      },
      domainLearners: {
        availability: unavailable('No NAR runtime is active.'),
        domains: [],
      },
      surprise: unavailable('No NAR runtime is active.'),
      proposals,
      proposalLogCount: unavailableProposalLog,
    };
  }
  try {
    const chains = runtime.getDerivationChains?.() ?? [];
    const inductor = runtime.getSchemaInductor?.();
    const mining = runtime.getMiningBag?.();
    const consolidator = runtime.getEpisodeConsolidator?.();
    return {
      availability: { available: true },
      schemaInduction: inductor
        ? {
            availability: { available: true },
            schemas: (inductor.getSchemas?.() ?? []).map((schema) => ({
              id: schema.id,
              template: schema.template,
              variables: [...schema.variables],
              examples: [...schema.examples],
              confidence: schema.confidence,
              usageCount: schema.usageCount,
              lastUsed: schema.lastUsed,
            })),
            chainPressure: inductor.chainPressure ?? 0,
            derivationChains: chains.length,
          }
        : {
            availability: unavailable(
              'Schema induction needs an attached LM service; no SchemaInductor is active.'
            ),
            schemas: [],
            chainPressure: 0,
            derivationChains: chains.length,
          },
      mining: mining
        ? {
            availability: { available: true },
            size: mining.size ?? 0,
            pressure: mining.pressure ?? 0,
            candidates: (mining.peek?.() ?? []).map((candidate) => ({
              rubric: candidate.rubric,
              text: candidate.text,
              source: candidate.source,
              ...(candidate.margin !== undefined ? { margin: candidate.margin } : {}),
            })),
          }
        : {
            availability: unavailable('Hard-negative mining is disabled (hardNegativeMining not configured).'),
            size: 0,
            pressure: 0,
            candidates: [],
          },
      episodeConsolidation: consolidator
        ? {
            availability: { available: true },
            size: consolidator.size ?? 0,
            pressure: consolidator.pressure ?? 0,
          }
        : {
            availability: unavailable('Episode consolidation is disabled (episodeConsolidation not configured).'),
            size: 0,
            pressure: 0,
          },
      domainLearners: {
        availability: unavailable('No domain learner registry is attached to this runtime.'),
        domains: [],
      },
      surprise: unavailable('No surprise detector is attached to this runtime.'),
      proposals,
      proposalLogCount: runtime.getProposalLog?.().length ?? 0,
    };
  } catch (error) {
    return {
      availability: unavailable(`Learning inspection failed: ${reasonOf(error)}`),
      schemaInduction: {
        availability: unavailable(`Learning inspection failed: ${reasonOf(error)}`),
        schemas: [],
        chainPressure: 0,
        derivationChains: 0,
      },
      mining: {
        availability: unavailable(`Learning inspection failed: ${reasonOf(error)}`),
        size: 0,
        pressure: 0,
        candidates: [],
      },
      episodeConsolidation: {
        availability: unavailable(`Learning inspection failed: ${reasonOf(error)}`),
        size: 0,
        pressure: 0,
      },
      domainLearners: {
        availability: unavailable(`Learning inspection failed: ${reasonOf(error)}`),
        domains: [],
      },
      surprise: unavailable(`Learning inspection failed: ${reasonOf(error)}`),
      proposals,
      proposalLogCount: unavailableProposalLog,
    };
  }
}

export function rlfpStatus(runtime?: SystemsRuntime): RlfpStatus {
  const empty = {
    trajectoryCount: 0,
    lastOptimizeTime: null,
    preferenceCount: 0,
    preferences: [],
    policyOptimizer: { available: false, config: null, strategies: [], bestStrategy: null },
    rewardModel: { available: false, featureImportance: [] },
    knobs: [],
  };
  if (!runtime) return { availability: unavailable('No NAR runtime is active.'), ...empty };
  const rlfp = runtime.getRLFP?.();
  if (!rlfp) {
    return {
      availability: unavailable('RLFP learner is not configured (enableRLFP is false).'),
      ...empty,
    };
  }
  try {
    const optimizer = rlfp.policyOptimizerPublic;
    const strategies = (optimizer?.getAllStrategies?.() ?? []).map((name) => {
      const stats = optimizer?.getStrategyStats?.(name);
      return {
        name,
        ...(stats?.priority !== undefined ? { priority: stats.priority } : {}),
        ...(stats?.successRate !== undefined ? { successRate: stats.successRate } : {}),
        ...(stats?.avgReward !== undefined ? { avgReward: stats.avgReward } : {}),
      };
    });
    const rawConfig = optimizer?.getConfig?.();
    const config = rawConfig
      ? {
          explorationRate: rawConfig.explorationRate ?? 0,
          learningRate: rawConfig.learningRate ?? 0,
          discountFactor: rawConfig.discountFactor ?? 0,
          maxIterations: rawConfig.maxIterations ?? 0,
          convergenceThreshold: rawConfig.convergenceThreshold ?? 0,
        }
      : null;
    const model = rlfp.rewardModelPublic;
    const featureImportance = model?.getFeatureImportance
      ? [...model.getFeatureImportance().entries()].map(([feature, weight]) => ({ feature, weight }))
      : [];
    const rawPreferences = rlfp.preferences ?? [];
    return {
      availability: { available: true },
      trajectoryCount: rlfp.trajectoryCount ?? 0,
      lastOptimizeTime: rlfp.lastOptimizeTime ?? null,
      preferenceCount: rawPreferences.length,
      preferences: rawPreferences.slice(-20).map((preference) => ({
        preference: preference.preference,
        timestamp: preference.timestamp,
        files: { A: preference.files.A, B: preference.files.B },
        stepsA: preference.trajectoryA?.length ?? 0,
        stepsB: preference.trajectoryB?.length ?? 0,
      })),
      policyOptimizer: {
        available: Boolean(optimizer),
        config,
        strategies,
        bestStrategy: optimizer?.getBestStrategy?.() ?? null,
      },
      rewardModel: {
        available: Boolean(model?.getFeatureImportance),
        featureImportance,
      },
      knobs: Object.entries(rlfp.getTunableKnobs?.() ?? {}).map(([name, knob]) => ({
        name,
        current: knob.current,
        min: knob.min,
        max: knob.max,
        step: knob.step,
      })),
    };
  } catch (error) {
    return {
      availability: unavailable(`RLFP inspection failed: ${reasonOf(error)}`),
      ...empty,
    };
  }
}

export function loopStatus(runtime?: SystemsRuntime): LoopStatus {
  let contracts: LoopStatus['contracts']['items'] = [];
  let contractsAvailability: SystemsAvailability = { available: true };
  try {
    contracts = createContractRegistry()
      .getAll()
      .map((contract) => ({
        id: contract.id,
        name: contract.name,
        type: contract.type,
        severity: contract.severity,
        description: contract.description,
        tags: [...contract.tags],
        enabled: contract.enabled,
      }));
  } catch (error) {
    contractsAvailability = unavailable(`Contract catalog unavailable: ${reasonOf(error)}`);
  }
  return {
    availability: { available: true },
    cycle: runtime?.getCycleCount?.() ?? 0,
    contracts: { availability: contractsAvailability, items: contracts },
    callSites: {
      availability: { available: true },
      items: DECISION_CALL_SITES.map((site) => ({
        id: site.id,
        file: site.file,
        contains: site.contains,
        query: site.query,
        axis: site.axis,
        position: site.position,
        budget: site.budget,
        timeoutMs: site.timeoutMs,
        rationale: site.rationale,
      })),
    },
    records: {
      availability: unavailable('No live loop record store is attached to this runtime.'),
      count: 0,
    },
    selfModel: unavailable('No loop self-model manager is attached to this runtime.'),
    vocabulary: {
      contractTypes: [...CONTRACT_TYPES],
      recordTypes: [...RECORD_TYPES],
      appraisalDimensions: [...APPRAISAL_DIMENSIONS],
      decisionAxes: [...DECISION_AXES],
      decisionPositions: [...DECISION_POSITIONS],
      decisionQueries: [...DECISION_QUERIES],
    },
  };
}

const mapIssue = (issue: AnalysisIssueLike) => ({
  type: issue.type,
  severity: issue.severity,
  description: issue.description,
  ...(typeof issue.value === 'number' ? { value: issue.value } : {}),
  ...(typeof issue.percentile === 'number' ? { percentile: issue.percentile } : {}),
  ...(typeof issue.startTerm === 'string' ? { startTerm: issue.startTerm } : {}),
  ...(typeof issue.endTerm === 'string' ? { endTerm: issue.endTerm } : {}),
  ...(typeof issue.length === 'number' ? { length: issue.length } : {}),
  ...(typeof issue.success === 'boolean' ? { success: issue.success } : {}),
  ...(typeof issue.duration === 'number' ? { duration: issue.duration } : {}),
});

const emptyAnalysis = (reason: string): AnalysisStatus => ({
  availability: unavailable(reason),
  capabilities: { availability: unavailable(reason), snapshot: null },
  quality: { availability: unavailable(reason), assessment: null },
  performance: {
    availability: unavailable(reason),
    ruleExecution: 0,
    memoryUsage: 0,
    throughput: 'unknown',
    successfulStrategies: [],
    taskProcessing: { avgProcessingTime: 0, queueDepth: 0, dropRate: 0 },
  },
  patterns: { availability: unavailable(reason), frequentPatterns: [], inefficientChains: [] },
  resources: {
    availability: unavailable(reason),
    conceptCount: 0,
    avgConceptPriority: 0,
    highPriorityConcepts: 0,
    lowPriorityConcepts: 0,
    memoryUsage: {},
  },
  issues: {
    availability: unavailable(reason),
    contradictions: [],
    inefficiencies: [],
    resourceIssues: [],
    performanceIssues: [],
  },
});

export async function analysisStatus(runtime?: SystemsRuntime): Promise<AnalysisStatus> {
  if (!runtime) return emptyAnalysis('No NAR runtime is active.');
  const analyzer = runtime.getSelfAnalyzer?.();
  if (!analyzer) return emptyAnalysis('ReasoningAboutReasoning is not enabled on this runtime.');

  let systemAnalysis: AnalysisSystemAnalysis | undefined;
  let systemAnalysisReason: string | undefined;
  if (analyzer.getSystemAnalysis) {
    try {
      systemAnalysis = await analyzer.getSystemAnalysis();
    } catch (error) {
      systemAnalysisReason = `System analysis failed: ${reasonOf(error)}`;
    }
  } else {
    systemAnalysisReason = 'System analysis is not exposed by this runtime.';
  }

  const capabilities = analyzer.getCapabilitySnapshot
    ? await analyzer.getCapabilitySnapshot().then(
        (snapshot) => ({ availability: { available: true }, snapshot: { ...snapshot } }),
        (error: unknown) => ({
          availability: unavailable(`Capability snapshot failed: ${reasonOf(error)}`),
          snapshot: null,
        })
      )
    : {
        availability: unavailable('Capability snapshot is not exposed by this runtime.'),
        snapshot: null,
      };

  const quality = analyzer.assessQuality
    ? await analyzer.assessQuality().then(
        (assessment) => ({ availability: { available: true }, assessment: { ...assessment } }),
        (error: unknown) => ({
          availability: unavailable(`Quality assessment failed: ${reasonOf(error)}`),
          assessment: null,
        })
      )
    : {
        availability: unavailable('Quality assessment is not exposed by this runtime.'),
        assessment: null,
      };

  const issues = analyzer.identifyIssues
    ? await analyzer.identifyIssues().then(
        (found) => ({
          availability: { available: true },
          contradictions: (found.contradictions ?? []).map(mapIssue),
          inefficiencies: (found.inefficiencies ?? []).map(mapIssue),
          resourceIssues: (found.resourceIssues ?? []).map(mapIssue),
          performanceIssues: (found.performanceIssues ?? []).map(mapIssue),
        }),
        (error: unknown) => ({
          availability: unavailable(`Issue identification failed: ${reasonOf(error)}`),
          contradictions: [],
          inefficiencies: [],
          resourceIssues: [],
          performanceIssues: [],
        })
      )
    : {
        availability: unavailable('Issue identification is not exposed by this runtime.'),
        contradictions: [],
        inefficiencies: [],
        resourceIssues: [],
        performanceIssues: [],
      };

  const patterns = systemAnalysis?.patterns;
  const resource = systemAnalysis?.resourceUsage;
  const performance = systemAnalysis?.performance;
  const memory = resource?.memoryUsage;
  const memoryUsage = {
    ...(typeof memory?.heapUsed === 'number' ? { heapUsed: memory.heapUsed } : {}),
    ...(typeof memory?.heapTotal === 'number' ? { heapTotal: memory.heapTotal } : {}),
    ...(typeof memory?.rss === 'number' ? { rss: memory.rss } : {}),
  };
  const analysisReason = systemAnalysisReason ?? 'System analysis unavailable.';

  return {
    availability: systemAnalysis ? { available: true } : unavailable(analysisReason),
    capabilities,
    quality,
    performance: systemAnalysis
      ? {
          availability: { available: true },
          ruleExecution: performance?.ruleExecution ?? 0,
          memoryUsage: performance?.memoryUsage ?? 0,
          throughput: performance?.throughput ?? 'unknown',
          successfulStrategies: [...(patterns?.successfulStrategies ?? [])],
          taskProcessing: {
            avgProcessingTime: patterns?.taskProcessingPatterns?.avgProcessingTime ?? 0,
            queueDepth: patterns?.taskProcessingPatterns?.queueDepth ?? 0,
            dropRate: patterns?.taskProcessingPatterns?.dropRate ?? 0,
          },
        }
      : {
          availability: unavailable(analysisReason),
          ruleExecution: 0,
          memoryUsage: 0,
          throughput: 'unknown',
          successfulStrategies: [],
          taskProcessing: { avgProcessingTime: 0, queueDepth: 0, dropRate: 0 },
        },
    patterns: systemAnalysis
      ? {
          availability: { available: true },
          frequentPatterns: (patterns?.frequentPatterns ?? []).map((item) => ({
            term: item.term,
            frequency: item.frequency,
            avgPriority: item.avgPriority,
            lastSeen: item.lastSeen,
          })),
          inefficientChains: (patterns?.inefficientChains ?? []).map((item) => ({
            startTerm: item.startTerm,
            endTerm: item.endTerm,
            length: item.length,
            success: item.success,
            duration: item.duration,
          })),
        }
      : { availability: unavailable(analysisReason), frequentPatterns: [], inefficientChains: [] },
    resources: systemAnalysis
      ? {
          availability: { available: true },
          conceptCount: resource?.conceptCount ?? 0,
          avgConceptPriority: resource?.avgConceptPriority ?? 0,
          highPriorityConcepts: patterns?.resourceUsage?.highPriorityConcepts ?? 0,
          lowPriorityConcepts: patterns?.resourceUsage?.lowPriorityConcepts ?? 0,
          memoryUsage,
        }
      : {
          availability: unavailable(analysisReason),
          conceptCount: 0,
          avgConceptPriority: 0,
          highPriorityConcepts: 0,
          lowPriorityConcepts: 0,
          memoryUsage: {},
        },
    issues,
  };
}

export function rlStatus(): RlStatus {
  return {
    availability: { available: true },
    algorithms: Object.entries(BASELINE_ARM_CONFIGS).map(([id, arm]) => ({
      id,
      name: arm.name,
      algorithm: arm.algorithm,
      habitatType: arm.habitatType,
      config: { ...arm.config } as Record<string, number | string | boolean>,
      available: true,
    })),
    parityHarness: unavailable(
      'RL parity harness is a CLI/test runner; no live harness is attached to this runtime.'
    ),
  };
}

const emptyFocus = (reason: string): FocusStatus => ({
  availability: unavailable(reason),
  focus: unavailable(reason),
  bag: { availability: unavailable(reason), capacity: null, totalWeight: 0, items: [] },
  games: { availability: unavailable(reason), attached: [], selfMetaGame: unavailable(reason) },
  scheduler: unavailable(reason),
  tree: unavailable(reason),
  metaFocus: unavailable(reason),
  nalAb: unavailable(reason),
  schemaStore: unavailable(reason),
  beliefSeeding: unavailable(reason),
  episodeSchemas: unavailable(reason),
});

export function focusStatus(runtime?: SystemsRuntime): FocusStatus {
  if (!runtime) return emptyFocus('No NAR runtime is active.');
  try {
    const bag = runtime.getFocusBag?.();
    const weights = bag?.getFocusWeights?.();
    const items = (bag?.all?.() ?? []).map((item) => ({
      id: item.id,
      weight: item.weight ?? weights?.get(item.id) ?? 0,
      tasks: item.tasks?.size ?? 0,
      memory: item.memory?.size ?? 0,
    }));
    const bagAvailability: SystemsAvailability = bag
      ? { available: true }
      : unavailable('No focus bag is attached to this runtime.');
    const gamesAvailability: SystemsAvailability = runtime.getAttachedGames
      ? { available: true }
      : unavailable('No game focus registry is attached to this runtime.');
    const selfMetaGame: SystemsAvailability = runtime.getSelfMetaGame
      ? { available: true }
      : unavailable('No self meta-game is attached to this runtime.');
    const library = (reason: string): SystemsAvailability => ({ available: true, reason });
    return {
      availability: { available: true },
      focus: bagAvailability,
      bag: {
        availability: bagAvailability,
        capacity: bag?.capacity ?? null,
        totalWeight: bag?.getTotalWeight?.() ?? 0,
        items,
      },
      games: {
        availability: gamesAvailability,
        attached: runtime.getAttachedGames?.() ?? [],
        selfMetaGame,
      },
      scheduler: unavailable('No live FocusScheduler is attached to this runtime.'),
      tree: unavailable('No live FocusTree is attached to this runtime.'),
      metaFocus: unavailable('No live MetaFocus is attached to this runtime.'),
      nalAb: unavailable('NAL A/B testing is a CLI/test harness; no live run is attached.'),
      schemaStore: unavailable('No live SchemaStore is attached to this runtime.'),
      beliefSeeding: library('Pure focus library function; invoked during focus steps.'),
      episodeSchemas: library('Pure focus library function; invoked during episode consolidation.'),
    };
  } catch (error) {
    return emptyFocus(`Focus inspection failed: ${reasonOf(error)}`);
  }
}

export function facultyStatus(runtime?: SystemsRuntime): FacultyStatus {
  const engine = runtime?.getFacultyEngine?.();
  return {
    availability: { available: true },
    engine: engine
      ? { available: true }
      : unavailable('No live FacultyEngine is attached to this runtime; the catalog is read-only.'),
    items: CORE_FACULTIES.map((spec) => ({
      name: spec.name,
      description: spec.description,
      category: spec.category,
      oracleOperation: spec.oracleOperation,
      hasFallback: typeof spec.fallback === 'function',
      enabled: spec.enabled,
      priority: spec.priority,
      budgetCost: spec.budgetCost,
      maxConcurrency: spec.maxConcurrency,
      timeoutMs: spec.timeoutMs,
      ...(spec.retry ? { retry: { ...spec.retry } } : {}),
    })),
  };
}

const NL_COMPONENTS = [
  { id: 'nl.classifier', name: 'Input classifier', description: 'Classifies input into Narsese, question, goal or chat.' },
  { id: 'nl.firewall', name: 'Symbolic firewall', description: 'Guards formalization output against unsafe or malformed terms.' },
  { id: 'nl.formalizer', name: 'Formalizer', description: 'Converts natural language into Narsese interpretations.' },
  { id: 'nl.understanding', name: 'NL understanding', description: 'Detects ambiguity, coreference and task batches.' },
  { id: 'nl.cache', name: 'Translation cache', description: 'Caches natural-language translation results.' },
  { id: 'nl.clarification', name: 'Clarification', description: 'Generates clarification requests for ambiguous input.' },
  { id: 'nl.context-assembler', name: 'Context assembler', description: 'Assembles belief/goal context for NL generation.' },
  { id: 'nl.explanation', name: 'Explanation generator', description: 'Renders derivations and conflicts as natural language.' },
  { id: 'nl.generation', name: 'NL generation', description: 'Generates natural-language answers from structured results.' },
  { id: 'nl.narsese-intent', name: 'Narsese intent dispatch', description: 'Routes Narsese-flavored slash intents to reasoning actions.' },
] as const;

export function nlStatus(runtime?: SystemsRuntime): NlStatus {
  const library: SystemsAvailability = {
    available: true,
    reason: 'Library module; no live state attached.',
  };
  let formalizer: NlStatus['formalizer'] = {
    availability: unavailable('No NAR runtime is active.'),
    kind: null,
    lmAvailable: false,
  };
  if (runtime) {
    try {
      const instance = runtime.getFormalizer?.();
      if (instance) {
        const lm = runtime.getLMClient?.();
        formalizer = {
          availability: { available: true },
          kind: instance.constructor?.name || null,
          lmAvailable: Boolean(lm?.available),
        };
      } else {
        formalizer = {
          availability: unavailable('No formalizer is attached to this runtime.'),
          kind: null,
          lmAvailable: false,
        };
      }
    } catch (error) {
      formalizer = {
        availability: unavailable(`Formalizer inspection failed: ${reasonOf(error)}`),
        kind: null,
        lmAvailable: false,
      };
    }
  }
  return {
    availability: { available: true },
    formalizer,
    components: NL_COMPONENTS.map((component) => ({
      ...component,
      availability: component.id === 'nl.formalizer' ? formalizer.availability : library,
    })),
  };
}

export function premiseStatus(): PremiseStatus {
  const library = (reason: string): SystemsAvailability => ({ available: true, reason });
  return {
    availability: { available: true },
    primitives: Object.entries(PREMISE_PRIMITIVES).map(([name, spec]) => {
      const filters = 'filters' in spec && spec.filters ? spec.filters : [];
      return {
        name,
        description: spec.description,
        sampleSize: spec.sampleSize,
        limit: spec.limit,
        filters: filters.map((filter) =>
          typeof filter === 'string' ? filter : { highConfidence: filter.highConfidence }
        ),
      };
    }),
    sources: [...PREMISE_SOURCE_NAMES],
    scorers: [...PREMISE_SCORER_NAMES],
    filters: [...PREMISE_FILTER_NAMES],
    termLink: library(
      'Library strategies (TermLinkStrategy/EmbeddingLinkStrategy); no live selection attached.'
    ),
    prologResolution: library(
      'Library strategy (PrologResolutionStrategy); no live selection attached.'
    ),
    selection: library(
      'Library strategies (createPremiseStrategy/CompositeStrategy); no live selection attached.'
    ),
  };
}

const SCHEMA_CONTRACTS = [
  { id: 'schema.truth', name: 'Truth Schema', description: 'Validates truth values and source quality.', source: 'packages/schemas/src/truth.ts' },
  { id: 'schema.reasoning-budget', name: 'Reasoning Budget Schema', description: 'Validates reasoning budget constraints.', source: 'packages/schemas/src/reasoning-budget.ts' },
  { id: 'schema.cognitive-events', name: 'Cognitive Events Schema', description: 'Validates cognitive event log entries.', source: 'packages/schemas/src/cognitive-events.ts' },
  { id: 'schema.governance', name: 'Governance Schema', description: 'Validates governance proposals and decisions.', source: 'packages/schemas/src/governance.ts' },
  { id: 'schema.gate-io', name: 'Gate I/O Schema', description: 'Validates gate inputs and outputs.', source: 'packages/schemas/src/gate-io.ts' },
  { id: 'schema.proposal', name: 'Proposal Schema', description: 'Validates self-modification proposals.', source: 'packages/schemas/src/proposal.ts' },
  { id: 'schema.rule-table', name: 'Rule Table Schema', description: 'Validates rule table structure.', source: 'packages/schemas/src/rule-table.ts' },
  { id: 'schema.task', name: 'Task Schema', description: 'Validates task types and punctuation.', source: 'packages/schemas/src/task.ts' },
  { id: 'schema.derivation-records', name: 'Derivation Records Schema', description: 'Validates derivation step records.', source: 'packages/schemas/src/derivation-records.ts' },
  { id: 'schema.formalization', name: 'Formalization Schema', description: 'Validates formalization candidates.', source: 'packages/schemas/src/formalization.ts' },
] as const;

export function schemaStatus(): SchemaStatus {
  const availability: SystemsAvailability = {
    available: true,
    reason: 'Schema contract module; no live state attached.',
  };
  return {
    availability: { available: true },
    contracts: SCHEMA_CONTRACTS.map((contract) => ({ ...contract, availability })),
  };
}

const TRANSPORT_CHANNELS = [
  {
    id: 'transport.http',
    name: 'HTTP transport',
    description: 'HTTP/REST transport for remote access.',
    availability: { available: true, reason: 'UI server serves HTTP/REST endpoints while running.' },
  },
  {
    id: 'transport.ws',
    name: 'WebSocket transport',
    description: 'WebSocket transport for real-time communication.',
    availability: { available: true, reason: 'UI server serves the WebSocket protocol while running.' },
  },
  {
    id: 'transport.cli',
    name: 'CLI transport',
    description: 'Command-line interface transport.',
    availability: unavailable('CLI REPL runs in a separate process; not attached to the Workspace server.'),
  },
  {
    id: 'transport.irc',
    name: 'IRC transport',
    description: 'IRC transport for chat integration.',
    availability: unavailable('IRC bot transport requires a configured IRC connection.'),
  },
  {
    id: 'transport.mcp',
    name: 'MCP transport',
    description: 'Model Context Protocol transport.',
    availability: unavailable('MCP server runs in a separate process.'),
  },
  {
    id: 'transport.stdio',
    name: 'Stdio transport',
    description: 'Standard I/O transport for subprocess communication.',
    availability: unavailable('Stdio transport is reserved for subprocess usage.'),
  },
] as const;

export function transportStatus(): TransportStatus {
  return {
    availability: { available: true },
    channels: TRANSPORT_CHANNELS.map((channel) => ({
      ...channel,
      availability: { ...channel.availability },
    })),
  };
}

export interface SystemsService {
  autonomy(runtime?: SystemsRuntime): AutonomyStatus;
  self(runtime?: SystemsRuntime, extras?: SystemsExtras): SelfStatus;
  learning(runtime?: SystemsRuntime, extras?: SystemsExtras): LearningStatus;
  rlfp(runtime?: SystemsRuntime): RlfpStatus;
  loop(runtime?: SystemsRuntime): LoopStatus;
  analysis(runtime?: SystemsRuntime): Promise<AnalysisStatus>;
  rl(): RlStatus;
  focus(runtime?: SystemsRuntime): FocusStatus;
  faculty(runtime?: SystemsRuntime): FacultyStatus;
  nl(runtime?: SystemsRuntime): NlStatus;
  premise(): PremiseStatus;
  schema(): SchemaStatus;
  transport(): TransportStatus;
}

export const createSystemsService = (): SystemsService => ({
  autonomy: autonomyStatus,
  self: selfStatus,
  learning: learningStatus,
  rlfp: rlfpStatus,
  loop: loopStatus,
  analysis: analysisStatus,
  rl: rlStatus,
  focus: focusStatus,
  faculty: facultyStatus,
  nl: nlStatus,
  premise: premiseStatus,
  schema: schemaStatus,
  transport: transportStatus,
});

export const systemsService = createSystemsService();
