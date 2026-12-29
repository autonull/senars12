import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { compositionToSearch } from '../../src/client/apps/shared/config-sync';
import {
  DEFAULT_WORKSPACE_STATE,
  loadConfig,
  readWorkspaceState,
  saveConfig,
  WORKSPACE_STATE_STORAGE_KEY,
  WorkspaceStateSchema,
  writeWorkspaceState,
} from '../../src/client/core/workspace-state';
import {
  parseUrlState,
  serializeUrlState,
} from '../../src/client/core/workspace-address';

beforeEach(() => localStorage.removeItem(WORKSPACE_STATE_STORAGE_KEY));
afterEach(() => localStorage.removeItem(WORKSPACE_STATE_STORAGE_KEY));

describe('WorkspaceState schema', () => {
  it('parses defaults and round-trips preset, globals, profile and theme', () => {
    expect(WorkspaceStateSchema.parse({}).config.theme).toBe('dark');
    const state = WorkspaceStateSchema.parse({
      preset: 'workspace-graph',
      globals: { lens: 'goal', layer: 'concepts', shape: 'table', mode: '3d', fit: 'fit', filter: 'all' },
      profile: 'Compact',
      theme: 'light',
      density: 'compact',
      motion: 'reduced',
    });
    expect(state.preset).toBe('workspace-graph');
    expect(state.globals.lens).toBe('goal');
    expect(state.profile).toBe('Compact');
    expect(state.theme).toBe('light');
    expect(state.config.theme).toBe('light');
    expect(state.config.density).toBe('compact');
    expect(state.config.motion).toBe('reduced');
    expect(state.config.customCss).toBe('');
  });
  it('persists customCss through config save and reload', () => {
    const config = { ...loadConfig(), customCss: '#workspace-custom-css { display: none; }' };
    saveConfig(config);
    const loaded = readWorkspaceState().state;
    expect(loaded.config.customCss).toBe('#workspace-custom-css { display: none; }');
    const reloaded = loadConfig();
    expect(reloaded.customCss).toBe('#workspace-custom-css { display: none; }');
  });

  it('persists and reloads document, profile and appearance through one key', () => {
    writeWorkspaceState(
      WorkspaceStateSchema.parse({
        preset: 'workspace-notebook',
        profile: 'Research',
        theme: 'auto',
        document: [{ kind: 'draft', id: 'draft-1', text: 'typing', createdAt: 1 }],
      })
    );
    const loaded = readWorkspaceState();
    expect(loaded.reason).toBeUndefined();
    expect(loaded.state.preset).toBe('workspace-notebook');
    expect(loaded.state.profile).toBe('Research');
    expect(loaded.state.theme).toBe('auto');
    expect(loaded.state.document).toEqual([
      { kind: 'draft', id: 'draft-1', text: 'typing', createdAt: 1 },
    ]);
  });

  it('falls back to defaults with a reason when stored state is invalid', () => {
    localStorage.setItem(WORKSPACE_STATE_STORAGE_KEY, '{not json');
    const loaded = readWorkspaceState();
    expect(loaded.state).toEqual(DEFAULT_WORKSPACE_STATE);
    expect(loaded.reason).toContain('fell back to defaults');
  });

  it('keeps appearance and config in sync when config is saved', () => {
    const config = { ...loadConfig(), theme: 'light' as const, density: 'compact' as const };
    saveConfig(config);
    const loaded = readWorkspaceState().state;
    expect(loaded.theme).toBe('light');
    expect(loaded.density).toBe('compact');
    expect(loaded.config).toMatchObject({ theme: 'light', density: 'compact' });
  });
});

describe('Workspace URL adapters', () => {
  it('round-trips URL state and reports invalid values', () => {
    const hash = serializeUrlState({
      lens: 'goal',
      renderer: 'graph-2d',
      layer: 'concepts',
      viewport: { x: 1, y: 2, zoom: 0.5 },
    });
    expect(parseUrlState(`#${hash}`).state).toMatchObject({
      lens: 'goal',
      layer: 'concepts',
      viewport: { x: 1, y: 2, zoom: 0.5 },
    });
    const invalid = parseUrlState('#layer=bogus&viewport=nope&depth=NaN');
    expect(invalid.state.layer).toBeUndefined();
    expect(invalid.reason).toContain('layer');
  });

  it('serializes preset/globals through the config-sync adapter', () => {
    const search = compositionToSearch({
      id: 'workspace-graph',
      name: 'Graph',
      layout: 'auto',
      cells: [],
      globals: { lens: 'belief', layer: 'concepts', shape: 'graph', mode: '2d', fit: 'fit', filter: 'all' },
    });
    const params = new URLSearchParams(search.slice(1));
    expect(params.get('preset')).toBe('workspace-graph');
    expect(params.get('layer')).toBe('concepts');
    expect(params.get('fit')).toBe('fit');
  });
});
