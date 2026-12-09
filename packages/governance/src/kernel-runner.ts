/**
 * Kernel-tier battery runner (TODO15 §1.3/S5.1) — table+runner only.
 *
 * A kernel-class proposal may commit only with external-runner evidence:
 * the law battery greener and replay equivalence, minted as typed stamps
 * the stage-3 trust floor checks (`requiredEvidenceKinds`). The runner is
 * the seam the local verify battery fulfills (GitHub CI retired, ADR 0011:
 * `pnpm verify` / `scripts/first-self-merge.ts` mint the stamps outside the
 * kernel process); here the battery is injectable so the composition is
 * testable without a full verify round-trip.
 */
import { createHash } from 'node:crypto';
import { createRootStamp, type Stamp } from '@senars/kernel/stamp';
import { canonicalJson } from '@senars/kernel/canonical-json';
import { criticalLawsPass, verifyAllLaws } from '@senars/verification/laws/entry';
import type { DerivationRecord } from '@senars/verification/record';

export interface KernelBatteryDeps {
  /** Law battery: records → critical laws pass. Default: `verifyAllLaws`. */
  runLaws?(records: readonly DerivationRecord[]): Promise<boolean> | boolean;
  /** Replay equivalence: genesis replay reproduces the golden digest. */
  replayEquivalent(): Promise<boolean> | boolean;
}

export interface KernelBatteryResult {
  readonly passed: boolean;
  readonly lawBatteryPassed: boolean;
  readonly replayEquivalent: boolean;
  /** Digest over the battery outcome — the evidence stamps' origin. */
  readonly digest: string;
  /** Typed evidence stamps for the stage-3 trust floor (fresh roots). */
  readonly stamps: readonly Stamp[];
}

/** Evidence kinds a kernel-tier proposal must present (matches the class row). */
export const KERNEL_EVIDENCE_KINDS = ['external-runner', 'law-battery', 'replay-equivalence'] as const;

/**
 * Run the kernel battery and mint its evidence stamps. Stamps are minted
 * only on pass — a failing battery produces no evidence, so the trust
 * floor refuses the proposal rather than salvaging it.
 */
export async function runKernelBattery(
  deps: KernelBatteryDeps,
  records: readonly DerivationRecord[] = []
): Promise<KernelBatteryResult> {
  const runLaws =
    deps.runLaws ?? ((recs: readonly DerivationRecord[]) => criticalLawsPass(verifyAllLaws([...recs])));
  const lawBatteryPassed = await runLaws(records);
  const replayEquivalent = await deps.replayEquivalent();
  const passed = lawBatteryPassed && replayEquivalent;
  const digest = createHash('sha256')
    .update(canonicalJson({ lawBatteryPassed, replayEquivalent, passed }))
    .digest('hex');

  const stamps: Stamp[] = passed
    ? KERNEL_EVIDENCE_KINDS.map((kind) =>
        createRootStamp({ evidenceRefs: [{ kind, originId: digest }] })
      )
    : [];

  return { passed, lawBatteryPassed, replayEquivalent, digest, stamps };
}
