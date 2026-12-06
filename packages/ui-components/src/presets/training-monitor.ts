import type { PresetConfig } from '../core/preset.js';

export const trainingMonitorPreset: PresetConfig = {
  name: 'TrainingMonitor',
  description: 'ML model training metrics and visualization',
  version: '1.0.0',
  capabilities: {
    theming: { theme: 'dark', density: 'comfortable' },
    layouting: {
      grid: {
        areas: {
          header: 'h h h h',
          metrics: 'm1 m2 m3 m4',
          charts: 'c c c c',
          logs: 'l l l l',
        },
        rows: 'auto auto 1fr auto',
        cols: '1fr 1fr 1fr 1fr',
      },
      breakpoints: { mobile: '1fr / 1fr / 1fr / 1fr' },
    },
    interactive: { keyboard: true },
    analyzing: { enabled: true, sampleRate: 0.5 },
    exporting: { formats: ['csv', 'json', 'png', 'pdf'] },
    'ai-enabling': { copilot: true, hints: true },
  },
  components: {
    header: {
      component: 'action-bar',
      capabilities: { layouting: { groups: ['control', 'config', 'export'] } },
    },
    metrics: { component: 'micro-chart', capabilities: { rendering: { backend: 'sparkline' } } },
    charts: {
      component: 'chart',
      capabilities: { rendering: { backend: 'chartjs', projection: '2d', lod: true } },
    },
    logs: { component: 'text', capabilities: { exporting: { formats: ['txt', 'json'] } } },
  },
  plugins: ['analytics', 'export', 'a11y', 'error-boundary', 'real-time'],
};
