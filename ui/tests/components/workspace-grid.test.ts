import { describe, expect, it } from 'vitest';
import {
  WORKSPACE_RECT,
  workspaceGridPositions,
  workspaceGridSize,
} from '../../src/client/core/conversation-layout';
import {
  applyWorkspaceOps,
  emptyWorkspaceGraph,
  type SemanticBlock,
  type WorkspaceGraph,
} from '../../src/client/core/workspace-graph';

const block = (id: string, over: Partial<SemanticBlock> = {}): SemanticBlock => ({
  id,
  kind: 'claim',
  role: 'assistant',
  createdAt: 0,
  createdBy: 'lm',
  ...over,
});

const graphWith = (count: number): WorkspaceGraph =>
  applyWorkspaceOps(
    emptyWorkspaceGraph(),
    Array.from({ length: count }, (_, i) => ({
      op: 'block.add' as const,
      block: block(`b${i}`),
    }))
  );

/** Axis-aligned overlap area of two rects centred at a/b — the N3 probe metric. */
const overlapArea = (
  a: { x: number; y: number },
  b: { x: number; y: number }
): number => {
  const ow = Math.max(
    0,
    Math.min(a.x + WORKSPACE_RECT.width / 2, b.x + WORKSPACE_RECT.width / 2) -
      Math.max(a.x - WORKSPACE_RECT.width / 2, b.x - WORKSPACE_RECT.width / 2)
  );
  const oh = Math.max(
    0,
    Math.min(a.y + WORKSPACE_RECT.height / 2, b.y + WORKSPACE_RECT.height / 2) -
      Math.max(a.y - WORKSPACE_RECT.height / 2, b.y - WORKSPACE_RECT.height / 2)
  );
  return ow * oh;
};

describe('workspace grid (N3, Batch 21 organic jitter)', () => {
  it('sizes the grid for the derivation-scenario block count', () => {
    expect(workspaceGridSize(49)).toEqual({ cols: 7, rows: 7, width: 1632, height: 640 });
    expect(workspaceGridSize(0)).toEqual({ cols: 0, rows: 0, width: 0, height: 0 });
  });

  it('places zero workspace–workspace overlaps across counts', () => {
    for (const count of [3, 25, 49, 120]) {
      const positions = [...workspaceGridPositions(graphWith(count), { x: 0, y: 0 }).values()];
      expect(positions).toHaveLength(count);
      for (let i = 0; i < positions.length; i++) {
        for (let j = i + 1; j < positions.length; j++) {
          expect(overlapArea(positions[i]!, positions[j]!)).toBe(0);
        }
      }
    }
  });

  it('is deterministic and centred on the anchor', () => {
    const graph = graphWith(3);
    const a = workspaceGridPositions(graph, { x: 100, y: -50 });
    const b = workspaceGridPositions(graph, { x: 100, y: -50 });
    expect([...a]).toEqual([...b]);
    const single = workspaceGridPositions(graphWith(1), { x: 100, y: -50 });
    expect(single.get('b0')).toEqual({ x: 100, y: -50 });
  });

  it('jitters off the rigid lattice (organic, not spreadsheet)', () => {
    const positions = [...workspaceGridPositions(graphWith(49), { x: 0, y: 0 }).values()];
    const xs = new Set(positions.map((p) => Math.round(p.x)));
    const ys = new Set(positions.map((p) => Math.round(p.y)));
    // A rigid 7×7 lattice has exactly 7 distinct x and y values.
    expect(xs.size).toBeGreaterThan(20);
    expect(ys.size).toBeGreaterThan(20);
  });
});
