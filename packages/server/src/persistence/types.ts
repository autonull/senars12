/** Current on-disk schema version. Bump when CognitiveState shape changes; add a StateMigrator upgrader for the previous version. */
export const CURRENT_STATE_VERSION = 2;

export interface CognitiveState {
  version: number;
  timestamp: number;
  tenantId: string;
  sessionId: string;
  subsystems: {
    concepts: ConceptState[];
    episodes: EpisodeState[];
    beliefs: BeliefState[];
    skills: SkillState[];
    drives: DriveState;
    rlfp: RlFPState;
    schemas: SchemaState;
    capabilities: CapabilityState;
    dialogue: DialogueState;
    focus: FocusState;
    economy: EconomyState;
    kernel: KernelState;
  };
  metadata: {
    savedAt: number;
    clientVersion: string;
    serverVersion: string;
    checksum: string;
    /** Original version when this state was upgraded by StateMigrator during load. */
    migratedFrom?: number;
  };
}

export interface ConceptState {
  id: string;
  term: string;
  truth: { frequency: number; confidence: number };
  source: string;
  createdAt: number;
  accessCount: number;
  lastAccessed: number;
}

export interface EpisodeState {
  id: string;
  sessionId: string;
  turns: TurnState[];
  startTime: number;
  endTime: number;
  metadata: Record<string, unknown>;
}

export interface TurnState {
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  toolCalls?: ToolCallState[];
  toolResults?: ToolResultState[];
  timestamp: number;
}

export interface ToolCallState {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface ToolResultState {
  toolCallId: string;
  name: string;
  result: unknown;
  error?: string;
}

export interface BeliefState {
  id: string;
  proposition: string;
  truth: { frequency: number; confidence: number };
  evidence: string[];
  createdAt: number;
  revisedAt: number;
}

export interface SkillState {
  id: string;
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  successRate: number;
  useCount: number;
  createdAt: number;
  lastUsed: number;
}

export interface DriveState {
  drives: Record<string, { value: number; target: number; decay: number }>;
  lastUpdated: number;
}

export interface RlFPState {
  policies: Record<string, PolicyState>;
  rewards: RewardRecord[];
  explorationRate: number;
}

export interface PolicyState {
  id: string;
  stateFeatures: number[];
  action: string;
  qValue: number;
  visitCount: number;
  lastUpdated: number;
}

export interface RewardRecord {
  taskType: string;
  reward: number;
  timestamp: number;
  metadata: Record<string, unknown>;
}

export interface SchemaState {
  schemas: Record<string, SchemaRecord>;
  inductions: InductionRecord[];
}

export interface SchemaRecord {
  id: string;
  pattern: string;
  variables: string[];
  confidence: number;
  support: number;
  createdAt: number;
}

export interface InductionRecord {
  id: string;
  sourceEpisodes: string[];
  schemaId: string;
  confidence: number;
  timestamp: number;
}

export interface CapabilityState {
  registered: CapabilityRecord[];
  active: string[];
}

export interface CapabilityRecord {
  id: string;
  type: 'tool' | 'rule' | 'template';
  code: string;
  schema: Record<string, unknown>;
  registeredAt: number;
  validated: boolean;
}

export interface DialogueState {
  sessions: DialogueSessionState[];
  retrospectives: RetrospectiveState[];
  reconsolidationQueue: string[];
}

export interface DialogueSessionState {
  id: string;
  userId: string;
  turns: TurnState[];
  createdAt: number;
  updatedAt: number;
}

export interface RetrospectiveState {
  id: string;
  sessionId: string;
  lessons: LessonState[];
  corrections: CorrectionState[];
  strategyAudit: StrategyAuditEntry[];
  createdAt: number;
}

export interface LessonState {
  id: string;
  pattern: string;
  confidence: number;
  applicability: string[];
}

export interface CorrectionState {
  id: string;
  originalTurn: string;
  correctedTurn: string;
  reason: string;
}

export interface StrategyAuditEntry {
  strategy: string;
  slotType: string;
  performance: number;
  timestamp: number;
}

export interface FocusState {
  attention: AttentionRecord[];
  bags: FocusBagState[];
}

export interface AttentionRecord {
  conceptId: string;
  weight: number;
  timestamp: number;
}

export interface FocusBagState {
  id: string;
  name: string;
  concepts: string[];
  capacity: number;
  currentSize: number;
}

export interface EconomyState {
  budgetAllocations: BudgetAllocation[];
  transactions: TransactionRecord[];
  voiScores: Record<string, number>;
}

export interface BudgetAllocation {
  scope: string;
  allocated: number;
  consumed: number;
  period: number;
}

export interface TransactionRecord {
  id: string;
  from: string;
  to: string;
  amount: number;
  type: 'allocation' | 'consumption' | 'reward' | 'penalty';
  timestamp: number;
}

export interface KernelState {
  cycleCount: number;
  budgetState: BudgetState;
  admissionState: AdmissionState;
  reputationState: ReputationState;
}

export interface BudgetState {
  total: number;
  consumed: number;
  remaining: number;
  scopes: Record<string, { allocated: number; consumed: number }>;
}

export interface AdmissionState {
  admitted: number;
  rejected: number;
  threshold: number;
  pending: number;
}

export interface ReputationState {
  sources: Record<string, { score: number; count: number }>;
}

export interface PersistenceOptions {
  incremental?: boolean;
  sinceVersion?: number;
  /** Migrate loaded state up to this schema version (default CURRENT_STATE_VERSION). No downgrades. */
  targetVersion?: number;
  includeSubsystems?: (keyof CognitiveState['subsystems'])[];
  compression?: boolean;
}

export interface CheckpointMetadata {
  version: number;
  timestamp: number;
  tenantId: string;
  sessionId: string;
  size: number;
  subsystems: string[];
  incremental: boolean;
  parentVersion?: number;
}
export function createDefaultSubsystems(now: number = Date.now()): CognitiveState['subsystems'] {
  return {
    concepts: [],
    episodes: [],
    beliefs: [],
    skills: [],
    drives: { drives: {}, lastUpdated: now },
    rlfp: { policies: {}, rewards: [], explorationRate: 0.1 },
    schemas: { schemas: {}, inductions: [] },
    capabilities: { registered: [], active: [] },
    dialogue: { sessions: [], retrospectives: [], reconsolidationQueue: [] },
    focus: { attention: [], bags: [] },
    economy: { budgetAllocations: [], transactions: [], voiScores: {} },
    kernel: {
      cycleCount: 0,
      budgetState: { total: 0, consumed: 0, remaining: 0, scopes: {} },
      admissionState: { admitted: 0, rejected: 0, threshold: 0, pending: 0 },
      reputationState: { sources: {} }
    }
  };
}
