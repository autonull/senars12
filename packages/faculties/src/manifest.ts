/**
 * Faculty manifests + binding fold (TODO15 §1.5/S3.1).
 *
 * A *capability* is a spec (`FacultySpec`, kept); a *faculty* is an admitted
 * manifest binding that capability to a provider with a cost model, trust
 * ceiling, egress set, and an optional `degradeTo` terminal. When ≥2
 * manifests provide a capability, binding resolution is a fold, not a lookup:
 * candidates score by (standing, trust ceiling, quoted cost) with a
 * deterministic id tie-break, and the decision is recorded so replay
 * reproduces the choice. Static single-manifest binding is the degenerate
 * case of the same fold. Unbound capability ⇒ typed refusal — silence is a bug.
 */
import { SenarsError } from '@senars/errors/senars-error';
import type { TruthValue } from '@senars/kernel/truth';
import type { FacultyName, FacultySpec } from './specs';

/** An admitted provider binding for one capability. */
export interface FacultyManifest {
  /** Manifest id (unique across the instance's manifests). */
  readonly id: string;
  /** Capability this manifest provides. */
  readonly provides: FacultyName;
  /** Quoted invocation cost (same units as `FacultySpec.budgetCost`). */
  readonly costModel: number;
  /** Trust ceiling 0..1 this provider's evidence may reach. */
  readonly trustCeiling: number;
  /** Manifest id to degrade to on failure (terminal when absent). */
  readonly degradeTo?: string;
  readonly isolation: 'in-process' | 'sandboxed';
  /** Oracle operations / egress ports this manifest may use. */
  readonly egress: readonly string[];
  /** Outcome-tracked standing (absent ⇒ 0 confidence, the conservative default). */
  readonly standing?: TruthValue;
}

/** One candidate's binding score, as recorded in the decision. */
export interface BindingScore {
  readonly manifestId: string;
  readonly standing: number;
  readonly trustCeiling: number;
  readonly cost: number;
}

/** The recorded binding decision for one invocation. */
export interface BindingDecision {
  readonly capability: FacultyName;
  readonly manifestId: string;
  /** All candidates with their scores, best first. */
  readonly scores: readonly BindingScore[];
  /** Set when this decision was reached via a degrade hop from another manifest. */
  readonly degradedFrom?: string;
}

const scoreOf = (manifest: FacultyManifest): BindingScore => ({
  manifestId: manifest.id,
  standing: manifest.standing?.c ?? 0,
  trustCeiling: manifest.trustCeiling,
  cost: manifest.costModel,
});

const compareScores = (a: BindingScore, b: BindingScore): number =>
  b.standing - a.standing ||
  b.trustCeiling - a.trustCeiling ||
  a.cost - b.cost ||
  (a.manifestId < b.manifestId ? -1 : a.manifestId > b.manifestId ? 1 : 0);

/**
 * Resolve the binding for a capability: score every providing manifest,
 * pick the best. Throws a typed refusal when nothing provides the capability.
 */
export function resolveBinding(
  capability: FacultyName,
  manifests: readonly FacultyManifest[]
): BindingDecision {
  const scores = manifests
    .filter((m) => m.provides === capability)
    .map(scoreOf)
    .sort(compareScores);
  const best = scores[0];
  if (!best) {
    throw new SenarsError(`No faculty manifest provides capability '${capability}'`, 'OPERATION_ERROR', {
      capability,
    });
  }
  return { capability, manifestId: best.manifestId, scores };
}

/**
 * The degrade chain starting at a decision: the chosen manifest, then each
 * `degradeTo` target in turn. Cycle-safe (a visited manifest ends the chain).
 */
export function degradeChain(
  decision: BindingDecision,
  manifests: readonly FacultyManifest[]
): FacultyManifest[] {
  const byId = new Map(manifests.map((m) => [m.id, m]));
  const chain: FacultyManifest[] = [];
  const seen = new Set<string>();
  let current = byId.get(decision.manifestId);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    chain.push(current);
    current = current.degradeTo ? byId.get(current.degradeTo) : undefined;
  }
  return chain;
}

/** One default manifest per spec (the degenerate single-binding case). */
export function defaultManifests(specs: readonly FacultySpec[]): FacultyManifest[] {
  return specs.map((spec) => ({
    id: `core:${spec.name}`,
    provides: spec.name,
    costModel: spec.budgetCost,
    trustCeiling: 1,
    isolation: 'in-process',
    egress: [spec.oracleOperation],
  }));
}
