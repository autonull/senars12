import type { Term } from '@senars/terms/kernel-terms';
import type { Truth } from '@senars/kernel/truth';
import type { Concept } from '@senars/memory/concept';
import type { LogEntry, FoldQueryContext, AnalyzerResult } from './types';

// ============================================================================
// Capability Analyzer
// ============================================================================

export interface CapabilitySnapshot {
  timestamp: number;
  activeRules: string[];
  activeTools: string[];
  lmProviders: string[];
  pipelineStages: string[];
  memoryState: { concepts: number; beliefs: number; episodes: number };
}

export interface CapabilityDiff {
  added: string[];
  removed: string[];
  changed: Array<{ name: string; before: string; after: string }>;
}

/** Fold query: get capability snapshot from log. */
export async function getCapabilitySnapshotFold(
  context: FoldQueryContext
): Promise<AnalyzerResult<CapabilitySnapshot>> {
  const log = context.getLog();
  const concepts = context.getConcepts();
  const beliefs = context.getBeliefs();
  const episodes = context.getEpisodes();

  // Extract unique rules/tools from log
  const rulesSet = new Set<string>();
  const toolsSet = new Set<string>();
  const providersSet = new Set<string>();

  for (const entry of log) {
    if (entry.type === 'rule_applied') {
      rulesSet.add(entry.payload.rule as string);
    } else if (entry.type === 'tool_called') {
      toolsSet.add(entry.payload.tool as string);
    } else if (entry.type === 'lm_call') {
      providersSet.add(entry.payload.provider as string);
    }
  }

  const snapshot: CapabilitySnapshot = {
    timestamp: Date.now(),
    activeRules: [...rulesSet],
    activeTools: [...toolsSet],
    lmProviders: [...providersSet],
    pipelineStages: [
      'InputNormalizer',
      'AuthChecker',
      'SeNARSProcessor',
      'LMResponder',
      'ResponseComposer',
    ],
    memoryState: {
      concepts: concepts.length,
      beliefs: beliefs.length,
      episodes: episodes.length,
    },
  };

  return {
    data: snapshot,
    meta: {
      queryName: 'capabilitySnapshot',
      timestamp: Date.now(),
      logVersion: log.length,
      entriesScanned: log.length,
    },
  };
}

/** Fold query: diff capabilities between two log versions. */
export async function diffCapabilitiesFold(
  beforeLog: LogEntry[],
  afterLog: LogEntry[],
  beforeConcepts: Concept[],
  afterConcepts: Concept[],
  beforeBeliefs: Array<{ term: Term; truth: Truth }>,
  afterBeliefs: Array<{ term: Term; truth: Truth }>
): Promise<CapabilityDiff> {
  const beforeRules = new Set<string>();
  const afterRules = new Set<string>();

  for (const entry of beforeLog)
    if (entry.type === 'rule_applied') beforeRules.add(entry.payload.rule as string);
  for (const entry of afterLog)
    if (entry.type === 'rule_applied') afterRules.add(entry.payload.rule as string);

  const added: string[] = [];
  const removed: string[] = [];

  for (const rule of afterRules) if (!beforeRules.has(rule)) added.push(rule);
  for (const rule of beforeRules) if (!afterRules.has(rule)) removed.push(rule);

  const changed: Array<{ name: string; before: string; after: string }> = [];

  if (afterConcepts.length !== beforeConcepts.length) {
    changed.push({
      name: 'concepts',
      before: String(beforeConcepts.length),
      after: String(afterConcepts.length),
    });
  }
  if (afterBeliefs.length !== beforeBeliefs.length) {
    changed.push({
      name: 'beliefs',
      before: String(beforeBeliefs.length),
      after: String(afterBeliefs.length),
    });
  }

  return { added, removed, changed };
}
