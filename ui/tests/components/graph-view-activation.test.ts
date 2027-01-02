import { describe, expect, it } from 'vitest';
import { createActivationController } from '../../src/client/core/activation';
import type { GraphViewSpec } from '../../src/client/core/graph-view-spec';
import { buildGraphViewSpec } from '../../src/client/spacegraph/graph-view-model';
import { getViewScope, disposeViewScope } from '../../src/client/core/view-scope';
import { focus } from '../../src/client/framework/coordinates';
import { $graphNodes, $selectedNodeId, setWorkspaceSelection } from '../../src/client/core/store';
import { $workspaceGraph } from '../../src/client/core/store';
import { applyWorkspaceOps, emptyWorkspaceGraph } from '../../src/client/core/workspace-graph';

describe('activation/suspender contract', () => {
  it('suspends when either active or visible is false and resumes on both', () => {
    const log: string[] = [];
    const controller = createActivationController({ active: true, visible: false });
    const unregister = controller.register({
      suspend: () => log.push('suspend'),
      resume: () => log.push('resume'),
    });
    expect(log).toEqual(['suspend']);
    controller.setVisible(true);
    expect(log).toEqual(['suspend', 'resume']);
    controller.setActive(false);
    expect(log).toEqual(['suspend', 'resume', 'suspend']);
    controller.setActive(true);
    expect(log).toEqual(['suspend', 'resume', 'suspend', 'resume']);
    unregister();
    controller.dispose();
  });

  it('notifies visibility subscribers and ignores repeated states', () => {
    const seen: boolean[] = [];
    const controller = createActivationController();
    controller.subscribe((state) => seen.push(state.running));
    controller.setActive(true);
    controller.setActive(false);
    controller.setActive(false);
    expect(seen).toEqual([false]);
  });
});

describe('GraphViewSpec model', () => {
  it('projects engine and workspace nodes into one 2D/3D spec', () => {
    $workspaceGraph.set(
      applyWorkspaceOps(emptyWorkspaceGraph(), [
        {
          op: 'block.add',
          block: {
            id: 'b1',
            kind: 'claim',
            role: 'assistant',
            createdAt: 0,
            createdBy: 'lm',
            text: 'hello',
          },
        },
      ])
    );
    $selectedNodeId.set('b1');
    setWorkspaceSelection(['b1']);
    const spec: GraphViewSpec = buildGraphViewSpec('2d', 'graph');
    expect(spec.dimension).toBe('2d');
    expect(spec.nodes.some((node) => node.id === 'b1' && node.workspace)).toBe(true);
    expect(spec.selection).toContain('b1');
    expect(spec.chrome.minimap).toBe(true);
    expect(spec.interaction.keyboard).toBe(true);
    $selectedNodeId.set(null);
    setWorkspaceSelection([]);
    $workspaceGraph.set(emptyWorkspaceGraph());
    $graphNodes.set(new Map());
  });

  it('uses the scoped focus for a view-id graph instead of the global focus', () => {
    const scope = getViewScope('graph-focus-test');
    scope.focus.set(focus.derivation('proof-1'));
    const spec = buildGraphViewSpec('2d', 'graph', scope);
    expect(spec.focusId).toBe('proof-1');
    disposeViewScope('graph-focus-test');
  });
});
