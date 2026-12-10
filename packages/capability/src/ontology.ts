/**
 * CapabilityOntology — declarative inventory of capabilities (tools, rules, metta, skills)
 * Registers into CapabilitySpace for sandboxed execution.
 * Consumers: delegation, curriculum probes (.probes), self-report.
 */

import type { ToolSpec } from '@senars/motor';
import type { CapabilityRisk } from '@senars/util/capability-risk';
import { addToSet, mapValues } from '@senars/util/collections';
import { shortSha256Hex } from '@senars/util/hash';
import { SenarsError } from '@senars/errors/senars-error';
import { type CapabilityDef, CapabilitySpace } from './space';

export type CapabilityType = 'tool' | 'rule' | 'metta' | 'skill';

/**
 * Everything about registering a builtin capability that is not the caller's
 * business: the id prefix, the label its description is built from, the risk a
 * builtin of that kind carries, and its default cost.
 *
 * A MeTTa skill, a reasoning rule and a cognitive skill were three methods of
 * nineteen near-identical lines each — the same entry, the same provenance
 * record, the same digest domain, differing only in these four values. The four
 * values are what a kind *is*, so they are stated once and registration reads
 * them; adding a kind is one row. `tool` has no row because a tool arrives with
 * its own schema and is registered by {@link CapabilityOntology.registerTool}.
 */
const BUILTIN_KINDS = {
  metta: { label: 'MeTTa skill', risk: 'medium', cost: 500 },
  rule: { label: 'Reasoning rule', risk: 'low', cost: 50 },
  skill: { label: 'Cognitive skill', risk: 'medium', cost: 200 },
} as const satisfies Record<
  BuiltinCapabilityKind,
  { label: string; risk: CapabilityRisk; cost: number }
>;

export type BuiltinCapabilityKind = 'metta' | 'rule' | 'skill';

export interface CapabilitySchema {
  readonly input: Record<string, { type: string; required?: boolean; description?: string }>;
  readonly output: { type: string; description?: string };
}

export interface Provenance {
  readonly source: 'builtin' | 'learned' | 'delegated' | 'scaffolded';
  readonly digest: string; // SHA256 of capability definition
  readonly proofRef?: string; // reference to derivation/adaptation record
  /** NEW: chain of adaptations that produced this capability */
  readonly derivationChain?: readonly string[]; // adaptationIds from GovernanceResolver
  /** NEW: parent capability from which this was derived */
  readonly parentId?: string;
}

export interface CapabilityOntologyEntry {
  readonly id: string;
  readonly type: CapabilityType;
  readonly name: string;
  readonly description?: string;
  readonly schema: CapabilitySchema;
  readonly costEstimate: number; // estimated CPU cycles / ms
  readonly prerequisites: readonly string[]; // other capability IDs that must be available
  readonly risk: CapabilityRisk;
  readonly version: string;
  readonly provenance: Provenance;
  readonly execute: (args: Record<string, unknown>) => unknown | Promise<unknown>;
}

/**
 * Ledger probe for derivationChain adaptation ids (TODO16 A7): injected
 * by composition roots from the governance ledger
 * (`GovernanceResolver.hasAdaptation`). Capability never imports
 * governance; it only asks "is this adaptation real?".
 */
export type AdaptationIdResolver = (adaptationId: string) => boolean;

export interface CapabilityOntologyOptions {
  allowedMutations?: string[];
  sandbox?: <T>(fn: () => Promise<T>) => Promise<T>;
  /**
   * Seeded from the governance adaptation ledger. Fail-closed: with no
   * resolver, any non-empty derivationChain is refused — ids are never
   * admitted on free-form say-so.
   */
  adaptationResolver?: AdaptationIdResolver;
}

export class CapabilityOntology {
  private readonly space: CapabilitySpace;
  private readonly entries = new Map<string, CapabilityOntologyEntry>();
  private readonly typeIndex = new Map<CapabilityType, Set<string>>();
  private readonly adaptationResolver?: AdaptationIdResolver;

  constructor(options: CapabilityOntologyOptions = {}) {
    this.space = new CapabilitySpace({
      allowedMutations: options.allowedMutations,
      sandbox: options.sandbox,
    });
    this.adaptationResolver = options.adaptationResolver;
  }

  /** Register a capability in the ontology. */
  register(entry: CapabilityOntologyEntry): void {
    if (this.entries.has(entry.id)) {
      throw new SenarsError(`Capability '${entry.id}' already registered`, 'VALIDATION_ERROR');
    }

    // Check prerequisites exist
    for (const prereq of entry.prerequisites) {
      if (!this.entries.has(prereq)) {
        throw new SenarsError(
          `Prerequisite '${prereq}' not found for capability '${entry.id}'`,
          'VALIDATION_ERROR'
        );
      }
    }

    // Validate provenance chain integrity (no orphan adaptations): every
    // id must resolve is against the governance ledger via the injected
    // resolver — fail-closed when none is configured (TODO16 A7).
    if (entry.provenance.derivationChain) {
      for (const adaptationId of entry.provenance.derivationChain) {
        if (!adaptationId || typeof adaptationId !== 'string') {
          throw new SenarsError(
            `Invalid adaptationId in derivationChain for capability '${entry.id}'`,
            'VALIDATION_ERROR'
          );
        }
        if (!this.adaptationResolver) {
          throw new SenarsError(
            `derivationChain for capability '${entry.id}' cannot be validated: no adaptation resolver configured (seed one from the governance ledger)`,
            'VALIDATION_ERROR'
          );
        }
        if (!this.adaptationResolver(adaptationId)) {
          throw new SenarsError(
            `Unknown adaptationId '${adaptationId}' in derivationChain for capability '${entry.id}'`,
            'VALIDATION_ERROR'
          );
        }
      }
    }

    // Validate parentId if present
    if (entry.provenance.parentId) {
      if (!this.entries.has(entry.provenance.parentId)) {
        throw new SenarsError(
          `Parent capability '${entry.provenance.parentId}' not found for capability '${entry.id}'`,
          'VALIDATION_ERROR'
        );
      }
    }

    this.entries.set(entry.id, entry);
    addToSet(this.typeIndex, entry.type, entry.id);

    // Register with CapabilitySpace for execution
    const capabilityDef: CapabilityDef = {
      name: entry.id,
      description: entry.description,
      risk: entry.risk,
      execute: entry.execute,
    };
    this.space.register(capabilityDef);
  }

  /** Register a tool as a capability (accepts NAR's Tool with Schema). */
  registerTool(
    tool: ToolSpec,
    costEstimate = 100,
    prerequisites: string[] = [],
    provenanceOverrides?: Partial<Provenance>
  ): void {
    // Convert NAR's Schema to the flat format expected by CapabilitySchema.input
    const required = new Set(tool.parameters?.required ?? []);
    const inputSchema = tool.parameters
      ? mapValues(
          tool.parameters.properties,
          (v: { type?: string; description?: string }, k: string) => ({
            type: v.type ?? 'string',
            required: required.has(k),
            description: v.description,
          })
        )
      : {};
    this.register({
      id: `tool:${tool.name}`,
      type: 'tool',
      name: tool.name,
      description: tool.description,
      schema: {
        input: inputSchema,
        output: { type: 'any', description: 'Tool execution result' },
      },
      costEstimate,
      prerequisites,
      risk: 'low',
      version: '1.0.0',
      provenance: {
        source: 'builtin',
        digest: this.computeDigest(tool.name, 'tool'),
        proofRef: undefined,
        derivationChain: provenanceOverrides?.derivationChain,
        parentId: provenanceOverrides?.parentId,
      },
      execute: tool.execute as (args: Record<string, unknown>) => unknown | Promise<unknown>,
    });
  }

  /** Register a builtin of `kind`, prefixed and digested by the kind's own domain. */
  registerBuiltin(
    kind: BuiltinCapabilityKind,
    id: string,
    name: string,
    schema: CapabilitySchema,
    execute: (args: Record<string, unknown>) => unknown | Promise<unknown>,
    costEstimate?: number,
    prerequisites: string[] = [],
    provenanceOverrides?: Partial<Provenance>
  ): void {
    const { label, risk, cost } = BUILTIN_KINDS[kind];
    this.register({
      id: `${kind}:${id}`,
      type: kind,
      name,
      description: `${label}: ${name}`,
      schema,
      costEstimate: costEstimate ?? cost,
      prerequisites,
      risk,
      version: '1.0.0',
      provenance: {
        source: 'builtin',
        digest: this.computeDigest(id, kind),
        proofRef: undefined,
        derivationChain: provenanceOverrides?.derivationChain,
        parentId: provenanceOverrides?.parentId,
      },
      execute,
    });
  }

  /** Register a learned capability with full provenance chain. */
  registerLearned(
    id: string,
    type: CapabilityType,
    name: string,
    schema: CapabilitySchema,
    execute: (args: Record<string, unknown>) => unknown | Promise<unknown>,
    costEstimate: number,
    prerequisites: string[],
    risk: CapabilityRisk,
    derivationChain: readonly string[],
    parentId: string | undefined,
    proofRef: string | undefined
  ): void {
    this.register({
      id,
      type,
      name,
      schema,
      costEstimate,
      prerequisites,
      risk,
      version: '1.0.0',
      provenance: {
        source: 'learned',
        digest: this.computeDigest(id, type),
        proofRef,
        derivationChain,
        parentId,
      },
      execute,
    });
  }

  /** Get a capability by ID. */
  get(id: string): CapabilityOntologyEntry | undefined {
    return this.entries.get(id);
  }

  /** Get all capabilities of a specific type. */
  getByType(type: CapabilityType): CapabilityOntologyEntry[] {
    const ids = this.typeIndex.get(type);
    if (!ids) return [];
    return [...ids].map((id) => this.entries.get(id)!).filter(Boolean);
  }

  /** Get all registered capabilities. */
  getAll(): CapabilityOntologyEntry[] {
    return [...this.entries.values()];
  }

  /** Check if a capability is registered. */
  has(id: string): boolean {
    return this.entries.has(id);
  }

  /** Execute a capability by ID. */
  async execute(
    id: string,
    args: Record<string, unknown> = {}
  ): Promise<{ success: boolean; result?: unknown; error?: string }> {
    const entry = this.entries.get(id);
    if (!entry) {
      return { success: false, error: `Capability '${id}' not found` };
    }
    return this.space.execute(id, args);
  }

  /** Get capability names for listing. */
  names(): string[] {
    return [...this.entries.keys()];
  }

  /** Get execution history. */
  history() {
    return this.space.records();
  }

  /** Get the underlying CapabilitySpace for advanced operations. */
  getSpace(): CapabilitySpace {
    return this.space;
  }

  /** Get capabilities suitable for delegation (low risk, no unmet prerequisites). */
  getDelegatable(): CapabilityOntologyEntry[] {
    return this.getAll().filter(
      (c) => c.risk === 'low' && c.prerequisites.every((p) => this.entries.has(p))
    );
  }

  /** Get curriculum probes — capabilities with corrections/low grades. */
  getProbes(): CapabilityOntologyEntry[] {
    // In practice, this would filter by retrospective grades
    return this.getAll().filter((c) => c.type === 'skill' || c.type === 'rule');
  }

  /** Compute a SHA256 digest for provenance. */
  private computeDigest(name: string, type: string): string {
    return shortSha256Hex(`${type}:${name}:${Date.now()}`);
  }
}

export function createCapabilityOntology(options?: CapabilityOntologyOptions): CapabilityOntology {
  return new CapabilityOntology(options);
}
