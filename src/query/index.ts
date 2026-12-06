export type { TermFilter } from '../types/index';
export type { Answer, QueryResult } from './api';
export { createQueryAPI, QueryAPI } from './api';
export type { MemoryQueryFilter, MemoryQueryOptions, MemoryResult } from './memory-query';
export { episodeQualitySurface, MemoryQuery } from './memory-query';
export type { RelevanceOptions } from './relevance';
export {
  byRelevance,
  RELEVANCE_CONTAINMENT,
  RELEVANCE_EXACT,
  relevanceScore,
} from './relevance';
export type { DerivationNode, DerivationTree, ExplainResult, TraceResult } from './trace';
export { createReasoningTrace, ReasoningTrace } from './trace';
