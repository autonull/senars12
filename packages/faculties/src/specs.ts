/**
 * Faculty Specifications — the 20 core faculty definitions.
 *
 * Each faculty is a named capability with a specific input/output contract.
 * Faculties are invoked through the oracle seam for deterministic replay.
 * Spec data is in ./data.ts to keep this file focused on types and logic.
 */

import type { Truth } from '@senars/kernel/truth';
import type { Term } from '@senars/terms/kernel-terms';
import type { Task } from '@senars/kernel/types';
import type { OracleOperation } from '@senars/oracles/oracle';
import { NameRegistry } from '@senars/util/registry';
import { CORE_FACULTIES } from './specs/data';

/** Faculty categories. */
export const FACULTY_CATEGORIES = [
  'perception',
  'reasoning',
  'memory',
  'action',
  'learning',
  'communication',
  'planning',
  'evaluation',
  'meta',
  'governance',
] as const;

export type FacultyCategory = (typeof FACULTY_CATEGORIES)[number];

/** The 20 core faculties (10 original + perceive.formalize + 9 LM roles). */
export const FACULTIES = [
  'grounding',
  'inference',
  'abduction',
  'induction',
  'analogy',
  'revision',
  'planning',
  'evaluation',
  'communication',
  'governance',
  'perceive.formalize',
  'propose.action',
  'propose.hypothesis',
  'propose.repair',
  'propose.plan',
  'propose.skill',
  'retrieve.rerank',
  'judge.rubric',
  'narrate.explain',
  'mirror.postmortem',
  'simulate.scenario',
] as const;

export type FacultyName = (typeof FACULTIES)[number];

/** Faculty input. */
export interface FacultyInput {
  /** The faculty being invoked. */
  faculty: FacultyName;
  /** Primary term/task. */
  primary: Term | Task;
  /** Secondary term/task (optional). */
  secondary?: Term | Task;
  /** Context for the faculty. */
  context?: FacultyContext;
  /** Budget for this invocation. */
  budget?: number;
  /** Priority. */
  priority?: number;
}

/** Faculty context. */
export interface FacultyContext {
  /** Current truth value. */
  truth?: Truth;
  /** Confidence threshold. */
  confidenceThreshold?: number;
  /** Maximum results. */
  maxResults?: number;
  /** Whether to use fallback. */
  useFallback?: boolean;
  /** Additional metadata. */
  metadata?: Record<string, unknown>;
  /** Mode for perceive.formalize faculty. */
  mode?: 'nl-to-formal' | 'formal-to-nl';
}

/** Faculty output. */
export interface FacultyOutput<T = unknown> {
  /** The faculty that produced this output. */
  faculty: FacultyName;
  /** The result value. */
  result: T;
  /** Confidence in the result. */
  confidence: number;
  /** Evidence supporting the result. */
  evidence?: FacultyEvidence[];
  /** Fallback used (if any). */
  fallbackUsed?: boolean;
  /** Duration in ms. */
  durationMs: number;
  /** Oracle call metadata. */
  oracleMeta?: FacultyOracleMeta;
}

/** Faculty evidence. */
export interface FacultyEvidence {
  /** Source of evidence. */
  source: 'oracle' | 'memory' | 'rule' | 'observation' | 'axiom' | 'fallback';
  /** Description. */
  description: string;
  /** Strength of evidence. */
  strength: number;
  /** Oracle call ID if from oracle. */
  oracleCallId?: string;
}

/** Faculty oracle metadata. */
export interface FacultyOracleMeta {
  /** Oracle operation used. */
  operation: OracleOperation;
  /** Oracle call ID. */
  callId: string;
  /** Oracle provider. */
  provider: string;
  /** Whether result was pinned. */
  pinned: boolean;
  /** Duration in milliseconds. */
  durationMs: number;
  /** Binding manifest that produced this invocation (S3.1 fold decision). */
  manifestId?: string;
  /** Set when the fallback came from a degrade hop past the chosen manifest. */
  degradedFrom?: string;
  /** Oracle-as-effect descriptor for this invocation (C26 op table). */
  effect?: { kind: string; evidenceKind: string; egress: string; budgetDims: readonly string[] };
}

/** Faculty specification. */
export interface FacultySpec {
  /** Faculty name. */
  name: FacultyName;
  /** Human-readable description. */
  description: string;
  /** Category. */
  category: FacultyCategory;
  /** Input schema (Zod schema or JSON schema). */
  inputSchema: unknown;
  /** Output schema (Zod schema or JSON schema). */
  outputSchema: unknown;
  /** Oracle operation this faculty uses. */
  oracleOperation: OracleOperation;
  /** Pure-NAL symbolic fallback. */
  fallback: FacultyFallback;
  /** Whether this faculty is enabled. */
  enabled: boolean;
  /** Priority for selection. */
  priority: number;
  /** Budget cost. */
  budgetCost: number;
  /** Maximum concurrent invocations. */
  maxConcurrency: number;
  /** Timeout in ms. */
  timeoutMs: number;
  /** Retry configuration. */
  retry?: { attempts: number; backoffMs: number };
}

/** Faculty fallback function type. */
export type FacultyFallback = (input: FacultyInput) => Promise<FacultyOutput | null>;

/** Faculty registry. */
export class FacultyRegistry extends NameRegistry<FacultySpec> {
  private fallbacks = new Map<FacultyName, FacultyFallback>();

  constructor() {
    super({ unique: true, duplicateError: (name) => `Faculty ${name} already registered` });
  }

  /** Register a faculty specification. */
  override register(spec: FacultySpec): void {
    super.register(spec);
    if (spec.fallback) {
      this.fallbacks.set(spec.name, spec.fallback);
    }
  }

  /** Get faculties by category. */
  getByCategory(category: FacultyCategory): FacultySpec[] {
    return this.getAll().filter((s) => s.category === category);
  }

  /** Get enabled faculties. */
  getEnabled(): FacultySpec[] {
    return this.getAll().filter((s) => s.enabled);
  }

  /** Get fallback for a faculty. */
  getFallback(name: FacultyName): FacultyFallback | undefined {
    return this.fallbacks.get(name);
  }
}

/** Create an isolated faculty registry. */
export function createFacultyRegistry(): FacultyRegistry {
  const registry = new FacultyRegistry();
  for (const spec of CORE_FACULTIES) {
    registry.register(spec);
  }
  return registry;
}

/** The core faculty specifications, in registration order. */
export { CORE_FACULTIES } from './specs/data';
