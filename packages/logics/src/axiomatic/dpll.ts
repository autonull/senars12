/** Shared DPLL SAT search for axiomatic model finding and MUS extraction. */

import type { Clause, Literal } from './ast';

export interface DpllHooks {
  /** Key identifying a literal's variable in the assignment map. */
  literalKey: (lit: Literal) => string;
  /** Stop the search early (timeout or model limit). */
  shouldStop?: () => boolean;
  /** Called when every clause and variable is satisfied. */
  onModel?: () => void;
}

/** Recursive DPLL with unit propagation; returns false when stopped or unsatisfiable. */
export function dpllSolve(
  clauses: readonly Clause[],
  variables: readonly string[],
  assignment: Map<string, boolean>,
  hooks: DpllHooks
): boolean {
  if (hooks.shouldStop?.()) return false;

  let changed = true;
  while (changed) {
    changed = false;
    for (const clause of clauses) {
      let unassignedCount = 0;
      let lastUnassigned: string | null = null;
      let clauseSatisfied = false;

      for (const lit of clause.literals) {
        const key = hooks.literalKey(lit);
        const value = assignment.get(key);
        if (value === undefined) {
          unassignedCount++;
          lastUnassigned = key;
        } else if ((value && lit.sign) || (!value && !lit.sign)) {
          clauseSatisfied = true;
          break;
        }
      }

      if (!clauseSatisfied) {
        if (unassignedCount === 0) return false;
        if (unassignedCount === 1 && lastUnassigned) {
          const lit = clause.literals.find((l) => hooks.literalKey(l) === lastUnassigned)!;
          assignment.set(lastUnassigned, lit.sign);
          changed = true;
        }
      }
    }
  }

  const allSatisfied = clauses.every((clause) =>
    clause.literals.some((lit) => {
      const value = assignment.get(hooks.literalKey(lit));
      return value !== undefined && ((value && lit.sign) || (!value && !lit.sign));
    })
  );
  if (allSatisfied && !variables.some((v) => !assignment.has(v))) {
    hooks.onModel?.();
  }

  const branchVar = variables.find((v) => !assignment.has(v));
  if (!branchVar) return true;

  for (const value of [true, false]) {
    assignment.set(branchVar, value);
    const cont = dpllSolve(clauses, variables, assignment, hooks);
    assignment.delete(branchVar);
    if (!cont && hooks.shouldStop?.()) return false;
    if (cont && !hooks.onModel) return true;
  }
  return true;
}
