/**
 * Kernel Admission — mutation-class vocabulary and the effect check
 * (TODO15 §1.2/§1.3, S2c machinery slice).
 *
 * The kernel owns the *engine* (fields below, checks); the class *table* is
 * loaded data (genome/population), so this module names no cognitive
 * concept — "belief", "reward", "truth" appear only as string values in
 * caller-supplied rows. The epistemic firewall is one barred row:
 * a class whose `barredFrom` (or whose writes outside `allowedPorts`)
 * touches a protected write port is refused at stage 1.
 */
import type { TimestampMs, UUID } from './types';

/** Who is proposing, as authenticated by the ingress port (never payload). */
export type TrustedSource =
  | 'human'
  | `peer:${string}`
  | `self-tool:${string}`
  | `faculty:${string}`;

/** Kernel-built envelope metadata (built by the ingress port, not the proposer). */
export interface AdmissionEnvelope {
  /** Owning runtime instance (federation §1.11; seq is instance-local). */
  readonly instanceId: string;
  /** Idempotency key: hash(instanceId, source, clientNonce) — minted by the port. */
  readonly correlationId: UUID;
  readonly source: TrustedSource;
  /** Kernel clock time at admission. */
  readonly ts: TimestampMs;
  /** Instance-local commit sequence (assigned at commit). */
  readonly seq?: number;
}

/** Declared write/egress set — what makes the firewall checkable on opaque payloads. */
export interface EffectManifest {
  /** State ports this proposal writes (checked against the class row). */
  readonly writes: readonly string[];
  /** External-effect ports (action-class only). */
  readonly egress: readonly string[];
  /** Declared reads (audit only, not enforced). */
  readonly reads?: readonly string[];
}

/** One loaded mutation-class row (genome/population data; kernel reads fields only). */
export interface MutationClassDescriptor {
  readonly id: string;
  /** Effect-manifest ceiling: writes outside this set are refused. */
  readonly allowedPorts: readonly string[];
  /** Class ids that may never write this class's ports (the firewall rows). */
  readonly barredFrom: readonly string[];
  /** Protected rows cannot be removed/lowered below the kernel tier. */
  readonly protected: boolean;
  readonly reversible: boolean;
  /** Validation-latency class: ms | sec | hours | days | weeks (loaded vocabulary). */
  readonly clock: string;
  /** Cosignature policy per source tier (loaded vocabulary). */
  readonly tierBySource: Readonly<Record<string, string>>;
  /** Computed-trust floor for stage-2 checks. */
  readonly minTrust: number;
  readonly collapseRule: 'min' | 'revision';
  /** Evidence kinds this class needs / may mint. */
  readonly requiredEvidenceKinds: readonly string[];
  readonly evidenceKinds: readonly string[];
  /** Budget dimensions this class quotes against. */
  readonly budgetDims: readonly string[];
  readonly queuePolicy: 'drop-oldest' | 'refuse-newest' | 'shed-lowest-trust';
  /** Effect-executor retries before dead-letter. */
  readonly maxEffectAttempts: number;
  /** Cosign pending TTL (ms on the instance clock). */
  readonly pendingTtlMs: number;
  readonly standingPolicy?: string;
  readonly standingMode?: 'identity' | 'separate';
  /** Optional stage-5 DSL policy artifact reference. */
  readonly policyDsl?: string;
}

export type RefusalReason =
  | 'schema'
  | 'effect-barred'
  | 'trust-floor'
  | 'budget'
  | 'validation'
  | 'policy'
  | 'cosign-expired';

/**
 * A pending effect minted at commit (§1.2 intent/effect separation): the
 * admitted event carries these, executor faculties (L2) perform them after
 * commit and submit outcome proposals. Admission itself never does IO.
 */
export interface PendingEffect {
  /** Deterministic id from the commit correlation + index. */
  readonly id: string;
  /** Effect kind (the declared egress port). */
  readonly kind: string;
}

/** One executor outcome, reported back as evidence for standing (§1.7). */
export interface EffectOutcome {
  readonly effectId: string;
  readonly ok: boolean;
  readonly detail?: string;
}

/** Effect-executor port (C53): L2 faculties execute pending effects post-commit. */
export interface EffectExecutorPort {
  execute(effect: PendingEffect): Promise<EffectOutcome>;
}

export type EffectCheckResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: 'effect-barred'; readonly detail: string };

/**
 * Stage-1 effect check: every declared write must be inside the class row's
 * allowed ports, and no barred source class may write this class's ports.
 * A false manifest buys a lying proposer nothing downstream — state ports
 * accept writes only against committed admission events (§1.2).
 */
export function checkEffects(
  descriptor: MutationClassDescriptor,
  effects: EffectManifest,
  sourceClassId?: string
): EffectCheckResult {
  if (sourceClassId && descriptor.barredFrom.includes(sourceClassId)) {
    return {
      ok: false,
      reason: 'effect-barred',
      detail: `class '${sourceClassId}' is barred from '${descriptor.id}' ports by table row`,
    };
  }
  const allowed = new Set(descriptor.allowedPorts);
  for (const port of effects.writes) {
    if (!allowed.has(port)) {
      return {
        ok: false,
        reason: 'effect-barred',
        detail: `class '${descriptor.id}' may not write '${port}' (outside allowedPorts)`,
      };
    }
  }
  return { ok: true };
}

/** The row that bars another class: `bar(reward → truth)` as data, one line. */
export function isBarred(table: readonly MutationClassDescriptor[], fromClassId: string, toClassId: string): boolean {
  const row = table.find((d) => d.id === toClassId);
  return row?.barredFrom.includes(fromClassId) ?? false;
}

/**
 * Protected-status guarantee (§1.2 structural half): a protected row's
 * protection may only be lowered by the kernel tier itself. Content (which
 * rows are protected) is loaded data; this guarantee is kernel machinery.
 */
export function canLowerProtection(
  descriptor: MutationClassDescriptor,
  actorTier: string
): boolean {
  return !descriptor.protected || actorTier === 'kernel';
}

/** Look up a class row by id (first match wins; tables are genome-checked unique). */
export function findClass(
  table: readonly MutationClassDescriptor[],
  id: string
): MutationClassDescriptor | undefined {
  return table.find((d) => d.id === id);
}
