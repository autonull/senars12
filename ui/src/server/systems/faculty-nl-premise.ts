import { CORE_FACULTIES } from '@senars/faculties';
import type { FacultyStatus, NlStatus, PremiseStatus, SystemsAvailability } from '@senars/protocol/index';
import { PREMISE_FILTER_NAMES, PREMISE_SCORER_NAMES, PREMISE_SOURCE_NAMES } from '@senars/strategies/premise/config';
import { PREMISE_PRIMITIVES } from '@senars/strategies/premise/selection-strategies';
import type { SystemsRuntime } from './types';
import { reasonOf, unavailable } from './helpers';

export function facultyStatus(runtime?: SystemsRuntime): FacultyStatus {
  const engine = runtime?.getFacultyEngine?.();
  return {
    availability: { available: true },
    engine: engine
      ? { available: true }
      : unavailable('No live FacultyEngine is attached to this runtime; the catalog is read-only.'),
    items: CORE_FACULTIES.map((spec) => ({
      name: spec.name,
      description: spec.description,
      category: spec.category,
      oracleOperation: spec.oracleOperation,
      hasFallback: typeof spec.fallback === 'function',
      enabled: spec.enabled,
      priority: spec.priority,
      budgetCost: spec.budgetCost,
      maxConcurrency: spec.maxConcurrency,
      timeoutMs: spec.timeoutMs,
      ...(spec.retry ? { retry: { ...spec.retry } } : {}),
    })),
  };
}

const NL_COMPONENTS = [
  { id: 'nl.classifier', name: 'Input classifier', description: 'Classifies input into Narsese, question, goal or chat.' },
  { id: 'nl.firewall', name: 'Symbolic firewall', description: 'Guards formalization output against unsafe or malformed terms.' },
  { id: 'nl.formalizer', name: 'Formalizer', description: 'Converts natural language into Narsese interpretations.' },
  { id: 'nl.understanding', name: 'NL understanding', description: 'Detects ambiguity, coreference and task batches.' },
  { id: 'nl.cache', name: 'Translation cache', description: 'Caches natural-language translation results.' },
  { id: 'nl.clarification', name: 'Clarification', description: 'Generates clarification requests for ambiguous input.' },
  { id: 'nl.context-assembler', name: 'Context assembler', description: 'Assembles belief/goal context for NL generation.' },
  { id: 'nl.explanation', name: 'Explanation generator', description: 'Renders derivations and conflicts as natural language.' },
  { id: 'nl.generation', name: 'NL generation', description: 'Generates natural-language answers from structured results.' },
  { id: 'nl.narsese-intent', name: 'Narsese intent dispatch', description: 'Routes Narsese-flavored slash intents to reasoning actions.' },
] as const;

export function nlStatus(runtime?: SystemsRuntime): NlStatus {
  const library: SystemsAvailability = {
    available: true,
    reason: 'Library module; no live state attached.',
  };
  let formalizer: NlStatus['formalizer'] = {
    availability: unavailable('No NAR runtime is active.'),
    kind: null,
    lmAvailable: false,
  };
  if (runtime) {
    try {
      const instance = runtime.getFormalizer?.();
      if (instance) {
        const lm = runtime.getLMClient?.();
        formalizer = {
          availability: { available: true },
          kind: instance.constructor?.name || null,
          lmAvailable: Boolean(lm?.available),
        };
      } else {
        formalizer = {
          availability: unavailable('No formalizer is attached to this runtime.'),
          kind: null,
          lmAvailable: false,
        };
      }
    } catch (error) {
      formalizer = {
        availability: unavailable(`Formalizer inspection failed: ${reasonOf(error)}`),
        kind: null,
        lmAvailable: false,
      };
    }
  }
  return {
    availability: { available: true },
    formalizer,
    components: NL_COMPONENTS.map((component) => ({
      ...component,
      availability: component.id === 'nl.formalizer' ? formalizer.availability : library,
    })),
  };
}

export function premiseStatus(): PremiseStatus {
  const library = (reason: string): SystemsAvailability => ({ available: true, reason });
  return {
    availability: { available: true },
    primitives: Object.entries(PREMISE_PRIMITIVES).map(([name, spec]) => {
      const filters = 'filters' in spec && spec.filters ? spec.filters : [];
      return {
        name,
        description: spec.description,
        sampleSize: spec.sampleSize,
        limit: spec.limit,
        filters: filters.map((filter) =>
          typeof filter === 'string' ? filter : { highConfidence: filter.highConfidence }
        ),
      };
    }),
    sources: [...PREMISE_SOURCE_NAMES],
    scorers: [...PREMISE_SCORER_NAMES],
    filters: [...PREMISE_FILTER_NAMES],
    termLink: library(
      'Library strategies (TermLinkStrategy/EmbeddingLinkStrategy); no live selection attached.'
    ),
    prologResolution: library(
      'Library strategy (PrologResolutionStrategy); no live selection attached.'
    ),
    selection: library(
      'Library strategies (createPremiseStrategy/CompositeStrategy); no live selection attached.'
    ),
  };
}

