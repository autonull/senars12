/**
 * NAR Memory — Beliefs, goals, query, trace, formalizer, concepts.
 *
 * Extracted from NAR core to reduce file size and improve modularity.
 */

import type { Term, Task, TruthType as Truth } from '@senars/types';
import type { BeliefTruth } from '@senars/terms/truth';
import type { Concept } from '@senars/memory';
import { QueryAPI, ReasoningTrace } from '@senars/query';
import type { Memory } from '@senars/memory';
import type { NLContext } from '@senars/nl/understanding';
import type {
  Formalizer,
  PerceivedAdmission,
  PerceivedInterpretation,
} from '@senars/nl/formalizer';
import type { Explanation, ConflictExplanation } from '@senars/nl/explanation';
import { LogStoreStatePersister } from '@senars/log/StatePersister';
import type { LogStore } from '@senars/log/store';
import { rngBoundaryPort } from './config';
import { rehydrateTask } from '@senars/task/recovery';
import { currentIdCount, primeIdCount } from '@senars/util/id';
import type { RLFPLearner } from '@senars/rlfp';
import type { DriveManager } from '@senars/drives';
import { RuleProcessor } from '@senars/facade/RuleProcessor';
import { CognitiveController } from '@senars/cognitive';
import { ControlBudgets } from '@senars/kernel/control-budgets';
import type { EventBus } from '@senars/events';
import type { ParameterLedger } from '@senars/config/parameter-ledger';
import type { KernelRewind } from './kernel/rewind';
import type { NARConfig } from './config';

export interface NarMemoryDeps {
  memory: Memory;
  query: QueryAPI;
  traceAPI: ReasoningTrace;
  config: NARConfig;
  eventBus: EventBus;
  processor: RuleProcessor;
  cognitiveController: CognitiveController;
  controlBudgets: ControlBudgets;
  rlfp?: RLFPLearner;
  driveManager?: DriveManager;
  logStore?: LogStore;
  kernelRewind?: KernelRewind;
}

export class NarMemory {
  readonly memory: Memory;
  readonly query: QueryAPI;
  readonly traceAPI: ReasoningTrace;
  readonly config: NARConfig;
  readonly eventBus: EventBus;
  readonly processor: RuleProcessor;
  readonly cognitiveController: CognitiveController;
  readonly controlBudgets: ControlBudgets;
  readonly rlfp?: RLFPLearner;
  readonly driveManager?: DriveManager;

  private persister?: LogStoreStatePersister;

  constructor(deps: NarMemoryDeps) {
    this.memory = deps.memory;
    this.query = deps.query;
    this.traceAPI = deps.traceAPI;
    this.config = deps.config;
    this.eventBus = deps.eventBus;
    this.processor = deps.processor;
    this.cognitiveController = deps.cognitiveController;
    this.controlBudgets = deps.controlBudgets;
    this.rlfp = deps.rlfp;
    this.driveManager = deps.driveManager;

    if (this.config.persistState && this.config.logStore) {
      const rngPort = rngBoundaryPort(this.config.rng);
      this.persister = new LogStoreStatePersister(this.config.logStore, {
        config: this.config,
        memory: this.memory,
        processor: this.processor,
        driveManager: this.driveManager,
        attentionReport: () => this.attentionReport(),
        query: this.query,
        boundary: {
          getCycleCount: () => 0,
          setCycleCount: (count: number) => { },
          pendingTasks: () => [],
          restorePending: (records: any[]) => {
            let restored = 0;
            for (const record of records) {
              const task = rehydrateTask(record, record.type ?? 'belief');
              if (!task) continue;
              restored++;
            }
            return restored;
          },
          idHighWater: () => currentIdCount(),
          primeIdHighWater: (count: number) => primeIdCount(count),
          rngState: rngPort.rngState,
          setRngState: rngPort.setRngState,
        },
      });
    }
  }

  getConcept(term: Term): Concept | undefined {
    return this.memory.getConcept(term);
  }

  getStatistics() {
    return this.memory.getStatistics?.();
  }

  getBeliefs(filter?: Record<string, unknown>): Task[] {
    return this.query.getBeliefs(filter);
  }

  getRevisionHistory(term: Term): Array<{
    truth: BeliefTruth;
    stampId: string;
    timestamp: number;
    source: 'input' | 'derivation' | 'revision' | 'inference';
  }> {
    return this.memory.getRevisionHistory(term);
  }

  getGoals(filter?: Record<string, unknown>): Task[] {
    return this.query.getGoals(filter);
  }

  getQuestions(filter?: Record<string, unknown>): Task[] {
    return this.query.getQuestions(filter);
  }

  queryTerm(term: Term, filter?: Record<string, unknown>) {
    return this.query.query(term, filter);
  }

  ask(question: string | Term) {
    return this.query.ask(question);
  }

  async askWithDerivation(question: string | Term): Promise<any> {
    const { askWithDerivation } = await import('@senars/facade/index');
    return askWithDerivation(this as any, question as string);
  }

  getDerivationHistory(task: Task) {
    return this.traceAPI.getDerivationHistory(task);
  }

  traceTerm(term: Term) {
    return this.traceAPI.trace(term);
  }

  explain(conclusion: Task) {
    return this.traceAPI.explain(conclusion);
  }

  getFormalizer(): Formalizer {
    const { getFormalizer } = require('@senars/facade/index');
    return getFormalizer(this as any);
  }

  formalize(text: string, ctx?: NLContext): Promise<PerceivedInterpretation> {
    const { formalize } = require('@senars/facade/index');
    return formalize(this as any, text, ctx);
  }

  perceive(text: string, ctx?: NLContext): Promise<PerceivedAdmission> {
    const { perceive } = require('@senars/facade/index');
    return perceive(this as any, text, ctx);
  }

  async explainDerivation(conclusion: string | Term): Promise<Explanation> {
    const { explainDerivation } = require('@senars/facade/index');
    return explainDerivation(this as any, conclusion);
  }

  findContradictions(): Array<{ a: string; b: string }> {
    const { findContradictions } = require('@senars/facade/index');
    return findContradictions(this as any);
  }

  async explainConflict(a: string | Term, b: string | Term): Promise<ConflictExplanation> {
    const { explainConflict } = await import('@senars/facade/index');
    return explainConflict(this as any, a, b);
  }

  getDerivationChains(limit = 64): readonly (readonly Task[])[] {
    return [];
  }

  async *getProofStream(signal?: AbortSignal): AsyncIterable<readonly Task[]> {
  }

  setParameterLedger(ledger: ParameterLedger): void {
  }

  getSourceReputation(): any {
    return undefined;
  }

  attentionReport(): { concepts: Array<{ term: string; priority: number }>; total: number } {
    const concepts = this.memory.listConcepts?.() ?? [];
    const top = concepts
      .slice()
      .sort((a, b) => b.priority - a.priority)
      .slice(0, 20)
      .map((c) => ({ term: c.term.toString(), priority: c.priority }));
    return { concepts: top, total: concepts.length };
  }

  loadDomain(domain: { name: string; beliefs: string[] }): void {
    for (const belief of domain.beliefs) {
      // Input goes through NAR.io.input()
    }
  }

  async askNaturalLanguage(question: string): Promise<string> {
    const { askNaturalLanguage } = await import('@senars/facade/index');
    return askNaturalLanguage(this as any, question);
  }
}