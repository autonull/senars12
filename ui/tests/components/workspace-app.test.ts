import { describe, expect, it } from 'vitest';
import '../../src/client/apps/workspace/workspace-app';
import {
  KNOWLEDGE_TABS,
  WORKSPACE_PRESETS,
  workspaceComposition,
  workspaceMissionControl,
} from '../../src/client/apps/workspace/workspace-app';
import { glyphFor } from '../../src/client/utils/glyph-registry';
import { appFor } from '../../src/client/framework/app';
import { compositionFor, type Composition } from '../../src/client/framework/composition';
import { compileComposition, layoutOf } from '../../src/client/framework/layout';

const surfaceIds = (composition: Composition): string[] =>
  composition.cells.flatMap((cell) =>
    'surface' in cell ? [cell.surface] : surfaceIds(cell.composition)
  );

describe('workspace app (unified modeless IDE)', () => {
  it('registers a custom-grid composition: document, console and rail side by side', () => {
    const template = layoutOf(workspaceComposition);
    expect(template.areas).toContain('main');
    expect(template.areas).toContain('console');
    expect(template.areas).toContain('side');
    expect(template.columns).toContain('420px');
  });

  it('defaults the workspace app to mission control (TODO34 P1/TODO36 P0)', () => {
    const app = appFor('workspace');
    expect(app?.composition).toBe(workspaceMissionControl);
    const template = layoutOf(workspaceMissionControl);
    expect(template.areas).toContain('main');
    expect(template.areas).toContain('composer');
    expect(template.areas).toContain('inspector');
    const surfaces = surfaceIds(workspaceMissionControl);
    expect(surfaces).toContain('graph-surface');
    expect(surfaces).toContain('mission-composer');
    expect(surfaces).toContain('knowledge-claims');
    expect(surfaces).not.toContain('s-glyph-rail');
    expect(surfaces).not.toContain('s-trace-replay');
    expect(surfaces).not.toContain('s-status-rail');
  });

  it('gives every preset a registered purpose group and glyph (TODO34 P4)', () => {
    for (const preset of WORKSPACE_PRESETS) {
      expect(preset.purpose, preset.id).toBeTruthy();
      expect(glyphFor(preset.purpose!), preset.id).toBeDefined();
      expect(glyphFor(preset.glyphId ?? ''), preset.id).toBeDefined();
    }
  });

  it('renders the sharded Knowledge inspector as one real tab group with Claims active', () => {
    const layout = compileComposition(KNOWLEDGE_TABS);
    expect(layout.kind).toBe('tabs');
    if (layout.kind !== 'tabs') return;
    expect(layout.children.map((child) => (child.kind === 'pane' ? child.surface : child.kind))).toEqual([
      'knowledge-claims',
      'knowledge-contradictions',
      'knowledge-proofs',
      'knowledge-memory',
      'knowledge-context',
      'knowledge-metta',
      'knowledge-notebook',
      'knowledge-audit',
    ]);
    expect(layout.active).toContain('knowledge-claims');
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
    expect(surfaces).not.toContain('ask-surface');
  });

  it('registers every workspace arrangement as a URL-addressable preset', () => {
    for (const preset of WORKSPACE_PRESETS) {
      expect(compositionFor(preset.id)).toBe(preset);
    }
    expect(WORKSPACE_PRESETS.map((p) => p.id)).toEqual([
      'workspace-mission-control',
      'workspace',
      'workspace-graph',
      'workspace-notebook',
      'workspace-console',
      'workspace-logic',
      'workspace-arcade',
      'workspace-capabilities',
      'workspace-systems',
      'workspace-knowledge',
      'knowledge-bubble',
      'workspace-customize',
      'workspace-graph-3d',
      'workspace-multi-graph',
      'workspace-instrument',
      'workspace-debug',
      'workspace-authoring',
    ]);
  });

  it('includes Treemap and Bubble Knowledge presets with confidence encodings', () => {
    for (const id of ['workspace-knowledge', 'knowledge-bubble']) {
      const preset = WORKSPACE_PRESETS.find((p) => p.id === id)!;
      const graphCell = preset.cells.find((c) => 'surface' in c && c.surface === 'graph-surface');
      expect(graphCell && 'view' in graphCell ? graphCell.view?.source : undefined).toBe('knowledge:claims');
    }
    const treemap = WORKSPACE_PRESETS.find((p) => p.id === 'workspace-knowledge')!;
    const cell = treemap.cells.find((c) => 'surface' in c && c.surface === 'graph-surface');
    expect(cell && 'view' in cell ? cell.view?.visualization : undefined).toBe('treemap');
  });
});
