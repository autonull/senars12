import { afterEach, describe, expect, it } from 'vitest';
import '../../src/client/components/renderers/graph-surface';
import {
  WORKSPACE_PRESETS,
} from '../../src/client/apps/workspace/workspace-app';
import {
  disposeViewScope,
  getViewScope,
  hydrateViewScopes,
  viewScopesSnapshot,
} from '../../src/client/core/view-scope';
import { focus } from '../../src/client/framework/coordinates';
import { parseUrlState, serializeUrlState } from '../../src/client/core/workspace-address';
import {
  flattenWorkspaceLayout,
  compileComposition,
  parseWorkspaceLayout,
  serializeWorkspaceLayout,
} from '../../src/client/framework/layout';
import type { GraphSurface } from '../../src/client/components/renderers/graph-surface';

const IDS = ['graph-view-1', 'graph-view-2', 'graph-view-test'] as const;

afterEach(() => {
  for (const id of IDS) disposeViewScope(id);
});

describe('view scope isolation', () => {
  it('returns one scope per view-id and distinct scopes across views', () => {
    expect(getViewScope('graph-view-1')).toBe(getViewScope('graph-view-1'));
    expect(getViewScope('graph-view-1')).not.toBe(getViewScope('graph-view-2'));
  });

  it('keeps lens, viewport, layout and selection independent per view', () => {
    const one = getViewScope('graph-view-1');
    const two = getViewScope('graph-view-2');

    one.lens.set('goal');
    one.viewport.set({ x: 40, y: -12, zoom: 2.5 });
    one.layout.set('concentric');
    one.selectedNodeId.set('concept:a');
    one.selectedNodeIds.set(new Set(['concept:a']));
    one.focus.set(focus.concept('concept:a'));

    expect(two.lens.get()).toBe('belief');
    expect(two.viewport.get()).toEqual({ x: 0, y: 0, zoom: 1 });
    expect(two.layout.get()).toBe('breadthfirst');
    expect(two.selectedNodeId.get()).toBeNull();
    expect(two.selectedNodeIds.get().size).toBe(0);
    expect(two.focus.get()).toBeNull();
  });

  it('applies a seed once, even if a helper created the scope unseeded first', () => {
    // A chrome helper (glyph rail/minimap/toolbar) may create the scope
    // before the graph surface applies its authored seed; mount order must
    // not change the view.
    const early = getViewScope('graph-view-early');
    expect(early.layer.get()).toBe('both');
    const seeded = getViewScope('graph-view-test', {
      lens: 'goal',
      layer: 'concepts',
      layout: 'concentric',
      mode: '3d',
    });
    expect(seeded.lens.get()).toBe('goal');
    expect(seeded.layer.get()).toBe('concepts');
    expect(seeded.layout.get()).toBe('concentric');
    expect(seeded.mode.get()).toBe('3d');

    seeded.lens.set('belief');
    expect(getViewScope('graph-view-test', { lens: 'temporal' }).lens.get()).toBe('belief');
    expect(getViewScope('graph-view-early', { lens: 'goal' }).lens.get()).toBe('goal');
  });

  it('recreates a fresh scope after disposal', () => {
    const scope = getViewScope('graph-view-test');
    scope.lens.set('temporal');
    disposeViewScope('graph-view-test');
    expect(getViewScope('graph-view-test').lens.get()).toBe('belief');
  });

  it('round-trips per-pane scopes through the URL state', () => {
    const scope = getViewScope('graph-view-url');
    scope.lens.set('goal');
    scope.layout.set('concentric');
    scope.layer.set('concepts');
    scope.viewport.set({ x: 12, y: -8, zoom: 1.75 });
    scope.selectedNodeId.set('claim:a');
    scope.focus.set(focus.derivation('proof-1'));

    const hash = serializeUrlState({ lens: 'belief', views: viewScopesSnapshot() });
    const parsed = parseUrlState(`#${hash}`);
    expect(parsed.state.views?.['graph-view-url']).toMatchObject({
      lens: 'goal',
      layout: 'concentric',
      layer: 'concepts',
      viewport: { x: 12, y: -8, zoom: 1.75 },
      selectedNodeId: 'claim:a',
      focus: 'derivation:proof-1',
    });
    disposeViewScope('graph-view-url');
  });

  it('applies restored per-pane URL state after a late authored seed', () => {
    const id = 'graph-view-deep-link';
    disposeViewScope(id);
    hydrateViewScopes({
      [id]: { lens: 'goal', layer: 'concepts', layout: 'grid', focus: 'concept:claim:a' },
    });
    const seeded = getViewScope(id, {
      lens: 'belief',
      layer: 'both',
      layout: 'cose',
    });
    expect(seeded.lens.get()).toBe('goal');
    expect(seeded.layout.get()).toBe('grid');
    expect(seeded.layer.get()).toBe('concepts');
    expect(seeded.focus.get()).toEqual(focus.concept('claim:a'));
    disposeViewScope(id);
  });
});

describe('workspace-multi-graph preset', () => {
  it('composes two graph cells with distinct view-ids', () => {
    const preset = WORKSPACE_PRESETS.find((p) => p.id === 'workspace-multi-graph');
    expect(preset).toBeDefined();
    if (!preset) return;
    const graphCells = preset.cells.filter((c) => 'surface' in c && c.surface === 'graph-surface');
    expect(graphCells).toHaveLength(2);
    expect(graphCells.map((c) => ('viewId' in c ? c.viewId : undefined))).toEqual([
      'graph-view-1',
      'graph-view-2',
    ]);
  });

  it('compiles to panes carrying the view-ids, surviving serialization', () => {
    const preset = WORKSPACE_PRESETS.find((p) => p.id === 'workspace-multi-graph');
    if (!preset) throw new Error('workspace-multi-graph preset missing');
    const layout = compileComposition(preset);
    const panes = flattenWorkspaceLayout(layout);
    expect(panes.map((p) => p.viewId)).toEqual(['graph-view-1', 'graph-view-2']);

    const roundTripped = parseWorkspaceLayout(serializeWorkspaceLayout(layout));
    expect(flattenWorkspaceLayout(roundTripped!).map((p) => p.viewId)).toEqual([
      'graph-view-1',
      'graph-view-2',
    ]);
    expect(flattenWorkspaceLayout(roundTripped!).map((p) => p.view?.layout)).toEqual([
      'cose',
      'grid',
    ]);
  });
});

describe('graph-surface view-id attribute', () => {
  it('maps the view-id attribute onto the viewId property', () => {
    const element = document.createElement('graph-surface') as GraphSurface;
    element.setAttribute('view-id', 'graph-view-1');
    expect(element.viewId).toBe('graph-view-1');
  });
});
