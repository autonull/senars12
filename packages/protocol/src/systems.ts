/**
 * Systems inspection protocol — read-only snapshots for autonomy, self-reasoning,
 * learning/mining, RLFP and loop/decision subsystems. Absent runtime pieces are
 * reported with explicit availability and reason, never fabricated values.
 */
import { z, type ZodType } from 'zod';
import { msg } from './envelope';
import {
  type ImprovementProposal,
  ImprovementProposalSchema,
  type LearningStats,
  LearningStatsSchema,
} from './exceedance';

export const SystemsAvailabilitySchema = z.object({
  available: z.boolean(),
  reason: z.string().optional(),
});
export type SystemsAvailability = z.infer<typeof SystemsAvailabilitySchema>;

export const AutonomyStatusSchema = z.object({
  availability: SystemsAvailabilitySchema,
  config: z
    .object({
      enabled: z.boolean(),
      mode: z.enum(['manual', 'stepping', 'continuous']),
      hz: z.number(),
      maxCyclesPerWindow: z.number(),
      maxWallClockMsPerWindow: z.number(),
      backpressureThreshold: z.number(),
      policies: z.object({
        heartbeat: z.boolean(),
        curiosity: z.boolean(),
        consolidation: z.boolean(),
      }),
      curiosity: z.object({
        maxQuestionsPerWindow: z.number(),
        maxConfidence: z.number(),
      }),
      consolidation: z.object({ intervalCycles: z.number() }),
    })
    .nullable(),
  running: z.boolean(),
  cycle: z.number().int().nonnegative(),
  lastTick: z
    .object({
      stepped: z.number(),
      question: z.string().nullable(),
      consolidated: z.boolean(),
      halted: z.string().nullable(),
    })
    .nullable(),
  ticks: z.number().int().nonnegative(),
  policyOptimizer: z.object({
    available: z.boolean(),
    reason: z.string().optional(),
    tickCount: z.number().int().nonnegative().optional(),
    lastOptimizationTick: z.number().int().nonnegative().optional(),
  }),
});
export type AutonomyStatus = z.infer<typeof AutonomyStatusSchema>;

const SelfReasoningStepSchema = z.object({
  timestamp: z.number().optional(),
  type: z.string().optional(),
  ruleId: z.string().optional(),
  duration: z.number().optional(),
  success: z.boolean().optional(),
  startTerm: z.string().optional(),
  endTerm: z.string().optional(),
  error: z.string().optional(),
});

export const SelfStatusSchema = z.object({
  availability: SystemsAvailabilitySchema,
  reasoning: z
    .object({
      running: z.boolean(),
      active: z.boolean(),
      performanceTrend: z.string(),
      performance: z.string(),
      reasoningSteps: z.number().int().nonnegative(),
      monitorsActive: z.number().int().nonnegative(),
      pendingMetaTasks: z.number().int().nonnegative(),
      lastUpdate: z.number(),
      throughput: z.number(),
      memorySize: z.number(),
      conceptCount: z.number(),
      heapUsed: z.number().optional(),
      heapTotal: z.number().optional(),
      trace: z.array(SelfReasoningStepSchema),
    })
    .nullable(),
  proposals: z.object({
    availability: SystemsAvailabilitySchema,
    items: z.array(ImprovementProposalSchema),
    stats: LearningStatsSchema.nullable(),
  }),
  selfMod: z.object({
    availability: SystemsAvailabilitySchema,
    enabled: z.boolean(),
    allowedPaths: z.array(z.string()),
  }),
});
export type SelfStatus = z.infer<typeof SelfStatusSchema>;

const SchemaPatternSchema = z.object({
  id: z.string(),
  template: z.string(),
  variables: z.array(z.string()),
  examples: z.array(z.string()),
  confidence: z.number(),
  usageCount: z.number().int().nonnegative(),
  lastUsed: z.number(),
});

const MinedNegativeSchema = z.object({
  rubric: z.string(),
  text: z.string(),
  source: z.enum(['contradiction', 'error-episode']),
  margin: z.number().optional(),
});

export const LearningStatusSchema = z.object({
  availability: SystemsAvailabilitySchema,
  schemaInduction: z.object({
    availability: SystemsAvailabilitySchema,
    schemas: z.array(SchemaPatternSchema),
    chainPressure: z.number(),
    derivationChains: z.number().int().nonnegative(),
  }),
  mining: z.object({
    availability: SystemsAvailabilitySchema,
    size: z.number().int().nonnegative(),
    pressure: z.number(),
    candidates: z.array(MinedNegativeSchema),
  }),
  episodeConsolidation: z.object({
    availability: SystemsAvailabilitySchema,
    size: z.number().int().nonnegative(),
    pressure: z.number(),
  }),
  domainLearners: z.object({
    availability: SystemsAvailabilitySchema,
    domains: z.array(z.string()),
  }),
  surprise: SystemsAvailabilitySchema,
  proposals: z.object({
    availability: SystemsAvailabilitySchema,
    items: z.array(ImprovementProposalSchema),
    stats: LearningStatsSchema.nullable(),
  }),
  proposalLogCount: z.number().int().nonnegative(),
});
export type LearningStatus = z.infer<typeof LearningStatusSchema>;

const RlfpKnobSchema = z.object({
  name: z.string(),
  current: z.number(),
  min: z.number(),
  max: z.number(),
  step: z.number(),
});

const RlfpPreferenceSchema = z.object({
  preference: z.enum(['A', 'B', 'SKIP']),
  timestamp: z.number(),
  files: z.object({ A: z.string(), B: z.string() }),
  stepsA: z.number().int().nonnegative(),
  stepsB: z.number().int().nonnegative(),
});

const RlfpStrategySchema = z.object({
  name: z.string(),
  priority: z.number().optional(),
  successRate: z.number().optional(),
  avgReward: z.number().optional(),
});

export const RlfpStatusSchema = z.object({
  availability: SystemsAvailabilitySchema,
  trajectoryCount: z.number().int().nonnegative(),
  lastOptimizeTime: z.number().nullable(),
  preferenceCount: z.number().int().nonnegative(),
  preferences: z.array(RlfpPreferenceSchema),
  policyOptimizer: z.object({
    available: z.boolean(),
    config: z
      .object({
        explorationRate: z.number(),
        learningRate: z.number(),
        discountFactor: z.number(),
        maxIterations: z.number(),
        convergenceThreshold: z.number(),
      })
      .nullable(),
    strategies: z.array(RlfpStrategySchema),
    bestStrategy: z.string().nullable(),
  }),
  rewardModel: z.object({
    available: z.boolean(),
    featureImportance: z.array(z.object({ feature: z.string(), weight: z.number() })),
  }),
  knobs: z.array(RlfpKnobSchema),
});
export type RlfpStatus = z.infer<typeof RlfpStatusSchema>;

const LoopContractSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.string(),
  severity: z.string(),
  description: z.string(),
  tags: z.array(z.string()),
  enabled: z.boolean(),
});

const DecisionCallSiteSchema = z.object({
  id: z.string(),
  file: z.string(),
  contains: z.string(),
  query: z.string(),
  axis: z.string(),
  position: z.string(),
  budget: z.string(),
  timeoutMs: z.number(),
  rationale: z.string(),
});

export const LoopStatusSchema = z.object({
  availability: SystemsAvailabilitySchema,
  cycle: z.number().int().nonnegative(),
  contracts: z.object({
    availability: SystemsAvailabilitySchema,
    items: z.array(LoopContractSchema),
  }),
  callSites: z.object({
    availability: SystemsAvailabilitySchema,
    items: z.array(DecisionCallSiteSchema),
  }),
  records: z.object({
    availability: SystemsAvailabilitySchema,
    count: z.number().int().nonnegative(),
  }),
  selfModel: SystemsAvailabilitySchema,
  vocabulary: z.object({
    contractTypes: z.array(z.string()),
    recordTypes: z.array(z.string()),
    appraisalDimensions: z.array(z.string()),
    decisionAxes: z.array(z.string()),
    decisionPositions: z.array(z.string()),
    decisionQueries: z.array(z.string()),
  }),
});
export type LoopStatus = z.infer<typeof LoopStatusSchema>;

const AnalysisIssueSchema = z.object({
  type: z.string(),
  severity: z.string(),
  description: z.string(),
  value: z.number().optional(),
  percentile: z.number().optional(),
  startTerm: z.string().optional(),
  endTerm: z.string().optional(),
  length: z.number().optional(),
  success: z.boolean().optional(),
  duration: z.number().optional(),
});

const AnalysisCapabilitiesSchema = z.object({
  availability: SystemsAvailabilitySchema,
  snapshot: z
    .object({
      timestamp: z.number(),
      activeRules: z.array(z.string()),
      activeTools: z.array(z.string()),
      lmProviders: z.array(z.string()),
      pipelineStages: z.array(z.string()),
      memoryState: z.object({
        concepts: z.number(),
        beliefs: z.number(),
        episodes: z.number(),
      }),
    })
    .nullable(),
});

const AnalysisQualitySchema = z.object({
  availability: SystemsAvailabilitySchema,
  assessment: z
    .object({
      overall: z.number(),
      coherence: z.number(),
      relevance: z.number(),
      completeness: z.number(),
      timestamp: z.number(),
    })
    .nullable(),
});

const AnalysisPerformanceSchema = z.object({
  availability: SystemsAvailabilitySchema,
  ruleExecution: z.number(),
  memoryUsage: z.number(),
  throughput: z.string(),
  successfulStrategies: z.array(z.string()),
  taskProcessing: z.object({
    avgProcessingTime: z.number(),
    queueDepth: z.number(),
    dropRate: z.number(),
  }),
});

const AnalysisPatternsSchema = z.object({
  availability: SystemsAvailabilitySchema,
  frequentPatterns: z.array(
    z.object({
      term: z.string(),
      frequency: z.number(),
      avgPriority: z.number(),
      lastSeen: z.number(),
    })
  ),
  inefficientChains: z.array(
    z.object({
      startTerm: z.string(),
      endTerm: z.string(),
      length: z.number(),
      success: z.boolean(),
      duration: z.number(),
    })
  ),
});

const AnalysisResourcesSchema = z.object({
  availability: SystemsAvailabilitySchema,
  conceptCount: z.number(),
  avgConceptPriority: z.number(),
  highPriorityConcepts: z.number(),
  lowPriorityConcepts: z.number(),
  memoryUsage: z.object({
    heapUsed: z.number().optional(),
    heapTotal: z.number().optional(),
    rss: z.number().optional(),
  }),
});

const AnalysisIssuesSchema = z.object({
  availability: SystemsAvailabilitySchema,
  contradictions: z.array(AnalysisIssueSchema),
  inefficiencies: z.array(AnalysisIssueSchema),
  resourceIssues: z.array(AnalysisIssueSchema),
  performanceIssues: z.array(AnalysisIssueSchema),
});

export const AnalysisStatusSchema = z.object({
  availability: SystemsAvailabilitySchema,
  capabilities: AnalysisCapabilitiesSchema,
  quality: AnalysisQualitySchema,
  performance: AnalysisPerformanceSchema,
  patterns: AnalysisPatternsSchema,
  resources: AnalysisResourcesSchema,
  issues: AnalysisIssuesSchema,
});
export type AnalysisStatus = z.infer<typeof AnalysisStatusSchema>;

const RlBaselineSchema = z.object({
  id: z.string(),
  name: z.string(),
  algorithm: z.string(),
  habitatType: z.string(),
  config: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])),
  available: z.boolean(),
  reason: z.string().optional(),
});

export const RlStatusSchema = z.object({
  availability: SystemsAvailabilitySchema,
  algorithms: z.array(RlBaselineSchema),
  parityHarness: SystemsAvailabilitySchema,
});
export type RlStatus = z.infer<typeof RlStatusSchema>;

const FocusBagItemSchema = z.object({
  id: z.string(),
  weight: z.number(),
  tasks: z.number().int().nonnegative(),
  memory: z.number().int().nonnegative(),
});

export const FocusStatusSchema = z.object({
  availability: SystemsAvailabilitySchema,
  focus: SystemsAvailabilitySchema,
  bag: z.object({
    availability: SystemsAvailabilitySchema,
    capacity: z.number().int().nonnegative().nullable(),
    totalWeight: z.number(),
    items: z.array(FocusBagItemSchema),
  }),
  games: z.object({
    availability: SystemsAvailabilitySchema,
    attached: z.array(z.string()),
    selfMetaGame: SystemsAvailabilitySchema,
  }),
  scheduler: SystemsAvailabilitySchema,
  tree: SystemsAvailabilitySchema,
  metaFocus: SystemsAvailabilitySchema,
  nalAb: SystemsAvailabilitySchema,
  schemaStore: SystemsAvailabilitySchema,
  beliefSeeding: SystemsAvailabilitySchema,
  episodeSchemas: SystemsAvailabilitySchema,
});
export type FocusStatus = z.infer<typeof FocusStatusSchema>;

const FacultySpecSchema = z.object({
  name: z.string(),
  description: z.string(),
  category: z.string(),
  oracleOperation: z.string(),
  hasFallback: z.boolean(),
  enabled: z.boolean(),
  priority: z.number(),
  budgetCost: z.number(),
  maxConcurrency: z.number(),
  timeoutMs: z.number(),
  retry: z.object({ attempts: z.number(), backoffMs: z.number() }).optional(),
});

export const FacultyStatusSchema = z.object({
  availability: SystemsAvailabilitySchema,
  engine: SystemsAvailabilitySchema,
  items: z.array(FacultySpecSchema),
});
export type FacultyStatus = z.infer<typeof FacultyStatusSchema>;

const NlComponentSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  availability: SystemsAvailabilitySchema,
});

export const NlStatusSchema = z.object({
  availability: SystemsAvailabilitySchema,
  formalizer: z.object({
    availability: SystemsAvailabilitySchema,
    kind: z.string().nullable(),
    lmAvailable: z.boolean(),
  }),
  components: z.array(NlComponentSchema),
});
export type NlStatus = z.infer<typeof NlStatusSchema>;

const PremiseFilterSchema = z.union([
  z.string(),
  z.object({ highConfidence: z.number() }),
]);

const PremisePrimitiveSchema = z.object({
  name: z.string(),
  description: z.string(),
  sampleSize: z.number(),
  limit: z.number(),
  filters: z.array(PremiseFilterSchema),
});

export const PremiseStatusSchema = z.object({
  availability: SystemsAvailabilitySchema,
  primitives: z.array(PremisePrimitiveSchema),
  sources: z.array(z.string()),
  scorers: z.array(z.string()),
  filters: z.array(z.string()),
  termLink: SystemsAvailabilitySchema,
  prologResolution: SystemsAvailabilitySchema,
  selection: SystemsAvailabilitySchema,
});
export type PremiseStatus = z.infer<typeof PremiseStatusSchema>;

const SchemaContractSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  source: z.string(),
  availability: SystemsAvailabilitySchema,
});

export const SchemaStatusSchema = z.object({
  availability: SystemsAvailabilitySchema,
  contracts: z.array(SchemaContractSchema),
});
export type SchemaStatus = z.infer<typeof SchemaStatusSchema>;

const TransportChannelSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  availability: SystemsAvailabilitySchema,
});

export const TransportStatusSchema = z.object({
  availability: SystemsAvailabilitySchema,
  channels: z.array(TransportChannelSchema),
});
export type TransportStatus = z.infer<typeof TransportStatusSchema>;

export interface AutonomyTickLike {
  stepped: number;
  question: string | null;
  consolidated: boolean;
  halted: string | null;
}

export interface AutonomyConfigLike {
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

export interface AutonomyRuntime {
  getAutonomyStatus?: () => {
    config: AutonomyConfigLike;
    running: boolean;
    lastTick: AutonomyTickLike | null;
    ticks: number;
  };
  getAutonomyConfig?: () => AutonomyConfigLike;
  getCycleCount?: () => number;
}

export interface AnalysisIssueLike {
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

export interface AnalysisSystemAnalysis {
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

export interface ReasoningRuntime {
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

export interface SchemaInductorLike {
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

export interface MiningBagLike {
  size?: number;
  pressure?: number;
  peek?: () => Array<{ rubric: string; text: string; source: 'contradiction' | 'error-episode'; margin?: number }>;
}

export interface ConsolidatorLike {
  size?: number;
  pressure?: number;
}

export interface RlfpLike {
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

export interface FocusBagLike {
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
  getFormalizer?: () => { provider?: string; constructor?: { name?: string } } | undefined;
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

export const AutonomyStatusMsg = msg('autonomy.status', {});
export const AutonomyStatusListedMsg = msg('autonomy.statusListed', {
  status: AutonomyStatusSchema,
});

export const SelfStatusMsg = msg('self.status', {});
export const SelfStatusListedMsg = msg('self.statusListed', {
  status: SelfStatusSchema,
});

export const LearningStatusMsg = msg('learning.status', {});
export const LearningStatusListedMsg = msg('learning.statusListed', {
  status: LearningStatusSchema,
});

export const RlfpStatusMsg = msg('rlfp.status', {});
export const RlfpStatusListedMsg = msg('rlfp.statusListed', {
  status: RlfpStatusSchema,
});

export const LoopStatusMsg = msg('loop.status', {});
export const LoopStatusListedMsg = msg('loop.statusListed', {
  status: LoopStatusSchema,
});

export const AnalysisStatusMsg = msg('analysis.status', {});
export const AnalysisStatusListedMsg = msg('analysis.statusListed', {
  status: AnalysisStatusSchema,
});

export const RlStatusMsg = msg('rl.status', {});
export const RlStatusListedMsg = msg('rl.statusListed', {
  status: RlStatusSchema,
});

export const FocusStatusMsg = msg('focus.status', {});
export const FocusStatusListedMsg = msg('focus.statusListed', {
  status: FocusStatusSchema,
});

export const FacultyStatusMsg = msg('faculty.status', {});
export const FacultyStatusListedMsg = msg('faculty.statusListed', {
  status: FacultyStatusSchema,
});

export const NlStatusMsg = msg('nl.status', {});
export const NlStatusListedMsg = msg('nl.statusListed', {
  status: NlStatusSchema,
});

export const PremiseStatusMsg = msg('premise.status', {});
export const PremiseStatusListedMsg = msg('premise.statusListed', {
  status: PremiseStatusSchema,
});

export const SchemaStatusMsg = msg('schema.status', {});
export const SchemaStatusListedMsg = msg('schema.statusListed', {
  status: SchemaStatusSchema,
});

export const TransportStatusMsg = msg('transport.status', {});
export const TransportStatusListedMsg = msg('transport.statusListed', {
  status: TransportStatusSchema,
});

export interface SystemsStatusProtocol<Id extends string = string> {
  readonly id: Id;
  readonly request: ZodType;
  readonly listed: ZodType;
}

/** Data-only status channel origins; presentation labels stay in the UI layer. */
export const SYSTEMS_STATUS_PROTOCOLS = [
  { id: 'autonomy', request: AutonomyStatusMsg, listed: AutonomyStatusListedMsg },
  { id: 'self', request: SelfStatusMsg, listed: SelfStatusListedMsg },
  { id: 'learning', request: LearningStatusMsg, listed: LearningStatusListedMsg },
  { id: 'rlfp', request: RlfpStatusMsg, listed: RlfpStatusListedMsg },
  { id: 'loop', request: LoopStatusMsg, listed: LoopStatusListedMsg },
  { id: 'analysis', request: AnalysisStatusMsg, listed: AnalysisStatusListedMsg },
  { id: 'rl', request: RlStatusMsg, listed: RlStatusListedMsg },
  { id: 'focus', request: FocusStatusMsg, listed: FocusStatusListedMsg },
  { id: 'faculty', request: FacultyStatusMsg, listed: FacultyStatusListedMsg },
  { id: 'nl', request: NlStatusMsg, listed: NlStatusListedMsg },
  { id: 'premise', request: PremiseStatusMsg, listed: PremiseStatusListedMsg },
  { id: 'schema', request: SchemaStatusMsg, listed: SchemaStatusListedMsg },
  { id: 'transport', request: TransportStatusMsg, listed: TransportStatusListedMsg },
] as const satisfies readonly SystemsStatusProtocol[];

export type SystemsStatusProtocolChannel = (typeof SYSTEMS_STATUS_PROTOCOLS)[number];
export type SystemsStatusId = SystemsStatusProtocolChannel['id'];
export type SystemsStatusRequestType = `${SystemsStatusId}.status`;
export type SystemsStatusListedType = `${SystemsStatusId}.statusListed`;

export const systemsRequestType = <Id extends SystemsStatusId>(channel: {
  readonly id: Id;
}): `${Id}.status` => `${channel.id}.status`;

export const systemsListedType = <Id extends SystemsStatusId>(channel: {
  readonly id: Id;
}): `${Id}.statusListed` => `${channel.id}.statusListed`;
