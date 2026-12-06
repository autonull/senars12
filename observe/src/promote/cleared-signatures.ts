import type { Finding, Verdict } from '../schema.js';

export function findClearedSignatures(
  originalVerdict: Verdict,
  fixedVerdict: Verdict | null
): string[] {
  if (!fixedVerdict) return [];
  const originalSigs = new Set(originalVerdict.findings.map((f) => f.signature));
  const fixedSigs = new Set(fixedVerdict.findings.map((f) => f.signature));
  return [...originalSigs].filter((sig) => !fixedSigs.has(sig));
}
