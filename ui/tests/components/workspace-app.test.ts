import { describe, expect, it } from 'vitest';
import '../../src/client/apps/workspace/workspace-app';
import {
  WORKSPACE_PRESETS,
  workspaceComposition,
} from '../../src/client/apps/workspace/workspace-app';
import { appFor } from '../../src/client/framework/app';
import { compositionFor } from '../../src/client/framework/composition';
import { layoutOf } from '../../src/client/framework/layout';

describe('workspace app (unified modeless IDE)', () => {
  it('registers a custom-grid composition: document, console and rail side by side', () => {
    const app = appFor('workspace');
    expect(app?.composition).toBe(workspaceComposition);
    const template = layoutOf(workspaceComposition);
    expect(template.areas).toContain('main');
    expect(template.areas).toContain('console');
    expect(template.areas).toContain('side');
    expect(template.columns).toContain('420px');
  });

  it('keeps notebook and composer in the document column, graph over knowledge in the rail', () => {
    const nested = workspaceComposition.cells
      .filter((c) => 'composition' in c)
      .map((c) => c.composition);
    const surfaces = nested.flatMap((comp) =>
      comp.cells.map((c) => ('surface' in c ? c.surface : 'nested'))
    );
    expect(surfaces).toContain('notebook-surface');
    expect(surfaces).toContain('composer-surface');
    expect(surfaces).toContain('graph-surface');
    expect(surfaces).toContain('knowledge-dock');
    // The single unified composer replaces the old duplicated ask transcript.
    expect(surfaces).not.toContain('ask-surface');
  });

  it('registers every workspace arrangement as a URL-addressable preset', () => {
    for (const preset of WORKSPACE_PRESETS) {
      expect(compositionFor(preset.id)).toBe(preset);
    }
    expect(WORKSPACE_PRESETS.map((p) => p.id)).toEqual([
      'workspace',
      'workspace-graph',
      'workspace-notebook',
      'workspace-console',
      'workspace-customize',
      'workspace-graph-3d',
      'workspace-multi-graph',
      'workspace-instrument',
      'workspace-debug',
      'workspace-authoring',
    ]);
  });

  it('mounts the Knowledge inspector docked: open, filling its cell, with no Close', async () => {
    const dock = document.createElement('knowledge-dock');
    document.body.appendChild(dock);
    await dock.updateComplete;

    const panel = dock.shadowRoot?.querySelector('s-knowledge-panel');
    expect(panel?.hasAttribute('docked')).toBe(true);
    await (panel as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    expect(panel?.shadowRoot?.querySelector('.panel')).not.toBeNull();
    expect(panel?.shadowRoot?.querySelector('[data-action="knowledge-close"]')).toBeNull();
    dock.remove();
  });
});
