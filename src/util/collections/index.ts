/**
 * Bounded buffer and selection primitives shared by every package's
 * bounded logs, bags, and priority ordering.
 */

export type { BoundedMapOptions } from '../bounded-map';

export { BoundedMap } from '../bounded-map';
// Grouping and indexing
export {
  buckets,
  entryKey,
  groupBy,
  indexBy,
  indexMap,
  keyedBy,
  mapToRecord,
  mapValues,
} from './grouping';
// Iteration and selection
export {
  edgeKey,
  joinKey,
  keyedRank,
  selectByPriority,
  selectTopN,
  splitKey,
} from './iteration';
export type {
  BoundedContainer,
  KeyedSetStore,
  KeyedStore,
  OverflowPolicy,
  ReadOnlyLookup,
} from './ring-buffer';
// Ring buffer and capping
export {
  BoundedRing,
  chunk,
  collectUpTo,
  perPart,
  pushCapped,
  shareCount,
  shareOf,
  takeFirst,
  takeLast,
  trimCapped,
} from './ring-buffer';
export {
  accumulate,
  addToSet,
  flatUnique,
  getOrInsert,
  incrementCount,
  lastByKey,
  removeBy,
  removeFromSet,
  removeLastBy,
  unique,
  uniqueBy,
} from './set-map';
export type {
  EvictByScore,
  RankOptions,
} from './sorting';
// Sorting and ranking
export {
  insertByScoreDesc,
  maxBy,
  maxScore,
  minBy,
  minScore,
  rankBy,
  sortBy,
  victimBy,
} from './sorting';
export type { ContainerStats } from './stats';
// Statistics
export { containerStats } from './stats';
