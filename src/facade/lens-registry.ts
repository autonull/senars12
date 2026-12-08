/**
 * LensRegistry — per-instance named log filters (TODO15 §1.8/S3.2, C48).
 *
 * A lens is a named view over the event log: an optional type allowlist plus
 * a predicate, applied by live-tail subscriptions (`Agent.subscribeLog`,
 * `EventLog.subscribe`). The dead Deck view catalogs (string renderers with
 * zero consumers) were deleted in this consolidation; lenses are the surviving
 * named-filter vocabulary, registered per instance by composition roots and
 * named by profile artifacts (`lenses[]`).
 */
import { SenarsError } from '@senars/errors/senars-error';
import type { CognitiveEvent } from '@senars/schemas/cognitive-events';

/** A named log filter. */
export interface Lens {
  readonly id: string;
  readonly description?: string;
  /** Event-type allowlist (absent = every type). */
  readonly types?: readonly string[];
  /** Additional predicate over events. */
  readonly filter?: (event: CognitiveEvent) => boolean;
}

/** Per-instance lens registry (no module-scope state). */
export class LensRegistry {
  private readonly lenses = new Map<string, Lens>();

  /** Register a lens (re-registration overwrites, deterministically). */
  register(lens: Lens): void {
    this.lenses.set(lens.id, lens);
  }

  /** Look up a lens by id. */
  get(id: string): Lens | undefined {
    return this.lenses.get(id);
  }

  /** Require a lens by id (typed refusal when absent). */
  require(id: string): Lens {
    const lens = this.lenses.get(id);
    if (!lens) {
      throw new SenarsError(`Unknown lens '${id}'`, 'OPERATION_ERROR', { lens: id });
    }
    return lens;
  }

  has(id: string): boolean {
    return this.lenses.has(id);
  }

  /** All registered lenses, id-sorted. */
  list(): readonly Lens[] {
    return [...this.lenses.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }

  /** Does the lens admit this event? (type allowlist ∧ predicate) */
  admits(lens: Lens, event: CognitiveEvent): boolean {
    if (lens.types && lens.types.length > 0 && !lens.types.includes(event.type)) return false;
    return lens.filter ? lens.filter(event) : true;
  }
}

/** Builtin lenses every fresh instance starts with. */
export const BUILTIN_LENSES: readonly Lens[] = [
  { id: 'all', description: 'Every durable log event' },
  {
    id: 'proposals',
    description: 'Proposal lifecycle events',
    types: ['proposal.admitted', 'proposal.rejected', 'proposal.cosign-requested'],
  },
  {
    id: 'derivations',
    description: 'Derivation records',
    types: ['derivation.record', 'derivation.accepted'],
  },
];

/** A registry pre-loaded with the builtin lenses. */
export function createLensRegistry(): LensRegistry {
  const registry = new LensRegistry();
  for (const lens of BUILTIN_LENSES) registry.register(lens);
  return registry;
}
