/** Mobile sheet geometry: drag fractions snap to three detents. */

export const SHEET_SNAP_POINTS = [0.35, 0.7, 0.92] as const;
export const SHEET_DEFAULT_FRACTION = 0.7;

const MIN_SHEET = 0.35;
const MAX_SHEET = 0.92;

const clampFraction = (value: number): number => Math.min(MAX_SHEET, Math.max(MIN_SHEET, value));

export function nearestSheetSnap(fraction: number): number {
  const target = clampFraction(fraction);
  return SHEET_SNAP_POINTS.reduce(
    (best, point) => (Math.abs(point - target) < Math.abs(best - target) ? point : best),
    MIN_SHEET
  );
}

/** Drag upward grows the sheet (client Y decreases). */
export function sheetDragFraction(
  startFraction: number,
  deltaY: number,
  viewportHeight: number
): number {
  if (viewportHeight <= 0) return clampFraction(startFraction);
  return clampFraction(startFraction - deltaY / viewportHeight);
}

export function stepSheetSnap(current: number, direction: 1 | -1): number {
  const index = SHEET_SNAP_POINTS.indexOf(
    nearestSheetSnap(current) as (typeof SHEET_SNAP_POINTS)[number]
  );
  const next = Math.min(SHEET_SNAP_POINTS.length - 1, Math.max(0, index + direction));
  return SHEET_SNAP_POINTS[next] ?? SHEET_DEFAULT_FRACTION;
}

export { MAX_SHEET, MIN_SHEET };
