/**
 * Variable extended NAL rules: variable dependency.
 */
import type { Term } from '@senars/terms';
import { TermBuilder, termsEqual } from '@senars/terms';
import { getVars } from '../impls/rule-builder';
import type { RuleFn } from '../types';

export const variableDependency: RuleFn = ([t1, t2]: [Term, Term]): Term | undefined => {
  const vars1 = getVars(t1);
  const vars2 = getVars(t2);
  if (vars1.length === 0 || vars2.length === 0) return undefined;
  const shared = vars1.filter((v1) => vars2.some((v2) => termsEqual(v2, v1)));
  if (shared.length === 0) return undefined;
  return TermBuilder.conjunction(...shared);
};
