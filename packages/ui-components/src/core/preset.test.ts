import { describe, expect, it } from 'vitest';
import { agentDashboardPreset } from '../presets/agent-dashboard.js';
import { auditViewerPreset } from '../presets/audit-viewer.js';
import { humanEditorPreset } from '../presets/human-editor.js';
import { registerBuiltins } from '../register.js';
import {
  LivePresetEditor,
  type PresetConfig,
  PresetGallery,
  type PresetRegistry,
  PresetRenderer,
} from './preset.js';
import { ComponentRegistry } from './registry.js';

const registry = registerBuiltins(new ComponentRegistry());

const createRenderer = (): PresetRenderer => {
  const presetRegistry: PresetRegistry = {
    components: registry.components,
    capabilities: registry.capabilities,
    plugins: registry.plugins,
    getComponent: (name) => registry.getComponent(name),
    getCapability: (name) => registry.getCapability(name),
    getPlugin: (id) => registry.getPlugin(id),
  };
  return new PresetRenderer({
    preset: agentDashboardPreset,
    registry: presetRegistry,
    context: {},
  });
};

describe('preset gallery', () => {
  it('lists summaries with component and capability counts', () => {
    const gallery = new PresetGallery([agentDashboardPreset, humanEditorPreset, auditViewerPreset]);
    const summaries = gallery.list();
    expect(summaries).toHaveLength(3);
    const agent = summaries.find((summary) => summary.name === 'AgentDashboard');
    expect(agent?.components).toBe(Object.keys(agentDashboardPreset.components).length);
    expect(agent?.capabilities).toContain('theming');
  });

  it('filters by text, capability, and component', () => {
    const gallery = new PresetGallery([agentDashboardPreset, humanEditorPreset]);
    expect(gallery.list({ text: 'agent' })).toHaveLength(1);
    expect(gallery.list({ capability: 'analyzing' })).toHaveLength(1);
    expect(gallery.list({ component: 'code' })).toHaveLength(1);
    if ((humanEditorPreset as PresetConfig).components.editor?.component) {
      expect(
        gallery.list({ component: (humanEditorPreset as PresetConfig).components.editor.component })
      ).toHaveLength(1);
    }
  });

  it('previews and renders a preset through the renderer', () => {
    const gallery = new PresetGallery([agentDashboardPreset]);
    const renderer = createRenderer();
    expect(gallery.preview('AgentDashboard', renderer)).toHaveLength(
      Object.keys(agentDashboardPreset.components).length
    );
    expect(gallery.preview('missing', renderer)).toBeUndefined();
    const root = document.createElement('div');
    expect(gallery.render('AgentDashboard', renderer, root)).toBe(true);
    expect(root.querySelectorAll('[data-component]').length).toBeGreaterThan(0);
  });
});

describe('live preset editor', () => {
  it('applies updates and exposes undo/redo history', () => {
    const editor = new LivePresetEditor(agentDashboardPreset);
    const seen: PresetConfig[] = [];
    const unsubscribe = editor.subscribe((preset) => seen.push(preset));

    editor.update({ description: 'Updated dashboard' });
    expect(editor.current.description).toBe('Updated dashboard');
    expect(editor.canUndo).toBe(true);
    expect(seen).toHaveLength(1);

    editor.undo();
    expect(editor.current.description).toBe(agentDashboardPreset.description);
    expect(editor.canRedo).toBe(true);
    editor.redo();
    expect(editor.current.description).toBe('Updated dashboard');
    expect(editor.canRedo).toBe(false);

    editor.setCapability('theming', { theme: 'light' });
    expect(editor.current.capabilities?.theming).toEqual({ theme: 'light' });
    expect(editor.canRedo).toBe(false);

    editor.updateComponent('hud', { component: 'hud', props: { compact: true } });
    expect(editor.current.components.hud?.props).toEqual({ compact: true });

    editor.undo();
    expect(editor.canRedo).toBe(true);
    editor.redo();
    expect(editor.current.components.hud?.props).toEqual({ compact: true });

    unsubscribe();
    expect(seen.length).toBeGreaterThanOrEqual(4);
  });

  it('round-trips through JSON', () => {
    const editor = new LivePresetEditor(agentDashboardPreset);
    editor.update({ description: 'Persisted' });
    const restored = LivePresetEditor.fromJSON(editor.toJSON());
    expect(restored.current.description).toBe('Persisted');
    expect(restored.canUndo).toBe(false);
  });
});
