import type { PresetConfig } from '../core/preset.js';

export const agentDashboardPreset: PresetConfig = {
  name: 'AgentDashboard',
  description: 'Full-featured agent monitoring and control',
  version: '1.0.0',
  capabilities: {
    theming: { theme: 'dark', density: 'comfortable' },
    layouting: {
      grid: {
        areas: {
          header: 'h h h',
          sidebar: 's m m',
          footer: 'f f f',
        },
        rows: 'auto 1fr auto',
        cols: '280px 1fr 1fr',
      },
      breakpoints: { mobile: '1fr / 1fr / 1fr' },
    },
    interactive: { keyboard: true, shortcuts: true },
    analyzing: { enabled: true, sampleRate: 0.1 },
    'ai-enabling': { copilot: true, hints: true },
  },
  components: {
    header: { component: 'surface', capabilities: { layouting: { kind: 'header' } } },
    sidebar: {
      component: 'surface',
      capabilities: { layouting: { kind: 'drawer', docked: 'left' } },
    },
    main: {
      component: 'graph',
      capabilities: { rendering: { backend: 'spacegraphjs', projection: '3d' } },
    },
    bottom: {
      component: 'lens',
      capabilities: { rendering: { projection: '2d' }, layouting: { paginated: true } },
    },
    actionBar: {
      component: 'action-bar',
      capabilities: { layouting: { groups: ['control', 'view', 'tools'] } },
    },
    focus: { component: 'focus', capabilities: { interactive: { scope: 'workspace' } } },
    aspects: { component: 'aspects', capabilities: { 'data-driven': { taxonomy: 'cognitive' } } },
    hud: {
      component: 'hud',
      capabilities: { analyzing: { metrics: ['cpu', 'memory', 'tokens'] } },
    },
  },
  plugins: ['analytics', 'ai-copilot', 'a11y', 'error-boundary'],
};
