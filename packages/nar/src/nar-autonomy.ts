/**
 * NAR Autonomy — Autonomy loop, drives, games, self-meta-game.
 *
 * Extracted from NAR core to reduce file size and improve modularity.
 */

import type { NARConfig } from './config';
import { GameManager } from '@senars/facade/games';
import type { GameAttachOptions } from '@senars/facade/games';
import { DriveManager } from '@senars/drives';
import type { EventBus } from '@senars/events';
import type { AutonomyHeartbeat, AutonomyTickReport, AutonomyConfig } from '@senars/autonomy';
import { createAutonomyHeartbeat, resolveAutonomyConfig, DEFAULT_AUTONOMY_CONFIG } from '@senars/autonomy/index';
import type { FocusBag } from '@senars/focus/FocusBag';
import type { GameFocus, GameFocusOptions, ReflexBindable } from '@senars/focus/GameFocus';
import type { ConversationGame } from '@senars/game/impls/ConversationGame';
import type { SelfMetaGameImpl } from '@senars/game/impls/SelfMetaGame';
import { createGateRegistry, type GateRegistry } from '@senars/governance/gates/GateRegistry';
import type { RLFPLearner } from '@senars/rlfp';
import type { SystemOneRuntime } from '@senars/facade/system-one';
import { NARLM } from './nar-lm';
import type { LMService, SeNARSRegistry } from '@senars/lm';
import { RuleProcessor } from '@senars/rules';
import { ControlBudgets } from '@senars/kernel/control-budgets';
import type { LMProposalProducer } from '@senars/proposal/lm-rule-producer';
import type { ToolManager } from '@senars/tools';
import { ProofMettaProposer } from '@senars/meta';

export interface NarAutonomyDeps {
  config: NARConfig;
  eventBus: EventBus;
  systemOne: SystemOneRuntime;
  rng: any;
  gates: GateRegistry;
  processor: RuleProcessor;
  rlfp?: RLFPLearner;
  tools?: ToolManager;
  proposals?: LMProposalProducer;
  budgets?: ControlBudgets;
}

export class NarAutonomy {
  readonly config: NARConfig;
  readonly eventBus: EventBus;
  readonly systemOne: SystemOneRuntime;
  readonly gates: GateRegistry;
  readonly rng: any;
  readonly processor: RuleProcessor;
  readonly rlfp?: RLFPLearner;
  readonly tools?: ToolManager;
  readonly proposals?: LMProposalProducer;
  readonly budgets?: ControlBudgets;

  driveManager?: DriveManager;
  games?: GameManager;
  #autonomy: AutonomyHeartbeat | null = null;
  #self?: any;

  private io?: any;

  constructor(deps: NarAutonomyDeps) {
    const { config, eventBus, systemOne, rng, gates, processor, rlfp, tools, proposals, budgets } = deps;
    this.config = config;
    this.eventBus = eventBus;
    this.systemOne = systemOne;
    this.gates = gates;
    this.rng = rng;
    this.processor = processor;
    this.rlfp = rlfp;
    this.tools = tools;
    this.proposals = proposals;
    this.budgets = budgets;

    this.driveManager = new DriveManager({
      input: (text, type, truth) => this.io?.input?.(text, type, truth),
    });
    this.driveManager.setSystemEventBus(eventBus);

    const proofMettaProposer = config.proofMettaProposer?.enabled
      ? new ProofMettaProposer({
          maxRules: config.proofMettaProposer.maxRules,
          minConfidence: config.proofMettaProposer.minConfidence,
          patternMinSupport: config.proofMettaProposer.patternMinSupport,
        })
      : undefined;

    this.games = new GameManager(
      systemOne,
      rng,
      config.proposals,
      eventBus,
      proofMettaProposer,
      gates
    );
  }

  setIO(io: any): void {
    this.io = io;
    if (this.driveManager) {
      this.driveManager = new DriveManager({
        input: (text, type, truth) => io.input(text, type, truth),
      });
      this.driveManager.setSystemEventBus(this.eventBus);
    }
  }

  startAutonomy(): void {
    if (this.#autonomy) return;
    // TODO: NarAutonomy doesn't implement AutonomyNAR (missing memory, execution, etc.)
    // This would require integrating with the main NAR instance to provide the full port.
    // For now, autonomy is managed by the main NAR class in core.ts.
    // const config = resolveAutonomyConfig(this.config.autonomy);
    // this.#autonomy = createAutonomyHeartbeat(/* AutonomyNAR port */);
  }

  async autonomyTick(): Promise<AutonomyTickReport | null> {
    if (!this.#autonomy) return null;
    return this.#autonomy.tick();
  }

  getAutonomyConfig(): AutonomyConfig {
    return this.#autonomy?.config ?? DEFAULT_AUTONOMY_CONFIG;
  }

  getFocusBag(): FocusBag | undefined {
    return this.games?.getFocusBag?.();
  }

  attachGame(game: GameFocusOptions['game'], options: GameAttachOptions = {}): GameFocus {
    return this.games!.attachGame(game, options);
  }

  detachGame(id: string): boolean {
    return this.games?.detachGame?.(id) ?? false;
  }

  getAttachedGames(): string[] {
    return this.games?.getAttachedGames?.() ?? [];
  }

  attachConversationGame(options: GameAttachOptions = {}): { focus: GameFocus; game: ConversationGame } {
    return this.games!.attachConversationGame(options);
  }

  getSelfMetaGame(): SelfMetaGameImpl {
    return this.games!.getSelfMetaGame();
  }

  attachLMReflex(
    gameFocus: ReflexBindable,
    options: { maxCandidates?: number } = {}
  ): any {
    return this.systemOne.attachLMReflex(gameFocus, options);
  }

  attachManifoldReflex(gameFocus: ReflexBindable): any {
    return this.systemOne.attachManifoldReflex(gameFocus);
  }

  getDriveManager(): DriveManager | undefined {
    return this.driveManager;
  }

  getEventBus(): EventBus {
    return this.eventBus;
  }

  getSystemOneDispatcher(): any {
    return this.systemOne.dispatcher;
  }

  getSystemOneManifold(): any {
    return this.systemOne.manifold;
  }

  getSystemOneEmbeddingCache(): any {
    return this.systemOne.embeddingCache;
  }

  getSystemOneJudgmentPipeline(): any {
    return this.systemOne.judgmentPipeline;
  }

  getSystemOneDecider(): any {
    return this.systemOne.decider;
  }

  getSystemOneGroundednessGate(): any {
    return this.systemOne.groundednessGate;
  }

  getSystemOneTraceGrader(): any {
    return this.systemOne.traceGrader;
  }

  getSystemOneContrastive(correlationId = 'default'): any {
    return this.systemOne.enabled ? this.systemOne.getContrastive(correlationId) : undefined;
  }

  refreshSystemOneContrastive(episodic?: any): Promise<void> {
    return this.systemOne.refreshContrastive(this as any, episodic);
  }
}