/**
 * Kernel Truth — NAL truth algebra barrel.
 */

export * from './truth-core';
export {
  type IndependenceStatus,
  isTruthEqual,
  type TruthOp,
  getTruthOp,
  type TruthTableEntry,
  generateTruthTable,
  verifyTruthLaws,
} from './truth-verification';
