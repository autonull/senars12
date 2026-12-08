import type { GateRegistry } from '@senars/governance/gates/GateRegistry';
import type { LMService, SeNARSRegistry } from '@senars/lm';
import {
  BidirectionalFeedbackLoop,
  getQualityModel,
  ProactiveEnricher,
  shadowValidator,
} from '@senars/lm';
import { createSystemOneLMRuleAdapter } from '@senars/lm/system-one/rule-adapter';
import type { Memory } from '@senars/memory';
import type { Task } from '@senars/types';

export interface LMEnrichmentStats {
  cycles: number;
  conceptsEnriched: number;
  hypothesesGenerated: number;
}

export interface FeedbackStats {
  pendingValidations: number;
}

/** F5: System One accessors wiring the adapter-driven consumers (shadow conflict head, novelty gate). */
export interface NARLMSystemOneDeps {
  getDispatcher: () => unknown;
  getManifold: () => unknown;
  getEmbeddingCache: () => unknown;
}

export class NARLM {
  private readonly feedbackLoop?: BidirectionalFeedbackLoop;
  private readonly enricher?: ProactiveEnricher;

  constructor(
    private readonly memory: Memory,
    private readonly registry?: SeNARSRegistry,
    lmService?: LMService,
    enableBidirectionalFeedback?: boolean,
    enableProactiveEnrichment?: boolean,
    systemOneDeps?: NARLMSystemOneDeps,
    private readonly gates?: GateRegistry
  ) {
    if (lmService) {
      const systemOne =
        systemOneDeps && systemOneDeps.getManifold()
          ? {
              adapter: createSystemOneLMRuleAdapter({
                dispatcher: systemOneDeps.getDispatcher() as Parameters<
                  typeof createSystemOneLMRuleAdapter
                >[0]['dispatcher'],
                nar: {
                  getCycleCount: () => 0,
                  getSystemOneEmbeddingCache: systemOneDeps.getEmbeddingCache,
                  getSystemOneManifold: systemOneDeps.getManifold,
                },
              }),
            }
          : undefined;
      if (systemOne) shadowValidator.setSystemOne(systemOne);
      // Both loops admit through the owner's gates; without one they admit nowhere.
      if (enableBidirectionalFeedback && this.gates) {
        this.feedbackLoop = new BidirectionalFeedbackLoop(memory, lmService, this.gates);
      }
      if (enableProactiveEnrichment && this.gates) {
        this.enricher = new ProactiveEnricher(memory, lmService, this.gates, {}, systemOne);
      }
    }
  }

  getFeedbackLoop(): BidirectionalFeedbackLoop | undefined {
    return this.feedbackLoop;
  }

  getEnricher(): ProactiveEnricher | undefined {
    return this.enricher;
  }

  getQualityModel() {
    return this.registry ? getQualityModel(this.registry) : undefined;
  }

  async processHypothesisWithFeedback(hypothesis: Task): Promise<boolean> {
    const result = this.feedbackLoop ? await this.feedbackLoop.processHypothesis(hypothesis) : null;
    return result !== null;
  }

  async enrichMemory(): Promise<void> {
    await this.enricher?.runEnrichmentCycle();
  }

  getEnrichmentStats(): LMEnrichmentStats | null {
    const stats = this.enricher?.getStats();
    return stats
      ? {
          cycles: stats.enrichmentCycles,
          conceptsEnriched: stats.totalConceptsEnriched,
          hypothesesGenerated: stats.totalHypothesesGenerated,
        }
      : null;
  }

  getFeedbackStats(): FeedbackStats | null {
    return this.feedbackLoop
      ? { pendingValidations: this.feedbackLoop.getPendingValidations().length }
      : null;
  }
}
