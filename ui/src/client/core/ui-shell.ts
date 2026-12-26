import { z } from 'zod';

export const SHELL_PRESET_IDS = ['unified', 'classic', 'focus', 'chat', 'canvas'] as const;
export type ShellPresetId = (typeof SHELL_PRESET_IDS)[number];
export const ShellPresetSchema = z.enum(SHELL_PRESET_IDS);

export const SHELL_TOPBAR_MODES = ['full', 'compact', 'hidden'] as const;
export type ShellTopbarMode = (typeof SHELL_TOPBAR_MODES)[number];
export const ShellTopbarSchema = z.enum(SHELL_TOPBAR_MODES);

export const SHELL_TOOLBAR_MODES = ['auto', 'always', 'never'] as const;
export type ShellToolbarMode = (typeof SHELL_TOOLBAR_MODES)[number];
export const ShellToolbarSchema = z.enum(SHELL_TOOLBAR_MODES);

export const SHELL_MINIMAP_MODES = ['manual', 'open', 'off'] as const;
export type ShellMinimapMode = (typeof SHELL_MINIMAP_MODES)[number];
export const ShellMinimapSchema = z.enum(SHELL_MINIMAP_MODES);

export const SHELL_DRAWER_SIDES = ['right', 'left'] as const;
export type ShellDrawerSide = (typeof SHELL_DRAWER_SIDES)[number];
export const ShellDrawerSideSchema = z.enum(SHELL_DRAWER_SIDES);

export const SHELL_COMPOSER_MODES = ['docked', 'overlay'] as const;
export type ShellComposerMode = (typeof SHELL_COMPOSER_MODES)[number];
export const ShellComposerSchema = z.enum(SHELL_COMPOSER_MODES);

/** Config fields stored on `UiConfig` for the configurable interface shell. */
export const ShellFieldsSchema = z.object({
  shellPreset: ShellPresetSchema.default('unified'),
  shellTopbar: ShellTopbarSchema.default('full'),
  shellWorkspaceTabs: z.boolean().default(false),
  shellToolbar: ShellToolbarSchema.default('auto'),
  shellHud: z.boolean().default(true),
  shellMinimap: ShellMinimapSchema.default('manual'),
  shellDrawerSide: ShellDrawerSideSchema.default('right'),
  shellDrawerOpen: z.boolean().default(false),
  shellPanels: z.boolean().default(true),
  shellComposer: ShellComposerSchema.default('docked'),
  shellTour: z.boolean().default(true),
  shellEmptyState: z.boolean().default(true),
});
export type ShellFields = z.infer<typeof ShellFieldsSchema>;

/** Normalized shell config consumed by shell components. */
export interface ShellConfig {
  preset: ShellPresetId;
  topbar: ShellTopbarMode;
  workspaceTabs: boolean;
  toolbar: ShellToolbarMode;
  hud: boolean;
  minimap: ShellMinimapMode;
  drawerSide: ShellDrawerSide;
  drawerOpen: boolean;
  panels: boolean;
  composer: ShellComposerMode;
  tour: boolean;
  emptyState: boolean;
}

export function shellConfigFromFields(fields: ShellFields): ShellConfig {
  return {
    preset: fields.shellPreset,
    topbar: fields.shellTopbar,
    workspaceTabs: fields.shellWorkspaceTabs,
    toolbar: fields.shellToolbar,
    hud: fields.shellHud,
    minimap: fields.shellMinimap,
    drawerSide: fields.shellDrawerSide,
    drawerOpen: fields.shellDrawerOpen,
    panels: fields.shellPanels,
    composer: fields.shellComposer,
    tour: fields.shellTour,
    emptyState: fields.shellEmptyState,
  };
}

export function shellFieldsFromConfig(shell: ShellConfig): ShellFields {
  return {
    shellPreset: shell.preset,
    shellTopbar: shell.topbar,
    shellWorkspaceTabs: shell.workspaceTabs,
    shellToolbar: shell.toolbar,
    shellHud: shell.hud,
    shellMinimap: shell.minimap,
    shellDrawerSide: shell.drawerSide,
    shellDrawerOpen: shell.drawerOpen,
    shellPanels: shell.panels,
    shellComposer: shell.composer,
    shellTour: shell.tour,
    shellEmptyState: shell.emptyState,
  };
}

export const SHELL_DEFAULT_FIELDS: ShellFields = ShellFieldsSchema.parse({});
export const SHELL_DEFAULTS: ShellConfig = shellConfigFromFields(SHELL_DEFAULT_FIELDS);

export interface ShellPreset {
  readonly id: ShellPresetId;
  readonly label: string;
  readonly description: string;
  readonly values: ShellConfig;
  readonly fields: ShellFields;
}

const preset = (
  id: ShellPresetId,
  label: string,
  description: string,
  overrides: Partial<ShellConfig> = {}
): ShellPreset => {
  const values: ShellConfig = { ...SHELL_DEFAULTS, ...overrides, preset: id };
  return { id, label, description, values, fields: shellFieldsFromConfig(values) };
};

/** Named UI layouts; adding one is a registry entry, not new chrome. */
export const SHELL_PRESETS: readonly ShellPreset[] = [
  preset('unified', 'Unified', 'Canvas, floating HUD and one right-hand tool drawer (default).'),
  preset(
    'classic',
    'Classic',
    'Original-style toolbar-first chrome with workspace tabs, side panels and no HUD.',
    {
      workspaceTabs: true,
      toolbar: 'always',
      hud: false,
      tour: false,
    }
  ),
  preset('focus', 'Focus', 'Canvas-first with compact status, no toolbar, minimap or panel dock.', {
    topbar: 'compact',
    toolbar: 'never',
    minimap: 'off',
    panels: false,
    composer: 'overlay',
    tour: false,
  }),
  preset('chat', 'Chat', 'Conversation-first: the tool drawer opens on the left at start.', {
    topbar: 'compact',
    toolbar: 'never',
    minimap: 'off',
    drawerSide: 'left',
    drawerOpen: true,
    panels: false,
    tour: false,
  }),
  preset('canvas', 'Canvas', 'Full-bleed canvas with only the floating HUD and palette.', {
    topbar: 'hidden',
    toolbar: 'never',
    minimap: 'manual',
    panels: false,
    composer: 'overlay',
    tour: false,
  }),
];

export const isShellPreset = (value: unknown): value is ShellPresetId =>
  typeof value === 'string' && (SHELL_PRESET_IDS as readonly string[]).includes(value);

export const shellPresetFor = (id: ShellPresetId): ShellPreset =>
  SHELL_PRESETS.find((preset) => preset.id === id) ?? (SHELL_PRESETS[0] as ShellPreset);

export const shellFieldsFor = (id: ShellPresetId): ShellFields => shellPresetFor(id).fields;
