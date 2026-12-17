/**
 * Finite number from a value of unknown provenance, or `undefined` when it is not
 * one — the coercion behind env parsing, CLI flags, restored records, and labels
 * that may be categorical.
 *
 * Only `number` and `string` are considered. `Number()` alone accepts far more
 * (`Number(null)` and `Number([])` are both `0`, `Number(true)` is `1`), so an
 * absent value and a zero were indistinguishable, and a missing setting read as
 * a real one. A blank string is absent for the same reason `envFirst` treats it
 * as absent: the key was set, not the value.
 *
 * `NaN` and `±Infinity` are rejected, which is the whole point — they survive
 * arithmetic silently and surface as a `null` in a Zod schema three layers later.
 */
export const toFiniteNumber = (value: unknown): number | undefined => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

/** {@link toFiniteNumber} with the fallback applied, for call sites that must yield a number. */
export const finiteOr = (value: unknown, fallback: number): number =>
  toFiniteNumber(value) ?? fallback;