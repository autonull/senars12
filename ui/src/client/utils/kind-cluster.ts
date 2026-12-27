/** Deterministic kind-grouped clustering for the shared layout registry. */

export interface ClusterNode {
  id: string;
  data?: Record<string, unknown>;
}

export interface ClusterPoint {
  x: number;
  y: number;
}

export interface KindClusterOptions {
  clusterRadius?: number;
  nodeRadius?: number;
}

const UNCATEGORIZED = 'uncategorized';

export const nodeKind = (data?: Record<string, unknown>): string => {
  const raw = data?.kind ?? data?.type ?? data?.nodeType ?? UNCATEGORIZED;
  return String(raw ?? UNCATEGORIZED);
};

/**
 * Place each kind on its own macro ring and its members on a micro ring.
 * Sorted keys keep layouts identical across runs and snapshot-friendly.
 */
export function kindClusterPositions(
  nodes: Iterable<ClusterNode>,
  options: KindClusterOptions = {}
): Map<string, ClusterPoint> {
  const groups = new Map<string, string[]>();
  for (const node of nodes) {
    const kind = nodeKind(node.data);
    const list = groups.get(kind) ?? [];
    list.push(node.id);
    groups.set(kind, list);
  }
  const keys = [...groups.keys()].sort();
  const positions = new Map<string, ClusterPoint>();
  const count = keys.length;
  const macroRadius =
    options.clusterRadius ?? (count > 1 ? Math.max(220, count * 120) : 0);
  keys.forEach((kind, clusterIndex) => {
    const members = (groups.get(kind) ?? []).sort();
    const macroAngle = count > 1 ? (Math.PI * 2 * clusterIndex) / count : 0;
    const centerX = Math.cos(macroAngle) * macroRadius;
    const centerY = Math.sin(macroAngle) * macroRadius;
    const microRadius =
      options.nodeRadius ?? Math.max(0, Math.min(180, members.length * 18));
    members.forEach((id, memberIndex) => {
      if (members.length === 1) {
        positions.set(id, { x: centerX, y: centerY });
        return;
      }
      const microAngle = (Math.PI * 2 * memberIndex) / members.length;
      positions.set(id, {
        x: centerX + Math.cos(microAngle) * microRadius,
        y: centerY + Math.sin(microAngle) * microRadius,
      });
    });
  });
  return positions;
}
