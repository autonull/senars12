export interface MinimapNode {
  id: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  dom?: boolean;
  selected?: boolean;
  contradiction?: boolean;
}

export interface MinimapEdge {
  source: string;
  target: string;
}

export interface MinimapSnapshot {
  nodes: MinimapNode[];
  edges: MinimapEdge[];
  center: { x: number; y: number };
  extent: { width: number; height: number };
}

export interface ProjectedMinimapNode extends MinimapNode {
  px: number;
  py: number;
  pw: number;
  ph: number;
}

export interface MinimapLayout {
  size: number;
  padding: number;
  scale: number;
  minX: number;
  maxY: number;
  nodes: ProjectedMinimapNode[];
  edges: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  viewport: { x: number; y: number; width: number; height: number };
}

const DEFAULT_PADDING = 10;
const MIN_HIT = 5;

export function buildMinimapLayout(
  snapshot: MinimapSnapshot,
  size: number,
  padding = DEFAULT_PADDING
): MinimapLayout {
  const halfW = snapshot.extent.width / 2;
  const halfH = snapshot.extent.height / 2;
  let minX = Math.min(snapshot.center.x - halfW, ...snapshot.nodes.map((n) => n.x - (n.width ?? 0) / 2));
  let maxX = Math.max(snapshot.center.x + halfW, ...snapshot.nodes.map((n) => n.x + (n.width ?? 0) / 2));
  let minY = Math.min(snapshot.center.y - halfH, ...snapshot.nodes.map((n) => n.y - (n.height ?? 0) / 2));
  let maxY = Math.max(snapshot.center.y + halfH, ...snapshot.nodes.map((n) => n.y + (n.height ?? 0) / 2));

  if (!Number.isFinite(minX) || !Number.isFinite(maxY)) {
    minX = -100;
    maxX = 100;
    minY = -100;
    maxY = 100;
  }
  const spanX = Math.max(maxX - minX, 1);
  const spanY = Math.max(maxY - minY, 1);
  const scale = Math.min((size - padding * 2) / spanX, (size - padding * 2) / spanY) || 1;
  const offsetX = padding + ((size - padding * 2) - spanX * scale) / 2;
  const offsetY = padding + ((size - padding * 2) - spanY * scale) / 2;
  const projectX = (x: number) => offsetX + (x - minX) * scale;
  const projectY = (y: number) => offsetY + (maxY - y) * scale;

  const positions = new Map(snapshot.nodes.map((n) => [n.id, { x: projectX(n.x), y: projectY(n.y) }]));
  const nodes: ProjectedMinimapNode[] = snapshot.nodes.map((n) => {
    const p = positions.get(n.id) ?? { x: projectX(n.x), y: projectY(n.y) };
    const pw = Math.max(MIN_HIT, (n.width ?? 20) * scale);
    const ph = Math.max(MIN_HIT, (n.height ?? 20) * scale);
    return { ...n, px: p.x - pw / 2, py: p.y - ph / 2, pw, ph };
  });
  const edges = snapshot.edges.flatMap((e) => {
    const a = positions.get(e.source);
    const b = positions.get(e.target);
    return a && b ? [{ x1: a.x, y1: a.y, x2: b.x, y2: b.y }] : [];
  });
  const vx = projectX(snapshot.center.x - halfW);
  const vy = projectY(snapshot.center.y + halfH);

  return {
    size,
    padding,
    scale,
    minX: minX - offsetX / scale,
    maxY: maxY + offsetY / scale,
    nodes,
    edges,
    viewport: { x: vx, y: vy, width: snapshot.extent.width * scale, height: snapshot.extent.height * scale },
  };
}

export function minimapToWorld(
  px: number,
  py: number,
  layout: MinimapLayout
): { x: number; y: number } {
  return {
    x: layout.minX + px / layout.scale,
    y: layout.maxY - py / layout.scale,
  };
}

export function minimapNodeAt(
  px: number,
  py: number,
  layout: MinimapLayout
): ProjectedMinimapNode | null {
  for (let i = layout.nodes.length - 1; i >= 0; i -= 1) {
    const n = layout.nodes[i];
    if (n && px >= n.px && px <= n.px + n.pw && py >= n.py && py <= n.py + n.ph) return n;
  }
  return null;
}
