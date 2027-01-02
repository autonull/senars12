import { Effect } from 'effect';
import { MeTTaError, MeTTaReason } from '../core/errors';
import { equalAtoms } from '../core/hash';
import type { MeTTaContext } from '../runtime/context';
import type { MeTTaAtom } from '../types/ast';
import type { MeTTaSpace } from '../types/space';
import { ReductionPipeline, type ReductionRule } from './reduce';

export const DEFAULT_MAX_STEPS = 10000;

export interface MeTTaReductionStep {
  readonly from: MeTTaAtom;
  readonly to: MeTTaAtom;
}

export interface MeTTaEvaluation {
  readonly atom: MeTTaAtom;
  readonly steps: MeTTaReductionStep[];
}

export class MeTTaInterpreter {
  private readonly spaces = new Map<string, MeTTaSpace>();
  private readonly pipeline = new ReductionPipeline();

  constructor(private readonly context: Partial<MeTTaContext> = {}) {}

  addSpace(space: MeTTaSpace): void {
    this.spaces.set(space.id, space);
  }

  addRule(pattern: MeTTaAtom, body: MeTTaAtom): void {
    this.pipeline.addRule(pattern, body);
  }

  ruleCount(): number {
    return this.pipeline.ruleCount();
  }

  listRules(): readonly ReductionRule[] {
    return this.pipeline.listRules();
  }

  clearRules(): void {
    this.pipeline.clearRules();
  }

  evaluate(
    program: MeTTaAtom,
    spaceId = 'default',
    overrides: Partial<MeTTaContext> = {}
  ): Effect.Effect<MeTTaAtom, MeTTaError> {
    return Effect.map(
      this.evaluateWithTrace(program, spaceId, overrides),
      (evaluation) => evaluation.atom
    );
  }

  evaluateWithTrace(
    program: MeTTaAtom,
    spaceId = 'default',
    overrides: Partial<MeTTaContext> = {}
  ): Effect.Effect<MeTTaEvaluation, MeTTaError> {
    const space = this.spaces.get(spaceId);
    if (!space) {
      return Effect.fail(new MeTTaError(MeTTaReason.SPACE_NOT_FOUND, `Space ${spaceId} not found`));
    }

    const maxSteps = overrides.maxSteps ?? this.context.maxSteps ?? DEFAULT_MAX_STEPS;
    let current = program;
    const steps: MeTTaReductionStep[] = [];

    for (let i = 0; i < maxSteps; i++) {
      const reduced = this.pipeline.reduce(current);
      if (equalAtoms(reduced, current)) return Effect.succeed({ atom: current, steps });
      steps.push({ from: current, to: reduced });
      current = reduced;
    }

    return Effect.fail(
      new MeTTaError(
        MeTTaReason.STEP_LIMIT,
        `Evaluation did not reach a normal form in ${maxSteps} steps`,
        {
          maxSteps,
          spaceId,
        }
      )
    );
  }
}
