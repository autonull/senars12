/**
 * Metacognitive Analyzers as Fold Queries — Barrel Export
 *
 * Replaces direct NAR/self-host access with fold queries over the append-only log.
 */

export type { LogEntry, FoldQueryContext, AnalyzerResult } from './fold-queries/types';
export type { CapabilitySnapshot, CapabilityDiff } from './fold-queries/capability';
export { getCapabilitySnapshotFold, diffCapabilitiesFold } from './fold-queries/capability';
export type { PerformancePatterns } from './fold-queries/performance';
export { analyzePerformancePatternsFold, identifySuccessfulStrategiesFold, analyzeTaskPatternsFold } from './fold-queries/performance';
export type { ResourceUsage } from './fold-queries/resource';
export { analyzeResourceUsageFold } from './fold-queries/resource';
export type { TermPattern } from './fold-queries/term-patterns';
export { analyzeTermPatternsFold } from './fold-queries/term-patterns';
export type { InferenceChain, PatternAnalysis } from './fold-queries/reasoning-patterns';
export { detectInefficientChainsFold, analyzeReasoningPatternsFold } from './fold-queries/reasoning-patterns';
export type { AgentPolicy } from './fold-queries/policy';
export { recomputePolicyFold } from './fold-queries/policy';
export type { QualityAssessment } from './fold-queries/quality';
export { assessQualityFold } from './fold-queries/quality';
export type { IdentifiedIssues } from './fold-queries/corrections';
export { identifyIssuesFold } from './fold-queries/corrections';
export type { CounterfactualScenario } from './fold-queries/counterfactual';
export { generateCounterfactualsFold } from './fold-queries/counterfactual';
