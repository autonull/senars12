/**
 * Kernel Terms — barrel export.
 */

export { getPunctuation } from './codec/formatters';
export * from './codec/narsese';
export type { TermJSON, TermVisitor } from './intern';
// intern and unify are internal implementation details; re-export only what's needed
export {
  containsVariable,
  findSubterms,
  getConstants,
  getVariableSet,
  getVariables,
  isAtomic,
  isCompound,
  isUnifiable as internIsUnifiable,
  mapTerm,
  renameVariables as internRenameVariables,
  standardizeApart as internStandardizeApart,
  substitute,
  termComplexity,
  termEquals,
  termFromJSON,
  termHash,
  termInterner,
  termToJSON,
  visitTerm,
} from './intern';
export * from './term-internal';
// Re-export canonical functions (from term-internal/canonical via term-internal)
export {
  escapeConstant,
  formatTerm,
  fromNarsese,
  getOperatorSymbol,
  getPrecedence,
} from './term-internal/canonical';
export {
  type AntiUnifyResult,
  antiUnify,
  applySubstitution,
  composeSubst,
  getSubstitutionTerms,
  getSubstitutionVariables,
  invertSubstitution,
  type MatchResult,
  match,
  type Substitution,
  type UnifyOptions,
  type UnifyResult,
  unify,
  unifyAll,
} from './unify';
