/**
 * Kernel Reduce — term reduction and normalization rules.
 *
 * Reductions simplify terms, eliminate redundancies, and compute
 * normal forms. They are distinct from inference rules: they don't
 * create new knowledge, they restructure existing terms.
 */

export * from './reduce-engine';
export * from './reduce-builtin-rules';
export * from './reduce-normal-form';
