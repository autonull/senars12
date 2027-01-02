import { Effect } from 'effect';
import { MeTTaError, MeTTaReason } from '../core/errors';
import { equalAtoms } from '../core/hash';
import { getOp } from '../core/ops';
import type { MeTTaContext } from '../runtime/context';
import type { ExpressionAtom, MeTTaAtom } from '../types/ast';
import { AtomKind, isSymbol } from '../types/ast';
import type { MeTTaSpace } from '../types/space';
import { applySubst, unify } from './unify';

export const DEFAULT_MAX_STEPS = 10000;

export interface MeTTaReductionStep {
  readonly from: MeTTaAtom;
  readonly to: MeTTaAtom;
}

export interface MeTTaEvaluation {
  readonly atom: MeTTaAtom;
  readonly steps: MeTTaReductionStep[];
}

interface RewriteRule {
  readonly pattern: MeTTaAtom;
  readonly body: MeTTaAtom;
}

export class MeTTaInterpreter {
  private readonly spaces = new Map<string, MeTTaSpace>();
  private readonly rules: RewriteRule[] = [];

  constructor(private readonly context: Partial<MeTTaContext> = {}) {}

  addSpace(space: MeTTaSpace): void {
    this.spaces.set(space.id, space);
  }

  addRule(pattern: MeTTaAtom, body: MeTTaAtom): void {
    this.rules.push({ pattern, body });
  }

  ruleCount(): number {
    return this.rules.length;
  }

  evaluate(
    program: MeTTaAtom,
    spaceId = 'default',
    overrides: Partial<MeTTaContext> = {}
  ): Effect.Effect<MeTTaAtom, MeTTaError> {
    return Effect.map(this.evaluateWithTrace(program, spaceId, overrides), (evaluation) => evaluation.atom);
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
      const reduced = this.reduce(current);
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

  private reduce(atom: MeTTaAtom): MeTTaAtom {
    if (atom.kind !== AtomKind.Expression) {
      return atom;
    }

    const reducedArgs = atom.args.map((arg) => this.reduce(arg));
    const expr: ExpressionAtom = reducedArgs.some((arg, index) => arg !== atom.args[index])
      ? { kind: atom.kind, operator: atom.operator, args: reducedArgs }
      : atom;

    const rewritten = this.applyRules(expr);
    if (rewritten !== undefined) return rewritten;

    if (!isSymbol(expr.operator)) return expr;
    const op = getOp(expr.operator.value);
    if (!op) return expr;
    try {
      return op.execute(...expr.args);
    } catch {
      return expr;
    }
  }

  private applyRules(expression: ExpressionAtom): MeTTaAtom | undefined {
    for (const rule of this.rules) {
      const subst = unify(rule.pattern, expression, new Map());
      if (subst) return applySubst(rule.body, subst);
    }
    return undefined;
  }
}
