/**
 * NAR facade port — the subset of NAR that the facade functions need.
 * Extracted to break nar.ts <-> facade/index.ts cycle.
 */

import type { LanguageModel } from 'ai';
import type { CognitiveController } from '@senars/cognitive';
import type { GovernanceResolver } from '@senars/governance/pipeline';
import type { GateRegistry } from '@senars/governance/gates/GateRegistry';
import type { KernelPerceptionGate } from '@senars/governance/gates/KernelPerceptionGate';
import type { SchemaInductor } from '@senars/learning/schema-induction';
import type { SeNARSRegistry } from '@senars/lm';
import type { LMService } from '@senars/lm/lm-service';
import type { LMRule } from '@senars/lm/rule/LMRule';
import type { ContrastiveMemory } from '@senars/lm/system-one/contrastive';
import type { EmbeddingCache } from '@senars/lm/system-one/embedding-cache';
import type { MiningBag } from '@senars/lm/system-one/hard-negatives';
import type { CognitiveDispatcher, JudgmentManifold } from '@senars/lm/system-one/types';
import type { Memory } from '@senars/memory';
import type { EpisodeConsolidator } from '@senars/memory/episode-consolidator';
import type { ProofMettaProposer } from '@senars/meta/index';
import type { NARConfig } from '@senars/nar/config';
import type { NARExecution } from '@senars/nar/nar-execution';
import type { NARIO } from '@senars/nar/nar-io';
import type { QueryAPI } from '@senars/query/api';
import type { RLFPLearner } from '@senars/rlfp';
import type { RuleProcessor } from '@senars/rules/impls/processor';
import type { Term } from '@senars/terms';
import type { Tool } from '@senars/tools';
import type { ToolManager } from '@senars/tools/impls/ToolManager';
import type { Task, TaskType, TruthType } from '@senars/types';
import type { NarEventBus } from '@senars/types/events';

export interface NARFacadePort {
  getProviderRegistry(): SeNARSRegistry | undefined;
  input(
    input: string | Term,
    type?: TaskType,
    truth?: TruthType,
    correlationId?: string
  ): Promise<void>;
  executeTool(tool: string, args: Record<string, unknown>): Promise<unknown>;
  getSystemOneDispatcher(): CognitiveDispatcher | undefined;
  getCycleCount(): number;
  getSystemOneEmbeddingCache(): EmbeddingCache | undefined;
  getSystemOneManifold(): JudgmentManifold | undefined;
  logger: import('@senars/types/lifecycle').ScopedLogger | undefined;
  getSystemEventBus(): NarEventBus;
  getProcessor(): RuleProcessor;
  getConfig(): NARConfig;
  tools: ToolManager;
  getRLFP(): RLFPLearner | undefined;
  getController(): CognitiveController | undefined;
  getGovernanceResolver(): GovernanceResolver | undefined;
  getSchemaInductor(): SchemaInductor | undefined;
  getSystemOneContrastive(correlationId?: string): ContrastiveMemory | undefined;
  getEpisodeConsolidator(): EpisodeConsolidator | undefined;
  getMiningBag(): MiningBag | undefined;
  getProofMettaProposer(): ProofMettaProposer | undefined;
  getLMClient(): LMService | undefined;
  query: QueryAPI;
  memory: Memory;
  run(cycles: number, signal?: AbortSignal, correlationId?: string): Promise<number>;
  step(signal?: AbortSignal, correlationId?: string): Promise<number>;
  pause(): void;
  resume(): void;
  getControlState(): import('@senars/schemas').KernelControlState;
  getAutonomyConfig(): import('@senars/autonomy').AutonomyConfig;
  getEventBus(): NarEventBus;
  getRuleTable(): import('@senars/rules/impls/rule-table').RuleTableStore;
  getProposalLog(): readonly import('@senars/schemas').CognitiveEvent[];
  getFocusBag(): import('@senars/focus/FocusBag').FocusBag;
  getAttachedGames(): string[];
  getSelfMetaGame(): import('@senars/game/impls/SelfMetaGame').SelfMetaGameImpl;
  getMetricsCollector(): import('@senars/metrics').MetricsCollector;
  getExecution(): NARExecution | undefined;
  gates: GateRegistry;
  checkConstitutionViolation(belief: Task): boolean;
  /** Term-level constitution refusal (TODO16 §1.9 processor/perceive seams). */
  violatesConstitution?(term: Term): boolean;
  getConstitution(): Task[];
  io: NARIO;
  getPerceptionGate(): KernelPerceptionGate;
}
