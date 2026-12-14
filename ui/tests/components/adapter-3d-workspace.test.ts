import { describe, expect, it, vi } from 'vitest';
import { WORKSPACE_RECT } from '../../src/client/core/conversation-layout';
import { projectWorkspaceGraph } from '../../src/client/core/graph-projection';
import {
  applyWorkspaceOps,
  emptyWorkspaceGraph,
  type SemanticBlock,
} from '../../src/client/core/workspace-graph';
import { applyDelta, workspaceNodeSpec } from '../../src/client/spacegraph/adapter-3d';

const block = (id: string, over: Partial<SemanticBlock> = {}): SemanticBlock => ({
  id,
  kind: 'claim',
  role: 'assistant',
  createdAt: 0,
  createdBy: 'lm',
  ...over,
});

describe('SpaceGraph workspace node spec (N3)', () => {
  it('pins a rect-sized HtmlNode card with escaped label html', () => {
    const graph = applyWorkspaceOps(emptyWorkspaceGraph(), [
      { op: 'block.add', block: block('c1', { text: 'a<b & "q"' }) },
    ]);
    const node = projectWorkspaceGraph(graph).nodes.get('c1');
    if (!node) throw new Error('projection missing c1');

    const spec = workspaceNodeSpec(node, [10, 20, 0]);
    expect(spec).toMatchObject({
      id: 'c1',
      type: 'HtmlNode',
      position: [10, 20, 0],
      data: {
        width: WORKSPACE_RECT.width,
        height: WORKSPACE_RECT.height,
        workspace: true,
        kind: 'claim',
        pinned: true,
      },
    });
    expect(String(spec.data.html)).toContain('&lt;b');
    expect(String(spec.data.html)).not.toContain('<b');
  });

  it('paints cards grayscale-first with emoji kind coding (Batch 21)', () => {
    const graph = applyWorkspaceOps(emptyWorkspaceGraph(), [
      { op: 'block.add', block: block('d1', { kind: 'derivation-record', title: 'Proof' }) },
    ]);
    const node = projectWorkspaceGraph(graph).nodes.get('d1');
    if (!node) throw new Error('projection missing d1');

    const spec = workspaceNodeSpec(node, [0, 0, 0]);
    // Neutral dark panel, never the cyan accent wash.
    expect(String(spec.data.color)).not.toBe('#00f3ff');
    const style = spec.data.style as Record<string, string>;
    expect(style.color).toBeTruthy();
    expect(style.borderLeft).toContain('solid');
    expect(style.fontSize).toBeTruthy();
    // Emoji kind coding leads the label.
    expect(String(spec.data.html)).toMatch(/^\p{Extended_Pictographic}/u);
  });

  it('repaints edge colour through setColor (SG Edge has no single material)', () => {
    const setColor = vi.fn();
    const sg = {
      getEdge: () => ({ setColor }),
      getNode: () => undefined,
    };
    applyDelta(sg, new Map([['a->b', { color: 'hsl(120, 38%, 58%)' }]]));
    expect(setColor).toHaveBeenCalledWith('hsl(120, 38%, 58%)');
  });
});
