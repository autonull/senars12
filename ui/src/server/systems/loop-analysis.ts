import { DECISION_AXES, DECISION_CALL_SITES, DECISION_POSITIONS, DECISION_QUERIES } from '@senars/decision/call-sites';
import { APPRAISAL_DIMENSIONS } from '@senars/loop/appraisal-types';
import { CONTRACT_TYPES, createContractRegistry } from '@senars/loop/contract';
import { RECORD_TYPES } from '@senars/loop/record';
import type { AnalysisStatus, LoopStatus, SystemsAvailability } from '@senars/protocol/index';
import type { AnalysisIssueLike, AnalysisSystemAnalysis, SystemsRuntime } from './types';
import { reasonOf, unavailable } from './helpers';

export function loopStatus(runtime?: SystemsRuntime): LoopStatus {
  let contracts: LoopStatus['contracts']['items'] = [];
  let contractsAvailability: SystemsAvailability = { available: true };
  try {
    contracts = createContractRegistry()
      .getAll()
      .map((contract) => ({
        id: contract.id,
        name: contract.name,
        type: contract.type,
        severity: contract.severity,
        description: contract.description,
        tags: [...contract.tags],
        enabled: contract.enabled,
      }));
  } catch (error) {
    contractsAvailability = unavailable(`Contract catalog unavailable: ${reasonOf(error)}`);
  }
  return {
    availability: { available: true },
    cycle: runtime?.getCycleCount?.() ?? 0,
    contracts: { availability: contractsAvailability, items: contracts },
    callSites: {
      availability: { available: true },
      items: DECISION_CALL_SITES.map((site) => ({
        id: site.id,
        file: site.file,
        contains: site.contains,
        query: site.query,
        axis: site.axis,
        position: site.position,
        budget: site.budget,
        timeoutMs: site.timeoutMs,
        rationale: site.rationale,
      })),
    },
    records: {
      availability: unavailable('No live loop record store is attached to this runtime.'),
      count: 0,
    },
    selfModel: unavailable('No loop self-model manager is attached to this runtime.'),
    vocabulary: {
      contractTypes: [...CONTRACT_TYPES],
      recordTypes: [...RECORD_TYPES],
      appraisalDimensions: [...APPRAISAL_DIMENSIONS],
      decisionAxes: [...DECISION_AXES],
      decisionPositions: [...DECISION_POSITIONS],
      decisionQueries: [...DECISION_QUERIES],
    },
  };
}

const mapIssue = (issue: AnalysisIssueLike) => ({
  type: issue.type,
  severity: issue.severity,
  description: issue.description,
  ...(typeof issue.value === 'number' ? { value: issue.value } : {}),
  ...(typeof issue.percentile === 'number' ? { percentile: issue.percentile } : {}),
  ...(typeof issue.startTerm === 'string' ? { startTerm: issue.startTerm } : {}),
  ...(typeof issue.endTerm === 'string' ? { endTerm: issue.endTerm } : {}),
  ...(typeof issue.length === 'number' ? { length: issue.length } : {}),
  ...(typeof issue.success === 'boolean' ? { success: issue.success } : {}),
  ...(typeof issue.duration === 'number' ? { duration: issue.duration } : {}),
});

const emptyAnalysis = (reason: string): AnalysisStatus => ({
  availability: unavailable(reason),
  capabilities: { availability: unavailable(reason), snapshot: null },
  quality: { availability: unavailable(reason), assessment: null },
  performance: {
    availability: unavailable(reason),
    ruleExecution: 0,
    memoryUsage: 0,
    throughput: 'unknown',
    successfulStrategies: [],
    taskProcessing: { avgProcessingTime: 0, queueDepth: 0, dropRate: 0 },
  },
  patterns: { availability: unavailable(reason), frequentPatterns: [], inefficientChains: [] },
  resources: {
    availability: unavailable(reason),
    conceptCount: 0,
    avgConceptPriority: 0,
    highPriorityConcepts: 0,
    lowPriorityConcepts: 0,
    memoryUsage: {},
  },
  issues: {
    availability: unavailable(reason),
    contradictions: [],
    inefficiencies: [],
    resourceIssues: [],
    performanceIssues: [],
  },
});

export async function analysisStatus(runtime?: SystemsRuntime): Promise<AnalysisStatus> {
  if (!runtime) return emptyAnalysis('No NAR runtime is active.');
  const analyzer = runtime.getSelfAnalyzer?.();
  if (!analyzer) return emptyAnalysis('ReasoningAboutReasoning is not enabled on this runtime.');

  let systemAnalysis: AnalysisSystemAnalysis | undefined;
  let systemAnalysisReason: string | undefined;
  if (analyzer.getSystemAnalysis) {
    try {
      systemAnalysis = await analyzer.getSystemAnalysis();
    } catch (error) {
      systemAnalysisReason = `System analysis failed: ${reasonOf(error)}`;
    }
  } else {
    systemAnalysisReason = 'System analysis is not exposed by this runtime.';
  }

  const capabilities = analyzer.getCapabilitySnapshot
    ? await analyzer.getCapabilitySnapshot().then(
        (snapshot) => ({ availability: { available: true }, snapshot: { ...snapshot } }),
        (error: unknown) => ({
          availability: unavailable(`Capability snapshot failed: ${reasonOf(error)}`),
          snapshot: null,
        })
      )
    : {
        availability: unavailable('Capability snapshot is not exposed by this runtime.'),
        snapshot: null,
      };

  const quality = analyzer.assessQuality
    ? await analyzer.assessQuality().then(
        (assessment) => ({ availability: { available: true }, assessment: { ...assessment } }),
        (error: unknown) => ({
          availability: unavailable(`Quality assessment failed: ${reasonOf(error)}`),
          assessment: null,
        })
      )
    : {
        availability: unavailable('Quality assessment is not exposed by this runtime.'),
        assessment: null,
      };

  const issues = analyzer.identifyIssues
    ? await analyzer.identifyIssues().then(
        (found) => ({
          availability: { available: true },
          contradictions: (found.contradictions ?? []).map(mapIssue),
          inefficiencies: (found.inefficiencies ?? []).map(mapIssue),
          resourceIssues: (found.resourceIssues ?? []).map(mapIssue),
          performanceIssues: (found.performanceIssues ?? []).map(mapIssue),
        }),
        (error: unknown) => ({
          availability: unavailable(`Issue identification failed: ${reasonOf(error)}`),
          contradictions: [],
          inefficiencies: [],
          resourceIssues: [],
          performanceIssues: [],
        })
      )
    : {
        availability: unavailable('Issue identification is not exposed by this runtime.'),
        contradictions: [],
        inefficiencies: [],
        resourceIssues: [],
        performanceIssues: [],
      };

  const patterns = systemAnalysis?.patterns;
  const resource = systemAnalysis?.resourceUsage;
  const performance = systemAnalysis?.performance;
  const memory = resource?.memoryUsage;
  const memoryUsage = {
    ...(typeof memory?.heapUsed === 'number' ? { heapUsed: memory.heapUsed } : {}),
    ...(typeof memory?.heapTotal === 'number' ? { heapTotal: memory.heapTotal } : {}),
    ...(typeof memory?.rss === 'number' ? { rss: memory.rss } : {}),
  };
  const analysisReason = systemAnalysisReason ?? 'System analysis unavailable.';

  return {
    availability: systemAnalysis ? { available: true } : unavailable(analysisReason),
    capabilities,
    quality,
    performance: systemAnalysis
      ? {
          availability: { available: true },
          ruleExecution: performance?.ruleExecution ?? 0,
          memoryUsage: performance?.memoryUsage ?? 0,
          throughput: performance?.throughput ?? 'unknown',
          successfulStrategies: [...(patterns?.successfulStrategies ?? [])],
          taskProcessing: {
            avgProcessingTime: patterns?.taskProcessingPatterns?.avgProcessingTime ?? 0,
            queueDepth: patterns?.taskProcessingPatterns?.queueDepth ?? 0,
            dropRate: patterns?.taskProcessingPatterns?.dropRate ?? 0,
          },
        }
      : {
          availability: unavailable(analysisReason),
          ruleExecution: 0,
          memoryUsage: 0,
          throughput: 'unknown',
          successfulStrategies: [],
          taskProcessing: { avgProcessingTime: 0, queueDepth: 0, dropRate: 0 },
        },
    patterns: systemAnalysis
      ? {
          availability: { available: true },
          frequentPatterns: (patterns?.frequentPatterns ?? []).map((item) => ({
            term: item.term,
            frequency: item.frequency,
            avgPriority: item.avgPriority,
            lastSeen: item.lastSeen,
          })),
          inefficientChains: (patterns?.inefficientChains ?? []).map((item) => ({
            startTerm: item.startTerm,
            endTerm: item.endTerm,
            length: item.length,
            success: item.success,
            duration: item.duration,
          })),
        }
      : { availability: unavailable(analysisReason), frequentPatterns: [], inefficientChains: [] },
    resources: systemAnalysis
      ? {
          availability: { available: true },
          conceptCount: resource?.conceptCount ?? 0,
          avgConceptPriority: resource?.avgConceptPriority ?? 0,
          highPriorityConcepts: patterns?.resourceUsage?.highPriorityConcepts ?? 0,
          lowPriorityConcepts: patterns?.resourceUsage?.lowPriorityConcepts ?? 0,
          memoryUsage,
        }
      : {
          availability: unavailable(analysisReason),
          conceptCount: 0,
          avgConceptPriority: 0,
          highPriorityConcepts: 0,
          lowPriorityConcepts: 0,
          memoryUsage: {},
        },
    issues,
  };
}

