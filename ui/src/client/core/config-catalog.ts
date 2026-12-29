/**
 * Config catalog — config fields as contributions.
 *
 * Replaces:
 *   - `ui/src/server/config-schema.ts` (119 lines) and `ui/src/client/core/config-schema.ts` (287 lines)
 *   - both describe the same config; the `config-change-producer`/`config-log` add a third view
 *   - with one config catalog, the settings UI, the change log, the docs and the gallery derive from one source
 */

import { lmResilienceDefaults } from '@senars/config';
import { adaptiveDefaults } from '@senars/config/adaptive';
import { LM_PROVIDER_NAMES } from '@senars/lm/providers/constants';
import type { Contribution } from '../framework/contribution';
import {
  SHELL_COMPOSER_MODES,
  SHELL_DEFAULTS,
  SHELL_DRAWER_SIDES,
  SHELL_MINIMAP_MODES,
  SHELL_PRESET_IDS,
  SHELL_TOOLBAR_MODES,
  SHELL_TOPBAR_MODES,
} from './ui-shell';

/** Config field descriptor — extends Contribution with type info. */
export interface ConfigFieldDescriptor extends Contribution<Record<string, unknown>> {
  readonly type: 'string' | 'number' | 'boolean' | 'enum';
  readonly default: unknown;
  readonly description?: string;
  readonly enumValues?: readonly string[];
  readonly category?: string;
  /** Whether this field requires a backend restart to take effect. */
  readonly requiresRestart?: boolean;
  /** Minimum value (for number types). */
  readonly min?: number;
  /** Maximum value (for number types). */
  readonly max?: number;
  /** Step value (for number types). */
  readonly step?: number;
}

/** Registry of config fields. */
const configFieldRegistry = new Map<string, ConfigFieldDescriptor>();

/** Register a config field. */
export function registerConfigField(descriptor: ConfigFieldDescriptor): void {
  if (configFieldRegistry.has(descriptor.id)) {
    throw new Error(`Config field with id "${descriptor.id}" already registered`);
  }
  configFieldRegistry.set(descriptor.id, descriptor);
}

/** Get a config field by id. */
export function configFieldFor(id: string): ConfigFieldDescriptor | undefined {
  return configFieldRegistry.get(id);
}

/** All registered config fields. */
export function getConfigFields(): readonly ConfigFieldDescriptor[] {
  return [...configFieldRegistry.values()];
}

/** All config field ids. */
export function configFieldIds(): readonly string[] {
  return [...configFieldRegistry.keys()];
}

/** Config fields by category. */
export function configFieldsByCategory(category: string): readonly ConfigFieldDescriptor[] {
  return getConfigFields().filter((f) => f.category === category);
}

/** All categories. */
export function configCategories(): readonly string[] {
  const categories = new Set<string>();
  for (const field of getConfigFields()) {
    if (field.category) categories.add(field.category);
  }
  return [...categories];
}

/** Reset config field registry (for testing). */
export function resetConfigFields(): void {
  configFieldRegistry.clear();
}

/** Build a zod schema from config fields. */
export function buildConfigSchema(): Record<string, unknown> {
  const schema: Record<string, unknown> = {};
  for (const field of getConfigFields()) {
    schema[field.id] = {
      type: field.type,
      default: field.default,
      description: field.description,
      enum: field.enumValues,
      requiresRestart: field.requiresRestart,
      min: field.min,
      max: field.max,
      step: field.step,
    };
  }
  return schema;
}

/** Get default config values from registered fields. */
export function getDefaultConfig(): Record<string, unknown> {
  const config: Record<string, unknown> = {};
  for (const field of getConfigFields()) {
    config[field.id] = field.default;
  }
  return config;
}

/** Validate config values against registered fields. */
export function validateConfig(config: Record<string, unknown>): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  for (const [key, value] of Object.entries(config)) {
    const field = configFieldRegistry.get(key);
    if (!field) {
      errors.push(`Unknown config field: ${key}`);
      continue;
    }
    if (field.type === 'enum' && field.enumValues && !field.enumValues.includes(value as string)) {
      errors.push(`Invalid value for ${key}: must be one of ${field.enumValues.join(', ')}`);
    }
    if (field.type === 'number' && typeof value !== 'number') {
      errors.push(`Config field ${key} must be a number`);
    }
    if (field.type === 'boolean' && typeof value !== 'boolean') {
      errors.push(`Config field ${key} must be a boolean`);
    }
    if (field.type === 'string' && typeof value !== 'string') {
      errors.push(`Config field ${key} must be a string`);
    }
    if (field.type === 'number' && typeof value === 'number') {
      if (field.min !== undefined && value < field.min) {
        errors.push(`Config field ${key} must be >= ${field.min}`);
      }
      if (field.max !== undefined && value > field.max) {
        errors.push(`Config field ${key} must be <= ${field.max}`);
      }
    }
  }
  return { valid: errors.length === 0, errors };
}

// NARS config bounds (from @senars/util/config)
const NARS_BOUNDS = {
  maxConcepts: { min: 100, max: 10000, step: 100 },
  activationDecayRate: { min: 0.001, max: 0.1, step: 0.001 },
  consolidationInterval: { min: 1, max: 1000, step: 1 },
  cpuThrottleMs: { min: 0, max: 100, step: 1 },
  maxDerivationDepth: { min: 1, max: 50, step: 1 },
  maxDerivationsPerStep: { min: 10, max: 5000, step: 10 },
} as const;

const adaptiveField = (
  id: string,
  label: string,
  type: ConfigFieldDescriptor['type'],
  defaultValue: unknown,
  description: string,
  extra: Partial<ConfigFieldDescriptor> = {}
): ConfigFieldDescriptor => ({
  id: `adaptive.${id}`,
  label,
  type,
  default: defaultValue,
  description,
  category: 'adaptive',
  facets: {},
  ...extra,
});

export const ADAPTIVE_CONFIG_FIELDS: ConfigFieldDescriptor[] = [
  adaptiveField('enabled', 'Adaptive Enabled', 'boolean', adaptiveDefaults.enabled, 'Enable the adaptive agent backend'),
  adaptiveField('preset', 'Adaptive Preset', 'enum', adaptiveDefaults.preset, 'Capability and budget preset', {
    enumValues: ['default', 'conservative', 'autonomous'],
  }),
  adaptiveField('components.enabled', 'Components Enabled', 'boolean', adaptiveDefaults.components.enabled, 'Scan and activate workspace components'),
  adaptiveField('components.maxTools', 'Max Tools', 'number', adaptiveDefaults.components.maxTools, 'Maximum active tools', { min: 1, step: 1 }),
  adaptiveField('components.maxDescriptionChars', 'Max Tool Description Chars', 'number', adaptiveDefaults.components.maxDescriptionChars, 'Maximum tool description length', { min: 1, step: 1 }),
  adaptiveField('components.maxTransformations', 'Max Transformations', 'number', adaptiveDefaults.components.maxTransformations, 'Maximum context transformations', { min: 1, step: 1 }),
  adaptiveField('memory.maxChars', 'Memory Max Chars', 'number', adaptiveDefaults.memory.maxChars, 'Character budget for memory projection', { min: 1, step: 100 }),
  adaptiveField('experience.maxChars', 'Experience Max Chars', 'number', adaptiveDefaults.experience.maxChars, 'Character budget for bounded experience', { min: 1, step: 1000 }),
  adaptiveField('experience.maxSize', 'Experience Max Size', 'number', adaptiveDefaults.experience.maxSize, 'Maximum experience messages', { min: 1, step: 1 }),
  adaptiveField('experience.retainSize', 'Experience Retain Size', 'number', adaptiveDefaults.experience.retainSize, 'Messages retained after cleanup', { min: 1, step: 1 }),
  adaptiveField('experience.maxFastSteps', 'Max Fast Steps', 'number', adaptiveDefaults.experience.maxFastSteps, 'Fast steps before durable slow wait', { min: 1, step: 1 }),
  adaptiveField('experience.keepReasoning', 'Keep Reasoning', 'boolean', adaptiveDefaults.experience.keepReasoning, 'Store reasoning keys on experience entries'),
  adaptiveField('execution.timeoutMs', 'Execution Timeout (ms)', 'number', adaptiveDefaults.execution.timeoutMs, 'Bounded executor timeout', { min: 1, step: 1000 }),
  adaptiveField('execution.memoryMiB', 'Execution Memory (MiB)', 'number', adaptiveDefaults.execution.memoryMiB, 'Bounded executor memory limit', { min: 1, step: 16 }),
  adaptiveField('execution.maxOutputChars', 'Execution Max Output Chars', 'number', adaptiveDefaults.execution.maxOutputChars, 'Tool output truncation limit', { min: 1, step: 1000 }),
  adaptiveField('channels.enabled', 'Channels Enabled', 'boolean', adaptiveDefaults.channels.enabled, 'Enable channel receive/send components'),
  adaptiveField('channels.slowStepDelayMs', 'Slow Step Delay (ms)', 'number', adaptiveDefaults.channels.slowStepDelayMs, 'Poll interval during slow wait', { min: 1, step: 100 }),
  adaptiveField('timing.initWaitMs', 'Init Wait (ms)', 'number', adaptiveDefaults.timing.initWaitMs, 'Startup wait before first autonomous step', { min: 1, step: 100 }),
  adaptiveField('timing.defaultDelayMs', 'Default Delay (ms)', 'number', adaptiveDefaults.timing.defaultDelayMs, 'Delay before each request', { min: 0, step: 100 }),
  adaptiveField('timing.errorRecoveryMs', 'Error Recovery (ms)', 'number', adaptiveDefaults.timing.errorRecoveryMs, 'Wait after an error before retry', { min: 1, step: 100 }),
  adaptiveField('learning.enabled', 'Learning Enabled', 'boolean', adaptiveDefaults.learning.enabled, 'Capture feedback and propose bounded improvements'),
  adaptiveField('learning.maxProposals', 'Max Proposals', 'number', adaptiveDefaults.learning.maxProposals, 'Improvement proposal queue cap', { min: 1, step: 1 }),
  adaptiveField('delegation.enabled', 'Delegation Enabled', 'boolean', adaptiveDefaults.delegation.enabled, 'Allow bounded role-based child runs'),
  adaptiveField('delegation.maxChildren', 'Max Delegated Children', 'number', adaptiveDefaults.delegation.maxChildren, 'Maximum child runs per parent', { min: 1, step: 1 }),
  adaptiveField('delegation.maxDepth', 'Max Delegation Depth', 'number', adaptiveDefaults.delegation.maxDepth, 'Maximum delegation nesting depth', { min: 1, step: 1 }),
  adaptiveField('cognition.enabled', 'Optional Cognition Enabled', 'boolean', adaptiveDefaults.cognition.enabled, 'Enable bounded MeTTa and NAL transformations'),
  adaptiveField('cognition.mettaTool', 'MeTTa Tool Enabled', 'boolean', adaptiveDefaults.cognition.mettaTool, 'Allow bounded MeTTa evaluation'),
  adaptiveField('cognition.nalTransformation', 'NAL Transformation Enabled', 'boolean', adaptiveDefaults.cognition.nalTransformation, 'Allow bounded NAL evidence transformation'),
  adaptiveField('cognition.maxChars', 'Cognition Max Chars', 'number', adaptiveDefaults.cognition.maxChars, 'Character limit for cognition inputs', { min: 1, step: 100 }),
  adaptiveField('governance.enabled', 'Governance Enabled', 'boolean', adaptiveDefaults.governance.enabled, 'Track per-run budgets and gate decisions'),
  adaptiveField('governance.maxTokensPerRun', 'Max Tokens Per Run', 'number', adaptiveDefaults.governance.maxTokensPerRun, 'Token budget per run', { min: 1, step: 1000 }),
  adaptiveField('governance.maxStepsPerRun', 'Max Steps Per Run', 'number', adaptiveDefaults.governance.maxStepsPerRun, 'Step budget per run', { min: 1, step: 1 }),
];

const lmField = (
  id: string,
  label: string,
  type: ConfigFieldDescriptor['type'],
  defaultValue: unknown,
  description: string,
  extra: Partial<ConfigFieldDescriptor> = {}
): ConfigFieldDescriptor => ({
  id: `lm.${id}`,
  label,
  type,
  default: defaultValue,
  description,
  category: 'llm',
  facets: {},
  ...extra,
});

export const LM_RESILIENCE_CONFIG_FIELDS: ConfigFieldDescriptor[] = [
  lmField('backupProvider', 'Backup Provider', 'string', lmResilienceDefaults.backupProvider, 'Fallback provider on timeout, refusal or error'),
  lmField('backupModel', 'Backup Model', 'string', lmResilienceDefaults.backupModel, 'Fallback model identifier'),
  lmField('toolChoice', 'Tool Choice', 'enum', lmResilienceDefaults.toolChoice, 'Provider tool-call policy', {
    enumValues: ['required', 'auto'],
  }),
  lmField('timeouts.firstTokenMs', 'First Token Timeout (ms)', 'number', lmResilienceDefaults.timeouts.firstTokenMs, 'Watchdog limit for the first streamed token', { min: 1, step: 1000 }),
  lmField('timeouts.stallMs', 'Stall Timeout (ms)', 'number', lmResilienceDefaults.timeouts.stallMs, 'Watchdog limit between streamed chunks', { min: 1, step: 1000 }),
  lmField('timeouts.totalMs', 'Total Timeout (ms)', 'number', lmResilienceDefaults.timeouts.totalMs, 'Watchdog limit for the whole request', { min: 1, step: 10000 }),
];

// Register built-in config fields (unified from server and client schemas)
const BUILTIN_CONFIG_FIELDS: ConfigFieldDescriptor[] = [
  // NARS reasoning config (from server config-schema)
  {
    id: 'nars.maxConcepts',
    label: 'Max Concepts',
    type: 'number',
    default: 1000,
    description: 'Maximum number of concepts in working memory',
    category: 'reasoning',
    min: NARS_BOUNDS.maxConcepts.min,
    max: NARS_BOUNDS.maxConcepts.max,
    step: NARS_BOUNDS.maxConcepts.step,
    requiresRestart: true,
    facets: {},
  },
  {
    id: 'nars.activationDecayRate',
    label: 'Decay Rate',
    type: 'number',
    default: 0.01,
    description: 'Priority decay rate per inference cycle',
    category: 'reasoning',
    min: NARS_BOUNDS.activationDecayRate.min,
    max: NARS_BOUNDS.activationDecayRate.max,
    step: NARS_BOUNDS.activationDecayRate.step,
    requiresRestart: true,
    facets: {},
  },
  {
    id: 'nars.consolidationInterval',
    label: 'Consolidation Interval',
    type: 'number',
    default: 100,
    description: 'Cycles between memory consolidation passes',
    category: 'reasoning',
    min: NARS_BOUNDS.consolidationInterval.min,
    max: NARS_BOUNDS.consolidationInterval.max,
    step: NARS_BOUNDS.consolidationInterval.step,
    requiresRestart: true,
    facets: {},
  },
  {
    id: 'nars.cpuThrottleMs',
    label: 'CPU Throttle (ms)',
    type: 'number',
    default: 2,
    description: 'Minimum ms to pause between cycle bursts',
    category: 'reasoning',
    min: NARS_BOUNDS.cpuThrottleMs.min,
    max: NARS_BOUNDS.cpuThrottleMs.max,
    step: NARS_BOUNDS.cpuThrottleMs.step,
    requiresRestart: true,
    facets: {},
  },
  {
    id: 'nars.maxDerivationDepth',
    label: 'Max Derivation Depth',
    type: 'number',
    default: 10,
    description: 'Maximum inference chain depth per derivation',
    category: 'reasoning',
    min: NARS_BOUNDS.maxDerivationDepth.min,
    max: NARS_BOUNDS.maxDerivationDepth.max,
    step: NARS_BOUNDS.maxDerivationDepth.step,
    requiresRestart: true,
    facets: {},
  },
  {
    id: 'nars.maxDerivationsPerStep',
    label: 'Max Derivations/Step',
    type: 'number',
    default: 500,
    description: 'Maximum derivations allowed per inference step',
    category: 'reasoning',
    min: NARS_BOUNDS.maxDerivationsPerStep.min,
    max: NARS_BOUNDS.maxDerivationsPerStep.max,
    step: NARS_BOUNDS.maxDerivationsPerStep.step,
    requiresRestart: true,
    facets: {},
  },

  // LM Provider config
  {
    id: 'provider.name',
    label: 'LM Provider',
    type: 'enum',
    default: 'llamacpp-embedded',
    description: 'Language model provider',
    enumValues: [...LM_PROVIDER_NAMES],
    category: 'provider',
    facets: {},
  },
  {
    id: 'provider.model',
    label: 'LM Model',
    type: 'string',
    default: '',
    description: 'Specific model ID (provider default when empty)',
    category: 'provider',
    facets: {},
  },
  {
    id: 'provider.temperature',
    label: 'Temperature',
    type: 'number',
    default: 0.7,
    description: 'Sampling temperature',
    category: 'provider',
    min: 0,
    max: 2,
    step: 0.1,
    facets: {},
  },
  {
    id: 'provider.maxTokens',
    label: 'Max Tokens',
    type: 'number',
    default: 2048,
    description: 'Maximum tokens per response',
    category: 'provider',
    min: 1,
    max: 8192,
    step: 1,
    facets: {},
  },
  {
    id: 'provider.baseUrl',
    label: 'Base URL',
    type: 'string',
    default: '',
    description: 'Custom base URL for OpenAI-compatible endpoints',
    category: 'provider',
    facets: {},
  },
  {
    id: 'provider.apiKey',
    label: 'API Key',
    type: 'string',
    default: '',
    description: 'API key for cloud providers',
    category: 'provider',
    facets: {},
  },

  // Budget config
  {
    id: 'budgets.inference',
    label: 'Inference Budget',
    type: 'number',
    default: 10000,
    description: 'Inference cycle budget',
    category: 'budgets',
    min: 100,
    max: 100000,
    step: 100,
    facets: {},
  },
  {
    id: 'budgets.memory',
    label: 'Memory Budget',
    type: 'number',
    default: 10000,
    description: 'Memory budget',
    category: 'budgets',
    min: 100,
    max: 100000,
    step: 100,
    facets: {},
  },
  {
    id: 'budgets.tools',
    label: 'Tools Budget',
    type: 'number',
    default: 100,
    description: 'Tool call budget',
    category: 'budgets',
    min: 10,
    max: 1000,
    step: 10,
    facets: {},
  },

  // UI Appearance
  {
    id: 'theme',
    label: 'Theme',
    type: 'enum',
    default: 'dark',
    description: 'UI color theme',
    enumValues: ['dark', 'light', 'auto'],
    category: 'appearance',
    facets: {},
  },
  {
    id: 'density',
    label: 'Density',
    type: 'enum',
    default: 'comfortable',
    description: 'UI density mode',
    enumValues: ['comfortable', 'compact'],
    category: 'appearance',
    facets: {},
  },
  {
    id: 'motion',
    label: 'Motion',
    type: 'enum',
    default: 'normal',
    description: 'Motion preference',
    enumValues: ['reduced', 'normal'],
    category: 'appearance',
    facets: {},
  },
  {
    id: 'customCss',
    label: 'Custom CSS',
    type: 'string',
    default: '',
    description: 'User-authored stylesheet. Applied as <style id="workspace-custom-css">. Outside the AA guarantee; use "Disable custom CSS" safe mode to clear.',
    category: 'appearance',
    facets: {},
  },
  // Interface shell (P8.6)
  {
    id: 'shellPreset',
    label: 'Interface Preset',
    type: 'enum',
    default: SHELL_DEFAULTS.preset,
    description: 'Named shell layout preset (applies all interface fields)',
    enumValues: SHELL_PRESET_IDS,
    category: 'layout',
    facets: {},
  },
  {
    id: 'shellTopbar',
    label: 'Top Bar',
    type: 'enum',
    default: SHELL_DEFAULTS.topbar,
    description: 'Top bar chrome: full, compact (status only), or hidden',
    enumValues: SHELL_TOPBAR_MODES,
    category: 'layout',
    facets: {},
  },
  {
    id: 'shellWorkspaceTabs',
    label: 'Section Launchers',
    type: 'boolean',
    default: SHELL_DEFAULTS.workspaceTabs,
    description: 'Show modeless section launcher buttons (Work, Knowledge, Agent, Operate) in the top bar',
    category: 'layout',
    facets: {},
  },
  {
    id: 'shellToolbar',
    label: 'Global Toolbar',
    type: 'enum',
    default: SHELL_DEFAULTS.toolbar,
    description: 'Top toolbar visibility: auto, always, or never',
    enumValues: SHELL_TOOLBAR_MODES,
    category: 'layout',
    facets: {},
  },
  {
    id: 'shellHud',
    label: 'Canvas HUD',
    type: 'boolean',
    default: SHELL_DEFAULTS.hud,
    description: 'Show the floating graph HUD over the 3D canvas',
    category: 'layout',
    facets: {},
  },
  {
    id: 'shellMinimap',
    label: 'Minimap Mode',
    type: 'enum',
    default: SHELL_DEFAULTS.minimap,
    description: 'Minimap: manual toggle, open by default, or off',
    enumValues: SHELL_MINIMAP_MODES,
    category: 'layout',
    facets: {},
  },
  {
    id: 'shellDrawerSide',
    label: 'Tool Drawer Side',
    type: 'enum',
    default: SHELL_DEFAULTS.drawerSide,
    description: 'Dock the tool drawer on the right or left',
    enumValues: SHELL_DRAWER_SIDES,
    category: 'layout',
    facets: {},
  },
  {
    id: 'shellDrawerOpen',
    label: 'Open Drawer at Start',
    type: 'boolean',
    default: SHELL_DEFAULTS.drawerOpen,
    description: 'Open the tool drawer automatically on load',
    category: 'layout',
    facets: {},
  },
  {
    id: 'shellPanels',
    label: 'Panel Dock',
    type: 'boolean',
    default: SHELL_DEFAULTS.panels,
    description: 'Show the side panel dock (search, chat, lens designer, split); panel commands enable it on demand',
    category: 'layout',
    facets: {},
  },
  {
    id: 'shellComposer',
    label: 'Composer Placement',
    type: 'enum',
    default: SHELL_DEFAULTS.composer,
    description: 'Dock the composer below the canvas or float it over it',
    enumValues: SHELL_COMPOSER_MODES,
    category: 'layout',
    facets: {},
  },
  {
    id: 'shellTour',
    label: 'First-run Tour',
    type: 'boolean',
    default: SHELL_DEFAULTS.tour,
    description: 'Show the contextual 3-step tour on first run',
    category: 'layout',
    facets: {},
  },
  {
    id: 'shellEmptyState',
    label: 'Empty State',
    type: 'boolean',
    default: SHELL_DEFAULTS.emptyState,
    description: 'Show the actionable empty state before any graph data exists',
    category: 'layout',
    facets: {},
  },

  // Renderer & Layout
  {
    id: 'defaultRenderer',
    label: 'Default Renderer',
    type: 'string',
    default: 'graph',
    description: 'Default workspace renderer',
    category: 'renderer',
    facets: {},
  },
  {
    id: 'defaultLens',
    label: 'Default Lens',
    type: 'enum',
    default: 'belief',
    description: 'Default lens',
    enumValues: ['belief', 'goal', 'contradiction'],
    category: 'renderer',
    facets: {},
  },
  {
    id: 'defaultLayout.concept',
    label: 'Concept Layout',
    type: 'string',
    default: 'cose',
    description: 'Layout for concept graph',
    category: 'renderer',
    facets: {},
  },
  {
    id: 'defaultLayout.conversation',
    label: 'Conversation Layout',
    type: 'string',
    default: 'chronological',
    description: 'Layout for conversation graph',
    category: 'renderer',
    facets: {},
  },

  ...ADAPTIVE_CONFIG_FIELDS,
  ...LM_RESILIENCE_CONFIG_FIELDS,

  // Advanced
  {
    id: 'showTelemetry',
    label: 'Show Telemetry',
    type: 'boolean',
    default: false,
    description: 'Display telemetry overlay',
    category: 'advanced',
    facets: {},
  },
  {
    id: 'showMinimap',
    label: 'Show Minimap',
    type: 'boolean',
    default: true,
    description: 'Display graph minimap',
    category: 'advanced',
    facets: {},
  },
  {
    id: 'autoConnect',
    label: 'Auto Connect',
    type: 'boolean',
    default: true,
    description: 'Auto-connect to backend on load',
    category: 'advanced',
    facets: {},
  },
  {
    id: 'debugMode',
    label: 'Debug Mode',
    type: 'boolean',
    default: false,
    description: 'Enable debug logging',
    category: 'advanced',
    facets: {},
  },
];

// Register built-in fields
for (const field of BUILTIN_CONFIG_FIELDS) {
  registerConfigField(field);
}
