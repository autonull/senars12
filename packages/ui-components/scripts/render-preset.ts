import { PresetRenderer } from '../src/core/preset.js';
import { agentDashboardPreset } from '../src/presets/agent-dashboard.js';
import { auditViewerPreset } from '../src/presets/audit-viewer.js';
import { humanEditorPreset } from '../src/presets/human-editor.js';
import { trainingMonitorPreset } from '../src/presets/training-monitor.js';

const presets = {
  'agent-dashboard': agentDashboardPreset,
  'human-editor': humanEditorPreset,
  'audit-viewer': auditViewerPreset,
  'training-monitor': trainingMonitorPreset,
};

const presetName = process.argv[2] ?? 'agent-dashboard';
const preset = presets[presetName as keyof typeof presets];

if (!preset) {
  console.error(`Unknown preset: ${presetName}`);
  console.error(`Available: ${Object.keys(presets).join(', ')}`);
  process.exit(1);
}

console.log(`Rendering preset: ${preset.name}`);

const renderer = new PresetRenderer({
  preset,
  registry: {
    components: new Map(),
    capabilities: new Map(),
    plugins: new Map(),
    getComponent: () => undefined,
    getCapability: () => undefined,
    getPlugin: () => undefined,
  },
  context: {
    theme: {} as any,
    i18n: {} as any,
    a11y: {} as any,
    analytics: {} as any,
    config: {} as any,
    router: {} as any,
    store: {} as any,
    ai: {} as any,
  },
});

const hydrated = renderer.hydrate(preset);
console.log(`Hydrated ${hydrated.length} components`);

for (const component of hydrated) {
  console.log(`  - ${component.component.name} (${component.config.component})`);
}

const serialized = renderer.serialize(preset);
console.log('\nSerialized preset:');
console.log(serialized);
