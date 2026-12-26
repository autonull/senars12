export interface ScreenNode {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  selected?: boolean;
  contradiction?: boolean;
}

export interface PeekItem extends ScreenNode {
  px: number;
  py: number;
  pw: number;
  ph: number;
}

export interface PeekLens {
  x: number;
  y: number;
  radius: number;
  items: PeekItem[];
}

export type Point = readonly [number, number];

export function pointInPolygon([x, y]: Point, polygon: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (!a || !b) continue;
    const [xi, yi] = a;
    const [xj, yj] = b;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function lassoSelect(nodes: readonly ScreenNode[], path: readonly Point[]): string[] {
  if (path.length < 3) return [];
  return nodes.filter((n) => pointInPolygon([n.x, n.y], path)).map((n) => n.id);
}

export function lassoPathData(path: readonly Point[]): string {
  return path.length ? `M${path.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}Z` : '';
}

export function peekLens(
  pointer: Point,
  nodes: readonly ScreenNode[],
  options: { radius?: number; zoom?: number; width?: number; height?: number } = {}
): PeekLens {
  const radius = options.radius ?? 96;
  const zoom = options.zoom ?? 2;
  const x = options.width
    ? Math.min(Math.max(pointer[0], radius), Math.max(radius, options.width - radius))
    : pointer[0];
  const y = options.height
    ? Math.min(Math.max(pointer[1], radius), Math.max(radius, options.height - radius))
    : pointer[1];
  const reach = radius / zoom;
  const items: PeekItem[] = nodes
    .filter((n) => Math.hypot(n.x - pointer[0], n.y - pointer[1]) <= reach + Math.max(n.w, n.h) / 2)
    .slice(0, 24)
    .map((n) => ({
      ...n,
      px: x + (n.x - pointer[0]) * zoom - (n.w * zoom) / 2,
      py: y + (n.y - pointer[1]) * zoom - (n.h * zoom) / 2,
      pw: n.w * zoom,
      ph: n.h * zoom,
    }));
  return { x, y, radius, items };
}
