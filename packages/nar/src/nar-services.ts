import type { ParameterLedger } from '@senars/config/parameter-ledger';
import { DriveManager } from '@senars/drives';
import { type GameAttachOptions } from '@senars/facade/games';
import { consolidateLearning } from '@senars/facade/index';
import type { SystemOneRuntime } from '@senars/facade/system-one';
import type { FocusBag } from '@senars/focus/FocusBag';
import type { GameFocus, GameFocusOptions, ReflexBindable } from '@senars/focus/GameFocus';
import type { ConversationGame } from '@senars/game/impls/ConversationGame';
import type { SelfMetaGameImpl } from '@senars/game/impls/SelfMetaGame';
import { GovernanceResolver } from '@senars/governance/pipeline';
import { SchemaInductor } from '@senars/learning/schema-induction';
import type { LMService, SeNARSRegistry } from '@senars/lm';
import type { EmbeddingCache } from '@senars/lm/system-one/embedding-cache';
import type { MiningBag } from '@senars/lm/system-one/hard-negatives';
import type { TraceGradeInput, TraceGradeResult } from '@senars/lm/system-one/trace-grader';
import type { CognitiveDispatcher, JudgmentManifold } from '@senars/lm/system-one/types';
import type { EpisodeConsolidator } from '@senars/memory/episode-consolidator';
import type { ProofMettaProposer } from '@senars/meta/index';
import { MetricsCollector } from '@senars/metrics';
import type { Reflex } from '@senars/reflex/Reflex';
import type { RLFPLearner } from '@senars/rlfp';
import { RuleProcessor, type RuleTableStore } from '@senars/rules';
import type { CognitiveEvent } from '@senars/schemas/index';
import { ReasoningAboutReasoning } from '@senars/self';
import { NarEventBus, type Task } from '@senars/types';
import type { Episode } from '@senars/types/episodic-memory';
import { type NARConfig } from './config';
import { NARExecution } from './nar-execution';
import { NARQuery } from './nar-query';

export abstract class NARServices extends NARQuery {

  getLMClient(): LMService | undefined {
    return this._lmService;
  }

  getProviderRegistry(): SeNARSRegistry | undefined {
    return this._registry;
  }

  getSelfAnalyzer(): ReasoningAboutReasoning | undefined {
    return this.self;
  }

  getRLFP(): RLFPLearner | undefined {
    return this.rlfp;
  }

  getProcessor(): RuleProcessor {
    return this.processor;
  }

  getPerceptionGate(): import('@senars/governance/gates/KernelPerceptionGate').KernelPerceptionGate {
    return this.gates.getPerceptionGate() as import('@senars/governance/gates/KernelPerceptionGate').KernelPerceptionGate;
  }

  getExecution(): NARExecution {
    return this.execution;
  }

  getCycleCount(): number {
    return this.execution.getCycleCount();
  }

  /** Lazily-owned SchemaInductor (Phase C); undefined without an LM service. */
  getSchemaInductor(): import('@senars/learning/schema-induction').SchemaInductor | undefined {
    if (!this.schemaInductor && this._lmService) {
      this.schemaInductor = new SchemaInductor(this.memory, this._lmService, {
        rng: this.rng,
      });
    }
    return this.schemaInductor;
  }

  /** Latest derivation chains (bounded ring) — SchemaInductor fuel (TODO25). */
  getDerivationChains(limit = 64): readonly (readonly Task[])[] {
    return this.proofRing.snapshot(limit);
  }

  /** Phase D (REFACTOR.todo1): live ProofStream over the bounded derivation ring. */
  getProofStream(signal?: AbortSignal): AsyncIterable<readonly Task[]> {
    return this.proofRing.stream(signal);
  }

  /** Phase B (REFACTOR.todo1): wire the shared parameter ledger into every writer NAR owns. */
  setParameterLedger(ledger: ParameterLedger): void {
    this.rlfp?.attachLedger(ledger);
    this.games.getSelfMetaGame().attachParameterLedger(ledger, 'self-meta-game');
  }

  /** Phase E (REFACTOR.todo1): attach the source-reputation track record (trust ceiling). */
  setSourceReputation(
    reputation: import('@senars/kernel/source-reputation').SourceReputation
  ): void {
    this.sourceReputation = reputation;
    this.gates.setReputation(reputation);
  }

  getSourceReputation(): import('@senars/kernel/source-reputation').SourceReputation | undefined {
    return this.sourceReputation;
  }

  /** Phase E: ProofMettaProposer for learning MeTTa rules from proof stream. */
  getProofMettaProposer(): ProofMettaProposer | undefined {
    return this.proofMettaProposer;
  }

  /** Phase E: GovernanceResolver for self-improvement proposals (schema promotion, etc.). */
  getGovernanceResolver(): GovernanceResolver {
    if (!this.governanceResolver) {
      const metaGame = this.games.getSelfMetaGame();
      this.governanceResolver = new GovernanceResolver(metaGame);
    }
    return this.governanceResolver;
  }

  getDriveManager(): DriveManager | undefined {
    return this.driveManager;
  }

  override getEventBus(): NarEventBus {
    return this.systemEventBus;
  }

  /** Get System One dispatcher (for proposeAndJudge, judge, synthesize). */
  override getSystemOneDispatcher(): CognitiveDispatcher | undefined {
    return this.systemOne.dispatcher;
  }

  /** Get System One manifold (for direct judgment access). */
  override getSystemOneManifold(): JudgmentManifold | undefined {
    return this.systemOne.manifold;
  }

  /** Get System One embedding cache (for zero-copy embeddings). */
  override getSystemOneEmbeddingCache(): EmbeddingCache | undefined {
    return this.systemOne.embeddingCache;
  }

  /** Phase E: Get JudgmentPipeline for comprehensive manifold evaluation (ADR-008). */
  getSystemOneJudgmentPipeline():
    | import('@senars/lm/system-one/judgment-pipeline').JudgmentPipeline
    | undefined {
    return this.systemOne.judgmentPipeline;
  }

  /** Get the unified decision facade (TODO23): decide/choose with provenance. */
  getSystemOneDecider(): import('@senars/lm/system-one/decide').Decider | undefined {
    return this.systemOne.decider;
  }

  /** Get System One groundedness gate (for egress filtering). */
  getSystemOneGroundednessGate(): SystemOneRuntime['groundednessGate'] {
    return this.systemOne.groundednessGate;
  }

  /** Get System One trace grader (E4 agent-trace grading; undefined when disabled). */
  getSystemOneTraceGrader(): ((trace: TraceGradeInput) => Promise<TraceGradeResult>) | undefined {
    return this.systemOne.traceGrader;
  }

  /** CLM contrastive exemplar memory (zero-shot scoring; undefined when disabled). */
  getSystemOneContrastive(
    correlationId = 'default'
  ): import('@senars/lm/system-one/contrastive').ContrastiveMemory | undefined {
    return this.systemOne.enabled ? this.systemOne.getContrastive(correlationId) : undefined;
  }

  /** Refresh CLM contrastive exemplars from live state (hard negatives + calibration). */
  refreshSystemOneContrastive(episodic?: import('@senars/memory').EpisodicMemory): Promise<void> {
    return this.systemOne.refreshContrastive(this, episodic);
  }

  /** Phase C (REFACTOR.todo1): AIKR-bounded learning maintenance (decay + pressure-gated drain). */
  async consolidateLearning(options: { budget?: number } = {}): Promise<void> {
    return consolidateLearning(this.facade, options);
  }
  /** Phase C (REFACTOR.todo1): periodic learning consolidation with interval check. */
  protected override async maybeConsolidateLearning(cycleCount: number, config: NARConfig): Promise<void> {
    const lc = config.learningConsolidation;
    if (!lc?.enabled || cycleCount % (lc.interval ?? 1) !== 0) return;
    await this.consolidateLearning({ budget: lc.budget });
  }
  /** Phase D (REFACTOR.todo2): the bounded mining bag, when config opts in. */
  getMiningBag(): MiningBag | undefined {
    return this.miningBag;
  }

  /** Phase B (REFACTOR.todo2): the episodic consolidation process, when enabled in config. */
  getEpisodeConsolidator(): EpisodeConsolidator | undefined {
    return this.episodeConsolidator;
  }

  /** Phase B: wire the summary sink post-construction (integrator owns persistence). */
  attachEpisodeConsolidatorSink(emit: (episode: Episode) => Promise<void> | void): void {
    this.episodeConsolidator?.setSink(emit);
  }

  /** Check if System One is enabled and initialized. */
  isSystemOneEnabled(): boolean {
    return this.systemOne.enabled;
  }

  /** The loaded rule table: enumerable, versioned, revertable (TODO29.a §5.10). */
  getRuleTable(): RuleTableStore {
    return this.ruleTable;
  }

  /** The seam's committed admissions and rejections, oldest evicted first. */
  getProposalLog(): readonly CognitiveEvent[] {
    return this.proposalLog.toArray();
  }


  attachManifoldReflex(gameFocus: ReflexBindable): Reflex | undefined {
    return this.systemOne.attachManifoldReflex(gameFocus);
  }

  getFocusBag(): FocusBag {
    return this.games.getFocusBag();
  }

  attachGame(game: GameFocusOptions['game'], options: GameAttachOptions = {}): GameFocus {
    return this.games.attachGame(game, options);
  }

  /** Remove a game's focus from the bag and drop its scoped gates (no residue). */
  detachGame(id: string): boolean {
    return this.games.detachGame(id);
  }

  getAttachedGames(): string[] {
    return this.games.getAttachedGames();
  }

  /** Attach a ConversationGameFocus for the bot's conversation loop. */
  attachConversationGame(options: GameAttachOptions = {}): {
    focus: GameFocus;
    game: ConversationGame;
  } {
    return this.games.attachConversationGame(options);
  }

  /** Self-meta-game (TODO17b D20): lazy — focus step reports route improvement proposals. */
  getSelfMetaGame(): SelfMetaGameImpl {
    return this.games.getSelfMetaGame();
  }

  /** Bind an LMReflex (TODO17 C1): undefined when the System One dispatcher is disabled. */
  attachLMReflex(
    gameFocus: ReflexBindable,
    options: { maxCandidates?: number } = {}
  ): Reflex | undefined {
    return this.systemOne.attachLMReflex(gameFocus, options);
  }

  getMetricsCollector(): MetricsCollector {
    return this._metricsCollector;
  }
}
