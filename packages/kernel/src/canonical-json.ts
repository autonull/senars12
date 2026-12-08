/**
 * Kernel Canonical JSON — deterministic serialization for digesting
 * (TODO15 §1.8: payload digests are computed at ingress over canonical form).
 *
 * Object keys sort recursively; arrays keep order; `undefined` object fields
 * are dropped (JSON semantics). Two structurally equal values always produce
 * the same string, on any instance, in any key-insertion order — the
 * property content-addressed stamps, book digests, and federation merge
 * convergence (§1.11) all hash over.
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value)) ?? 'null';
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      const field = (value as Record<string, unknown>)[key];
      if (field !== undefined) sorted[key] = sortKeys(field);
    }
    return sorted;
  }
  return value;
}
