import { SenarsError } from '@senars/errors';
import type { RewardDomain } from '@senars/schemas';
import type { CapabilityRisk } from '@senars/util/capability-risk';
import { accumulate } from '@senars/util/collections';
import { clamp, clamp01, clampSigned } from '@senars/util/numeric';
import type { FocusBag } from '@senars/focus/FocusBag';
import type { SelfRewardGate } from '@senars/governance/gates/KernelRewardGate';
import type { LearningEvent, Reflex } from '@senars/reflex/Reflex';

export type LearnerDomain = RewardDomain | 'external-reflex';

export interface DomainLearningEvent {
  domain: LearnerDomain;
  reward: number;
  focusId?: string;
  key?: string;
}

export class CrossDomainError extends SenarsError {
  constructor(learner: string, expected: string, got: string) {
    super(`${learner} declares domain ${expected} but received ${got}`, 'CROSS_DOMAIN', {
      learner,
      expected,
      got,
    });
  }
}

export abstract class DomainLearner {
  abstract readonly domain: LearnerDomain;
  abstract readonly risk: CapabilityRisk;

  protected guard(event: DomainLearningEvent): void {
    if (event.domain !== this.domain)
      throw new CrossDomainError(this.constructor.name, this.domain, event.domain);
  }

  abstract learn(event: DomainLearningEvent): void;
}

export class ReflexLearner extends DomainLearner {
  readonly domain: LearnerDomain = 'external-reflex';
  readonly risk = 'low' as const;
  constructor(private readonly reflex: Reflex) {
    super();
  }

  learn(event: DomainLearningEvent): void {
    this.guard(event);
    this.reflex.learn({ reward: event.reward } as LearningEvent);
  }
}

export class SchedulerAdapter extends DomainLearner {
  readonly domain: LearnerDomain = 'self-scheduler';
  readonly risk = 'low' as const;
  constructor(
    private readonly focusBag: FocusBag,
    private readonly learningRate = 0.05
  ) {
    super();
  }

  learn(event: DomainLearningEvent): void {
    this.guard(event);
    if (!event.focusId) return;
    const current = this.focusBag.getFocusWeights().get(event.focusId) ?? 0;
    const next = clamp01(current + this.learningRate * clampSigned(event.reward));
    this.focusBag.rebalanceWeights(new Map([[event.focusId, next]]));
  }
}

export class PreferenceRanker extends DomainLearner {
  readonly domain: LearnerDomain = 'self-explanation-rank';
  readonly risk = 'low' as const;
  private scores = new Map<string, { total: number; n: number }>();

  learn(event: DomainLearningEvent): void {
    this.guard(event);
    if (!event.key) return;
    const prev = { total: 0, n: 0 };
    accumulate(
      this.scores,
      event.key,
      () => prev,
      (running) => {
        running.total += event.reward;
        running.n += 1;
      }
    );
  }

  rank(): string[] {
    return [...this.scores.entries()]
      .sort((a, b) => b[1].total / b[1].n - a[1].total / a[1].n)
      .map(([key]) => key);
  }
}

export class ConfigOptimizer extends DomainLearner {
  readonly domain: LearnerDomain = 'self-config-proposal';
  readonly risk = 'medium' as const;
  constructor(private readonly proposals: SelfRewardGate) {
    super();
  }

  learn(event: DomainLearningEvent): void {
    this.guard(event);
  }

  suggestKnob(knob: string, value: number) {
    return this.proposals.submit('knob-tune', { knob, value }, 'self-config-proposal');
  }
}

export class PatchSelector extends DomainLearner {
  readonly domain: LearnerDomain = 'self-patch-score';
  readonly risk = 'high' as const;
  constructor(private readonly proposals: SelfRewardGate) {
    super();
  }

  learn(event: DomainLearningEvent): void {
    this.guard(event);
  }

  scorePatch(diffRef: string, score: number) {
    return this.proposals.submit('patch-apply', { diffRef, score }, 'self-patch-score');
  }
}

import { FunctionRegistry } from '@senars/util/registry';

export class LearnerRegistry extends FunctionRegistry<LearnerDomain, DomainLearner> {
  constructor() {
    super((learner) => learner.domain);
  }

  override register(learner: DomainLearner): void {
    super.register(learner);
  }

  dispatch(event: DomainLearningEvent): void {
    const learner = this.get(event.domain);
    if (!learner) throw new CrossDomainError('LearnerRegistry', 'registered domain', event.domain);
    learner.learn(event);
  }

  override get(domain: LearnerDomain): DomainLearner | undefined {
    return super.get(domain);
  }
}
