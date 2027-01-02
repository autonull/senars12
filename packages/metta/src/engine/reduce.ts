import { getOp } from '../core/ops';
import type { ExpressionAtom, MeTTaAtom, SymbolAtom } from '../types/ast';
import { isExpression, isSymbol, isVariable } from '../types/ast';
import { applySubst, type Substitution, unify } from './unify';

export interface ReductionRule {
  readonly pattern: MeTTaAtom;
  readonly body: MeTTaAtom;
}

export class ReductionPipeline {
  private readonly rules: ReductionRule[] = [];

  addRule(pattern: MeTTaAtom, body: MeTTaAtom): void {
    this.rules.push({ pattern, body });
  }

  ruleCount(): number {
    return this.rules.length;
  }

  listRules(): readonly ReductionRule[] {
    return [...this.rules];
  }

  clearRules(): void {
    this.rules.length = 0;
  }

  reduce(atom: MeTTaAtom, subst: Substitution = new Map()): MeTTaAtom {
    if (isVariable(atom)) {
      const name = (atom as { name: string }).name;
      const value = subst.get(name);
      return value ?? atom;
    }

    if (!isExpression(atom)) {
      return atom;
    }

    const reducedArgs = atom.args.map((arg) => this.reduce(arg, subst));
    const expression: ExpressionAtom = reducedArgs.some((arg, index) => arg !== atom.args[index])
      ? { kind: atom.kind, operator: atom.operator, args: reducedArgs }
      : atom;

    const rewritten = this.applyRules(expression);
    if (rewritten !== undefined) return rewritten;

    if (!isSymbol(expression.operator)) return expression;
    const opName = (expression.operator as SymbolAtom).value;
    const op = getOp(opName);
    if (!op) return expression;
    try {
      return op.execute(...expression.args) as MeTTaAtom;
    } catch {
      return expression;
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
