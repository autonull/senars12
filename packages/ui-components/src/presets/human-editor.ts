import type { PresetConfig } from '../core/preset.js';

export const humanEditorPreset: PresetConfig = {
  name: 'HumanEditor',
  description: 'Rich text and code editing environment',
  version: '1.0.0',
  capabilities: {
    theming: { theme: 'light', density: 'comfortable' },
    layouting: {
      grid: {
        areas: {
          toolbar: 't t t',
          sidebar: 's e e',
          status: 's b b',
        },
        rows: 'auto 1fr auto',
        cols: '260px 1fr 1fr',
      },
      breakpoints: { mobile: '1fr / 1fr / 1fr' },
    },
    interactive: { keyboard: true, shortcuts: true, drag: true },
    internationalizing: { locale: 'en' },
    accessibilizing: { announceByDefault: true, trapFocus: true },
    'ai-enabling': { copilot: true, hints: true, explain: true },
  },
  components: {
    toolbar: {
      component: 'action-bar',
      capabilities: { layouting: { groups: ['file', 'edit', 'view', 'tools'] } },
    },
    sidebar: {
      component: 'tree',
      capabilities: { layouting: { kind: 'sidebar', collapsible: true } },
    },
    editor: {
      component: 'code',
      capabilities: { rendering: { backend: 'monaco' }, 'data-driven': { schema: 'typescript' } },
    },
    status: {
      component: 'hud',
      capabilities: { analyzing: { metrics: ['lines', 'chars', 'encoding'] } },
    },
  },
  plugins: ['ai-copilot', 'a11y', 'error-boundary', 'auto-save'],
};
