import { describe, expect, it } from 'vitest';
import { WORKSPACE_RECT } from '../../src/client/core/conversation-layout';
import { projectWorkspaceGraph } from '../../src/client/core/graph-projection';
import {
  applyWorkspaceOps,
  emptyWorkspaceGraph,
  type SemanticBlock,
} from '../../src/client/core/workspace-graph';
import { workspaceNodeSpec } from '../../src/client/spacegraph/adapter-3d';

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
});
