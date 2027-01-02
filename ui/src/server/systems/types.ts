import type { ImprovementProposal, LearningStats, SystemsAvailability } from '@senars/protocol/index';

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
