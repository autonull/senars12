import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../src/client/apps/workspace/workspace-app';
import { WORKSPACE_PRESETS } from '../../src/client/apps/workspace/workspace-app';
import {
  compileComposition,
  type WorkspaceLayout,
  flattenWorkspaceLayout,
  parseWorkspaceLayout,
  serializeWorkspaceLayout,
  workspaceLayoutHasGrid,
} from '../../src/client/framework/layout';
import { DockHost } from '../../src/client/layout/dock-host';
import { GridHost } from '../../src/client/layout/grid-host';
import { TabHost } from '../../src/client/layout/tab-host';
import {
  layoutHostKind,
  WorkspaceLayoutHost,
} from '../../src/client/layout/workspace-layout-host';
import { $layoutState, setLayoutController } from '../../src/client/core/workspace-layout';
import { dispatch } from '../../src/client/core/intent-registry';
import {
  clearPersistedLayout,
  loadPersistedLayout,
  resetWorkspaceState,
  savePersistedLayout,
} from '../../src/client/core/workspace-state';
import { copyWorkspaceChromeToPopout } from '../../src/client/layout/popout-styles';
import { publishSessionMessage } from '../../src/client/core/session-sync';
import { $knowledgeClaims } from '../../src/client/core/store';
import { clearActivity, recordOutcome, resolveOutcome } from '../../src/client/core/outcome';
import { resetUnread } from '../../src/client/core/unread';

const renderHost = <T extends { element: HTMLElement; render: (...args: any[]) => void }>(
  host: T,
  layout: WorkspaceLayout,
  options: Record<string, unknown> = {}
) => {
  document.body.appendChild(host.element);
  host.render(layout, {
    presetId: 'workspace',
    supportsDocking: true,
    ...options,
  });
  return host;
};

describe('WorkspaceLayout AST', () => {
  it('compiles every preset into a serialisable round-trip AST', () => {
    for (const preset of WORKSPACE_PRESETS) {
      const layout = compileComposition(preset);
      const json = serializeWorkspaceLayout(layout);
      expect(parseWorkspaceLayout(json)).toEqual(layout);
      const panes = flattenWorkspaceLayout(layout);
      expect(panes.length).toBeGreaterThan(0);
      expect(new Set(panes.map((pane) => pane.id)).size).toBe(panes.length);
    }
  });

  it('compiles the default workspace into a split layout with the document column on the left', () => {
    const layout = compileComposition(WORKSPACE_PRESETS.find((p) => p.id === 'workspace')!);
    expect(layout.kind).toBe('split');
    if (layout.kind !== 'split') return;
    expect(layout.direction).toBe('row');
    expect(layout.children[0]?.kind).toBe('split');
    const surfaces = flattenWorkspaceLayout(layout).map((pane) => pane.surface);
    expect(surfaces).toContain('graph-surface');
    expect(surfaces).toContain('notebook-surface');
    expect(surfaces).toContain('composer-surface');
  });

  it('keeps a genuinely non-guillotine grid as a grid node', () => {
    const layout = compileComposition(WORKSPACE_PRESETS.find((p) => p.id === 'workspace-debug')!);
    expect(workspaceLayoutHasGrid(layout)).toBe(true);
    expect(layout.kind).toBe('grid');
  });

  it('rejects malformed ASTs', () => {
    expect(parseWorkspaceLayout('{"kind":"pane"}')).toBeUndefined();
    expect(parseWorkspaceLayout('not json')).toBeUndefined();
  });
});

describe('Layout hosts', () => {
  afterEach(() => {
    setLayoutController(null);
    resetWorkspaceState();
  });

  it('DockHost mounts a preset, splits, closes and reopens with element/state survival', async () => {
    const layout = compileComposition(WORKSPACE_PRESETS.find((p) => p.id === 'workspace')!);
    const host = renderHost(new DockHost(), layout);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(host.element.querySelectorAll('.dv-tab').length).toBeGreaterThan(0);
    const paneId = flattenWorkspaceLayout(layout)[0]!.id;
    const original = host.element.querySelector(`[data-pane-id="${paneId}"]`) as HTMLElement | null;
    expect(original).not.toBeNull();
    original!.dataset.marker = 'kept';

    const active = $layoutState.get().activePaneId;
    expect(active).toBeTruthy();
    expect(host.run('close')).toBe(true);
    expect(host.closed()).toContain(active!);
    expect(host.run('reopen')).toBe(true);
    const reopened = host.element.querySelector(`[data-pane-id="${active}"]`) as HTMLElement | null;
    expect(reopened?.dataset.marker).toBe('kept');
    expect(host.run('float')).toBe(true);
    expect($layoutState.get().floating).toBe(true);
    expect(host.run('dock')).toBe(true);
    expect($layoutState.get().floating).toBe(false);
    host.dispose();
  });

  it('DockHost serializes and restores its live layout, including splits', async () => {
    const layout = compileComposition(WORKSPACE_PRESETS.find((p) => p.id === 'workspace-graph')!);
    const first = renderHost(new DockHost(), layout);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(first.run('split-down')).toBe(true);
    const serialized = first.serialize() as {
      grid: { width: number; height: number };
      panels: Record<string, unknown>;
    };
    const closed = first.closed();
    const panelIds = Object.keys(serialized.panels);
    expect(panelIds.length).toBeGreaterThan(3); // the split added a pane
    first.dispose();

    // Test DOMs have no layout box: a 0x0 snapshot is refused (it would
    // normalize splits to 50/50 on restore).
    const degenerate = renderHost(new DockHost(), layout, { hostState: serialized, closed });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const degeneratePanels = Object.keys(
      (degenerate.serialize() as { panels: Record<string, unknown> }).panels
    );
    expect(degeneratePanels.length).toBeLessThan(panelIds.length);
    degenerate.dispose();

    // A measured snapshot restores the live split tree.
    const measured = {
      ...serialized,
      grid: { ...serialized.grid, width: 1200, height: 800 },
    };
    const restored = renderHost(new DockHost(), layout, { hostState: measured, closed });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const restoredPanels = Object.keys(
      (restored.serialize() as { panels: Record<string, unknown> }).panels
    );
    expect(restoredPanels.sort()).toEqual(panelIds.sort());
    restored.dispose();
  });

  it('GridHost renders grid presets and supports close/reopen/focus', () => {
    const layout = compileComposition(WORKSPACE_PRESETS.find((p) => p.id === 'workspace-debug')!);
    const host = renderHost(new GridHost(), layout);
    expect(host.element.querySelector('.layout-grid')).not.toBeNull();
    expect($layoutState.get().mode).toBe('grid');
    expect($layoutState.get().actions['split-right'].available).toBe(false);
    const first = host.firstPaneId()!;
    expect(host.run('focus-next')).toBe(true);
    expect(host.run('close')).toBe(true);
    expect(host.closed().length).toBe(1);
    expect(host.run('reopen')).toBe(true);
    expect(host.paneOrder()).toContain(first);
    host.dispose();
  });

  it('TabHost flattens to tabs and cycles panes', () => {
    const layout = compileComposition(WORKSPACE_PRESETS.find((p) => p.id === 'workspace')!);
    const host = renderHost(new TabHost(), layout, { supportsDocking: false });
    const tabs = [...host.element.querySelectorAll<HTMLButtonElement>('.workspace-tab')];
    expect(tabs.length).toBe(flattenWorkspaceLayout(layout).length);
    // Human labels, never raw surface tags ("s status rail").
    for (const tab of tabs) {
      expect(tab.textContent).toMatch(/^[A-Z]/);
      expect(tab.textContent).not.toContain('-');
      expect(tab.getAttribute('aria-label')).toBe(tab.textContent);
    }
    expect($layoutState.get().mode).toBe('tabs');
    const before = $layoutState.get().activePaneId;
    expect(host.run('focus-next')).toBe(true);
    expect($layoutState.get().activePaneId).not.toBe(before);
    expect($layoutState.get().actions.float.available).toBe(false);
    host.dispose();
  });

  it('shows non-empty Knowledge counts and hidden-tab outcome markers on tab labels (TODO36)', () => {
    $knowledgeClaims.set([
      {
        term: '(robin --> bird)',
        truth: { f: 0.9, c: 0.8 },
        evidenceCount: 1,
        sources: ['input-1'],
        derivations: [],
        related: [],
        contradictions: [],
      },
      {
        term: '(bird --> animal)',
        truth: { f: 0.8, c: 0.7 },
        evidenceCount: 1,
        sources: ['input-2'],
        derivations: [],
        related: [],
        contradictions: [],
      },
    ]);
    recordOutcome({ id: 'k-out', intent: 'knowledge.act', status: 'pending', pane: 'knowledge', message: 'pending' });
    resolveOutcome('k-out', { status: 'refused', message: 'gate refused' });

    const layout = compileComposition(WORKSPACE_PRESETS.find((p) => p.id === 'workspace-graph')!);
    const host = renderHost(new GridHost(), layout);
    const claimTabs = [...host.element.querySelectorAll<HTMLButtonElement>('[data-tab-id]')].filter(
      (button) => button.dataset.surface === 'knowledge-claims'
    );
    expect(claimTabs.length).toBeGreaterThan(0);
    const tab = claimTabs[0]!;
    expect(tab.querySelector('[data-tab-count]')?.textContent).toBe('2');
    expect(tab.querySelector('[data-tab-unread]')?.textContent).toContain('1');
    expect(tab.getAttribute('aria-label')).toContain('Claims (2)');
    host.dispose();

    $knowledgeClaims.set([]);
    clearActivity();
    resetUnread();
  });

  it('updates Knowledge tab counts live and keeps default labels unchanged when empty', () => {
    $knowledgeClaims.set([]);
    const layout = compileComposition(WORKSPACE_PRESETS.find((p) => p.id === 'workspace-graph')!);
    const host = renderHost(new TabHost(), layout, { supportsDocking: false });
    const claimTab = () =>
      [...host.element.querySelectorAll<HTMLButtonElement>('.workspace-tab')].find(
        (button) => button.dataset.surface === 'knowledge-claims'
      );
    expect(claimTab()?.textContent).toBe('Claims');
    $knowledgeClaims.set([
      {
        term: '(a --> b)',
        truth: { f: 0.5, c: 0.5 },
        evidenceCount: 1,
        sources: [],
        derivations: [],
        related: [],
        contradictions: [],
      },
    ]);
    expect(claimTab()?.querySelector('[data-tab-count]')?.textContent).toBe('1');
    expect(claimTab()?.getAttribute('aria-label')).toContain('Claims (1)');
    host.dispose();
    $knowledgeClaims.set([]);
  });

  it('TabHost opens Overview on the graph, not a chrome strip (TODO35 UX)', () => {
    const layout = compileComposition(
      WORKSPACE_PRESETS.find((p) => p.id === 'workspace-mission-control')!
    );
    const host = renderHost(new TabHost(), layout, { supportsDocking: false });
    const pane = host.element.querySelector<HTMLElement>('.workspace-tab-pane > *');
    expect(pane?.dataset.surface).toBe('graph-surface');
    const labels = [...host.element.querySelectorAll('.workspace-tab')].map(
      (tab) => tab.textContent
    );
    expect(labels[0]).toBe('Graph');
    expect(labels).toContain('Composer');
    expect(labels.every((label) => label && !label.includes('s '))).toBe(true);
    host.dispose();
  });

  it('dispatches layout intents through the one action path and resets to the preset default', async () => {
    const layout = compileComposition(WORKSPACE_PRESETS.find((p) => p.id === 'workspace-graph')!);
    const host = renderHost(new DockHost(), layout);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const before = $layoutState.get().paneCount;
    expect(dispatch('workspace.layout.split-down')).toBe(true);
    expect($layoutState.get().paneCount).toBe(before + 1);
    expect(dispatch('workspace.layout.reset')).toBe(true);
    expect($layoutState.get().paneCount).toBe(before);
    host.dispose();
  });

  it('persists layout state per named workspace through WorkspaceState', () => {
    const layout = compileComposition(WORKSPACE_PRESETS.find((p) => p.id === 'workspace')!);
    savePersistedLayout('workspace', {
      ast: layout,
      host: 'dock',
      hostState: { grid: {}, panels: {} },
      closed: ['pane-a'],
    });
    expect(loadPersistedLayout('workspace')?.closed).toEqual(['pane-a']);
    clearPersistedLayout('workspace');
    expect(loadPersistedLayout('workspace')).toBeUndefined();
    publishSessionMessage('workspace-state', { preset: 'workspace' });
    expect(localStorage.getItem('senars.workspace.session.message')).toContain('workspace');
  });

  it('copies chrome styles and custom CSS into a same-origin pop-out document', () => {
    const custom = document.createElement('style');
    custom.id = 'workspace-custom-css';
    custom.textContent = ':root { --custom: 1; }';
    document.head.appendChild(custom);
    document.documentElement.dataset.theme = 'dark';
    const popout = document.implementation.createHTMLDocument('popout');
    copyWorkspaceChromeToPopout(popout);
    expect(popout.head.querySelector('style[data-workspace-layout]')).not.toBeNull();
    expect(popout.getElementById('workspace-custom-css')).not.toBeNull();
    expect(popout.documentElement.dataset.theme).toBe('dark');
    custom.remove();
  });

  it('chooses tabs on compact viewports and grid only for grid ASTs', () => {
    const defaultLayout = compileComposition(WORKSPACE_PRESETS.find((p) => p.id === 'workspace')!);
    const gridLayout = compileComposition(WORKSPACE_PRESETS.find((p) => p.id === 'workspace-debug')!);
    expect(layoutHostKind(defaultLayout, false)).toBe('dock');
    expect(layoutHostKind(defaultLayout, true)).toBe('tabs');
    expect(layoutHostKind(gridLayout, false)).toBe('grid');
  });

  it('mounts the layout host asynchronously and cancels a stale mount when composition changes', async () => {
    const host = document.createElement('workspace-layout-host') as WorkspaceLayoutHost;
    host.composition = WORKSPACE_PRESETS.find((p) => p.id === 'workspace-debug')!;
    document.body.appendChild(host);
    await host.updateComplete;
    await vi.waitFor(() => {
      expect(host.shadowRoot?.querySelector('.workspace-layout-host')).not.toBeNull();
    });
    const first = host.shadowRoot?.querySelector('.workspace-layout-host');
    host.composition = WORKSPACE_PRESETS.find((p) => p.id === 'workspace')!;
    await host.updateComplete;
    await vi.waitFor(() => {
      const current = host.shadowRoot?.querySelector('.workspace-layout-host');
      expect(current).not.toBeNull();
      expect(current).not.toBe(first);
    });
    host.remove();
  });
});
