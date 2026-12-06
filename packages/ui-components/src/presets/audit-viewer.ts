import type { PresetConfig } from '../core/preset.js';

export const auditViewerPreset: PresetConfig = {
  name: 'AuditViewer',
  description: 'Security and compliance audit log viewer',
  version: '1.0.0',
  capabilities: {
    theming: { theme: 'dark', density: 'compact' },
    layouting: {
      grid: {
        areas: {
          header: 'h h h',
          filters: 'f l l',
          timeline: 't l l',
          details: 'd d d',
        },
        rows: 'auto auto 1fr auto',
        cols: '300px 1fr 1fr',
      },
      breakpoints: { mobile: '1fr / 1fr / 1fr' },
    },
    interactive: { keyboard: true, shortcuts: true },
    analyzing: { enabled: true, sampleRate: 1.0 },
    accessibilizing: { announceByDefault: true, focusVisible: true },
    exporting: { formats: ['csv', 'json', 'pdf'] },
  },
  components: {
    header: {
      component: 'action-bar',
      capabilities: { layouting: { groups: ['search', 'filter', 'export'] } },
    },
    filters: { component: 'field', capabilities: { 'data-driven': { schema: 'audit-filter' } } },
    timeline: {
      component: 'chart',
      capabilities: { rendering: { backend: 'chartjs', projection: '2d' } },
    },
    list: { component: 'tree', capabilities: { layouting: { virtualized: true } } },
    details: { component: 'diff', capabilities: { rendering: { backend: 'diff2html' } } },
  },
  plugins: ['analytics', 'export', 'a11y', 'error-boundary'],
};
