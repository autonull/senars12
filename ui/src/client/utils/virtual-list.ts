/** Bounded list rendering for long audit/activity logs (P8.3 performance). */

export const DEFAULT_VISIBLE_ROWS = 100;

export interface VisibleSlice<T> {
  readonly items: readonly T[];
  readonly hidden: number;
  readonly next: number;
}

export function visibleRows<T>(
  rows: readonly T[],
  shown = DEFAULT_VISIBLE_ROWS,
  step = DEFAULT_VISIBLE_ROWS
): VisibleSlice<T> {
  const limit = Math.max(step, shown);
  return {
    items: rows.slice(0, limit),
    hidden: Math.max(0, rows.length - limit),
    next: limit + step,
  };
}
