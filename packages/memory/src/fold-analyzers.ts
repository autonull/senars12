/** Analyzer fold views — log-derived metrics with isolated per-view state. */

import type { Episode } from '@senars/types/episodic-memory';
import type { FoldView } from './fold-view-base';

/** Analyzer fold view for data-driven registration. */
export interface AnalyzerFoldView<T> extends FoldView<T> {
  analyzeEpisode(): T;
  getAggregated(): T;
}

/** Analyzer definition for data-driven registration. */
interface AnalyzerDef<T> {
  name: string;
  initialData: T;
  emptyData: T;
  rebuild: (data: T, log: Episode[]) => void;
}

export interface CapabilitiesAnalyzerData {
  capabilityUsage: Map<string, number>;
  coverage: number;
}

export interface ConstantsAnalyzerData {
  constantValues: Map<string, { value: unknown; count: number }>;
}

export interface CorrectionsAnalyzerData {
  corrections: Array<{ from: string; to: string; confidence: number }>;
}

export interface PerformanceAnalyzerData {
  metrics: Map<string, { mean: number; count: number }>;
}

export interface QualityAnalyzerData {
  qualityScores: number[];
  meanQuality: number;
}

export interface ReasoningPatternsAnalyzerData {
  patterns: Map<string, number>;
}

export interface ResourcesAnalyzerData {
  resourceUsage: Map<string, { mean: number; peak: number; count: number }>;
}

export interface TermPatternsAnalyzerData {
  termFrequency: Map<string, number>;
  coOccurrence: Map<string, Map<string, number>>;
}

/** Deep-clone analyzer data shapes so shared definitions never share mutable state. */
function cloneAnalyzerData<T>(value: T): T {
  if (value instanceof Map) {
    return new Map(
      [...value.entries()].map(([key, entry]) => [key, cloneAnalyzerData(entry)])
    ) as T;
  }
  if (Array.isArray(value)) return value.map((entry) => cloneAnalyzerData(entry)) as T;
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, cloneAnalyzerData(entry)])
    ) as T;
  }
  return value;
}

/** Factory for creating analyzer fold views with shared boilerplate. */
function createAnalyzer<T>(def: AnalyzerDef<T>, getLog: () => Episode[]): AnalyzerFoldView<T> {
  let data = cloneAnalyzerData(def.initialData);
  let version = 0;
  let lastUpdated = 0;
  let stale = true;

  return {
    name: def.name,
    get version() {
      return version;
    },
    get lastUpdated() {
      return lastUpdated;
    },
    get stale() {
      return stale;
    },
    async refresh() {
      def.rebuild(data, getLog());
      version++;
      lastUpdated = Date.now();
      stale = false;
    },
    evict() {
      data = cloneAnalyzerData(def.initialData);
      stale = true;
    },
    getData() {
      return data;
    },
    analyzeEpisode() {
      return cloneAnalyzerData(def.emptyData);
    },
    getAggregated() {
      return data;
    },
  };
}

const capabilitiesDef: AnalyzerDef<CapabilitiesAnalyzerData> = {
  name: 'CapabilitiesAnalyzer',
  initialData: { capabilityUsage: new Map(), coverage: 0 },
  emptyData: { capabilityUsage: new Map(), coverage: 0 },
  rebuild: (data, log) => {
    data.capabilityUsage.clear();
    let totalCapabilities = 0;
    for (const episode of log) {
      const caps = (episode.metadata?.capabilities as string[]) ?? [];
      for (const cap of caps) {
        data.capabilityUsage.set(cap, (data.capabilityUsage.get(cap) ?? 0) + 1);
      }
      totalCapabilities += caps.length;
    }
    data.coverage = totalCapabilities > 0 ? totalCapabilities / log.length : 0;
  },
};

const constantsDef: AnalyzerDef<ConstantsAnalyzerData> = {
  name: 'ConstantsAnalyzer',
  initialData: { constantValues: new Map() },
  emptyData: { constantValues: new Map() },
  rebuild: (data, log) => {
    data.constantValues.clear();
    for (const episode of log) {
      const constants = (episode.metadata?.constants as Record<string, unknown>) ?? {};
      for (const [key, value] of Object.entries(constants)) {
        const entry = data.constantValues.get(key) ?? { value, count: 0 };
        entry.count++;
        data.constantValues.set(key, entry);
      }
    }
  },
};

const correctionsDef: AnalyzerDef<CorrectionsAnalyzerData> = {
  name: 'CorrectionsAnalyzer',
  initialData: { corrections: [] },
  emptyData: { corrections: [] },
  rebuild: (data, log) => {
    data.corrections = [];
    for (const episode of log) {
      const correction = episode.metadata?.correction as
        | { from: string; to: string; confidence: number }
        | undefined;
      if (correction) data.corrections.push(correction);
    }
  },
};

const performanceDef: AnalyzerDef<PerformanceAnalyzerData> = {
  name: 'PerformanceAnalyzer',
  initialData: { metrics: new Map() },
  emptyData: { metrics: new Map() },
  rebuild: (data, log) => {
    data.metrics.clear();
    for (const episode of log) {
      const metrics = (episode.metadata as Record<string, number>) ?? {};
      for (const [key, value] of Object.entries(metrics)) {
        const entry = data.metrics.get(key) ?? { mean: 0, count: 0 };
        entry.mean = (entry.mean * entry.count + value) / (entry.count + 1);
        entry.count++;
        data.metrics.set(key, entry);
      }
    }
  },
};

const qualityDef: AnalyzerDef<QualityAnalyzerData> = {
  name: 'QualityAnalyzer',
  initialData: { qualityScores: [], meanQuality: 0 },
  emptyData: { qualityScores: [], meanQuality: 0 },
  rebuild: (data, log) => {
    data.qualityScores = log
      .map((e) => (e.metadata?.quality as number) ?? 0)
      .filter((q) => q > 0);
    data.meanQuality =
      data.qualityScores.length > 0
        ? data.qualityScores.reduce((a, b) => a + b, 0) / data.qualityScores.length
        : 0;
  },
};

const reasoningPatternsDef: AnalyzerDef<ReasoningPatternsAnalyzerData> = {
  name: 'ReasoningPatternsAnalyzer',
  initialData: { patterns: new Map() },
  emptyData: { patterns: new Map() },
  rebuild: (data, log) => {
    data.patterns.clear();
    for (const episode of log) {
      const pattern = episode.metadata?.reasoningPattern as string | undefined;
      if (pattern) data.patterns.set(pattern, (data.patterns.get(pattern) ?? 0) + 1);
    }
  },
};

const resourcesDef: AnalyzerDef<ResourcesAnalyzerData> = {
  name: 'ResourcesAnalyzer',
  initialData: { resourceUsage: new Map() },
  emptyData: { resourceUsage: new Map() },
  rebuild: (data, log) => {
    data.resourceUsage.clear();
    for (const episode of log) {
      const resources = (episode.metadata?.resources as Record<string, number>) ?? {};
      for (const [key, value] of Object.entries(resources)) {
        const entry = data.resourceUsage.get(key) ?? { mean: 0, peak: 0, count: 0 };
        entry.mean = (entry.mean * entry.count + value) / (entry.count + 1);
        entry.peak = Math.max(entry.peak, value);
        entry.count++;
        data.resourceUsage.set(key, entry);
      }
    }
  },
};

const termPatternsDef: AnalyzerDef<TermPatternsAnalyzerData> = {
  name: 'TermPatternsAnalyzer',
  initialData: { termFrequency: new Map(), coOccurrence: new Map() },
  emptyData: { termFrequency: new Map(), coOccurrence: new Map() },
  rebuild: (data, log) => {
    data.termFrequency.clear();
    data.coOccurrence.clear();
    for (const episode of log) {
      const terms = episode.context?.map((t) => t.toString()) ?? [];
      for (const term of terms) {
        data.termFrequency.set(term, (data.termFrequency.get(term) ?? 0) + 1);
      }
      for (let i = 0; i < terms.length - 1; i++) {
        const co = data.coOccurrence.get(terms[i]!) ?? new Map();
        co.set(terms[i + 1]!, (co.get(terms[i + 1]!) ?? 0) + 1);
        data.coOccurrence.set(terms[i]!, co);
      }
    }
  },
};


export function createCapabilitiesAnalyzerView(
  getLog: () => Episode[]
): AnalyzerFoldView<CapabilitiesAnalyzerData> {
  return createAnalyzer(capabilitiesDef, getLog);
}

export function createConstantsAnalyzerView(
  getLog: () => Episode[]
): AnalyzerFoldView<ConstantsAnalyzerData> {
  return createAnalyzer(constantsDef, getLog);
}

export function createCorrectionsAnalyzerView(
  getLog: () => Episode[]
): AnalyzerFoldView<CorrectionsAnalyzerData> {
  return createAnalyzer(correctionsDef, getLog);
}

export function createPerformanceAnalyzerView(
  getLog: () => Episode[]
): AnalyzerFoldView<PerformanceAnalyzerData> {
  return createAnalyzer(performanceDef, getLog);
}

export function createQualityAnalyzerView(
  getLog: () => Episode[]
): AnalyzerFoldView<QualityAnalyzerData> {
  return createAnalyzer(qualityDef, getLog);
}

export function createReasoningPatternsAnalyzerView(
  getLog: () => Episode[]
): AnalyzerFoldView<ReasoningPatternsAnalyzerData> {
  return createAnalyzer(reasoningPatternsDef, getLog);
}

export function createResourcesAnalyzerView(
  getLog: () => Episode[]
): AnalyzerFoldView<ResourcesAnalyzerData> {
  return createAnalyzer(resourcesDef, getLog);
}

export function createTermPatternsAnalyzerView(
  getLog: () => Episode[]
): AnalyzerFoldView<TermPatternsAnalyzerData> {
  return createAnalyzer(termPatternsDef, getLog);
}

const ANALYZER_CREATORS = [
  createCapabilitiesAnalyzerView,
  createConstantsAnalyzerView,
  createCorrectionsAnalyzerView,
  createPerformanceAnalyzerView,
  createQualityAnalyzerView,
  createReasoningPatternsAnalyzerView,
  createResourcesAnalyzerView,
  createTermPatternsAnalyzerView,
] as const;

/** Build one fresh analyzer view per registered definition. */
export const createAnalyzerViews = (getLog: () => Episode[]): AnalyzerFoldView<unknown>[] =>
  ANALYZER_CREATORS.map((create) => create(getLog) as AnalyzerFoldView<unknown>);
