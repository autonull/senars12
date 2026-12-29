import { afterEach, describe, expect, it } from 'vitest';
import '../../src/client/components/app-layout';
import { activeCommands, dispatchCommand } from '../../src/client/core/commands';
import { DEFAULT_UI_CONFIG } from '../../src/client/core/config-schema';
import {
  $activeRenderer,
  $config,
  $shell,
  applyShellPreset,
  hydrateFromUrl,
  setActiveRenderer,
} from '../../src/client/core/index';
import {
  SHELL_DEFAULTS,
  SHELL_PRESET_IDS,
  SHELL_PRESETS,
  ShellFieldsSchema,
  shellConfigFromFields,
  shellFieldsFor,
} from '../../src/client/core/ui-shell';

const reset = (): void => {
  $config.set({ ...DEFAULT_UI_CONFIG });
  setActiveRenderer('graph-3d');
  window.location.hash = '';
};

afterEach(() => {
  document.body.innerHTML = '';
  reset();
});

const settle = async (el: HTMLElement): Promise<void> => {
  await customElements.whenDefined('app-layout');
  await (el as HTMLElement & { updateComplete: Promise<boolean> }).updateComplete;
  await new Promise((resolve) => setTimeout(resolve, 0));
  const regions = el.shadowRoot?.querySelectorAll<
    HTMLElement & { updateComplete?: Promise<boolean> }
  >(
    's-shell-topbar, s-shell-toolbar, s-shell-panels, s-shell-canvas, s-shell-drawer, s-shell-composer'
  );
  await Promise.all(
    [...(regions ?? [])].map((region) => region.updateComplete ?? Promise.resolve())
  );
  await new Promise((resolve) => setTimeout(resolve, 0));
};

const mount = async (): Promise<HTMLElement> => {
  const el = document.createElement('app-layout');
  document.body.appendChild(el);
  await settle(el);
  return el;
};

describe('interface shell model (P8.6)', () => {
  it('ships a usable unified default and a registry of complete presets', () => {
    expect(SHELL_DEFAULTS).toMatchObject({
      preset: 'unified',
      topbar: 'full',
      workspaceTabs: false,
      toolbar: 'auto',
      hud: true,
      minimap: 'manual',
      drawerSide: 'right',
      drawerOpen: false,
      panels: true,
      composer: 'docked',
      tour: true,
      emptyState: true,
    });
    expect(SHELL_PRESETS.map((preset) => preset.id)).toEqual([...SHELL_PRESET_IDS]);
    for (const preset of SHELL_PRESETS) {
      expect(shellConfigFromFields(ShellFieldsSchema.parse(preset.fields))).toEqual(preset.values);
      expect(preset.values.preset).toBe(preset.id);
    }
    expect(SHELL_PRESETS.find((p) => p.id === 'classic')?.values).toMatchObject({
      workspaceTabs: true,
      toolbar: 'always',
      hud: false,
    });
    expect(SHELL_PRESETS.find((p) => p.id === 'chat')?.values).toMatchObject({
      drawerSide: 'left',
      drawerOpen: true,
    });
  });

  it('applies a preset to config and exposes it through $shell', () => {
    applyShellPreset('classic');
    expect($config.get().shellPreset).toBe('classic');
    expect($config.get().shellWorkspaceTabs).toBe(true);
    expect($shell.get()).toMatchObject({ preset: 'classic', workspaceTabs: true, hud: false });
    applyShellPreset('unified');
    expect($shell.get().preset).toBe('unified');
    expect(shellFieldsFor('unified').shellPreset).toBe('unified');
  });
});

describe('configurable shell rendering (P8.6)', () => {
  it('renders the unified default with HUD, minimap, hidden right drawer and docked composer', async () => {
    const el = await mount();
    const root = el.shadowRoot;
    expect(root?.querySelector('.wordmark')?.textContent).toBe('SeNARS');
    expect(root?.querySelector('s-space-hud')).not.toBeNull();
    expect(root?.querySelector('graph-minimap')).not.toBeNull();
    expect(root?.querySelector('.shell-tabs')).toBeNull();
    expect(root?.querySelector('s-unified-drawer')?.hasAttribute('hidden')).toBe(true);
    expect(root?.querySelector('s-unified-drawer')?.getAttribute('data-side')).toBe('right');
    expect(root?.querySelector('.bottom-area')?.getAttribute('data-composer')).toBe('docked');
    expect(root?.querySelector('senars-composer[placement="docked"]')).not.toBeNull();
  });

  it('renders classic: workspace tabs, top toolbar and no HUD', async () => {
    applyShellPreset('classic');
    const el = await mount();
    const root = el.shadowRoot;
    expect(root?.querySelector('.wordmark')).not.toBeNull();
    // The classic workspace tabs (the Workspace IDE link also carries .shell-tab).
    expect(root?.querySelectorAll('.shell-tab[data-workspace]').length).toBe(4);
    expect(root?.querySelector('graph-toolbar')).not.toBeNull();
    expect(root?.querySelector('s-space-hud')).toBeNull();
    expect(root?.querySelector('s-unified-drawer')?.hasAttribute('hidden')).toBe(true);
  });

  it('activates classic workspace tabs from the keyboard', async () => {
    applyShellPreset('classic');
    const el = await mount();
    const tabs = el.shadowRoot?.querySelector('.shell-tabs');
    tabs?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
    );
    await settle(el);
    const drawer = el.shadowRoot?.querySelector('s-unified-drawer');
    expect(drawer?.hasAttribute('hidden')).toBe(false);
    expect(
      el.shadowRoot
        ?.querySelector('.shell-tab[data-workspace="knowledge"]')
        ?.getAttribute('aria-current')
    ).toBe('page');
    expect(el.shadowRoot?.querySelector('[role="tablist"][aria-label="Workspaces"]')).toBeNull();
  });

  it('renders focus: compact top bar, no toolbar/minimap and overlay composer', async () => {
    applyShellPreset('focus');
    const el = await mount();
    const root = el.shadowRoot;
    expect(root?.querySelector('.wordmark')).toBeNull();
    expect(root?.querySelector('.shell-tabs')).toBeNull();
    expect(root?.querySelector('graph-toolbar')).toBeNull();
    expect(root?.querySelector('s-space-hud')).not.toBeNull();
    expect(root?.querySelector('graph-minimap')).toBeNull();
    expect(root?.querySelector('.bottom-area')?.getAttribute('data-composer')).toBe('overlay');
  });

  it('renders chat: left drawer opened on start and no HUD toolbar', async () => {
    applyShellPreset('chat');
    const el = await mount();
    await settle(el);
    const root = el.shadowRoot;
    const body = root?.querySelector('.body-area');
    expect(body?.firstElementChild?.tagName.toLowerCase()).toBe('s-shell-drawer');
    expect(root?.querySelector('graph-toolbar')).toBeNull();
    expect(root?.querySelector('.wordmark')).toBeNull();
    const drawer = root?.querySelector('s-unified-drawer');
    expect(drawer?.hasAttribute('hidden')).toBe(false);
    expect(drawer?.getAttribute('data-side')).toBe('left');
  });

  it('applies individual shell fields without changing the preset', async () => {
    $config.set({
      ...$config.get(),
      shellHud: false,
      shellToolbar: 'always',
      shellDrawerSide: 'left',
      shellComposer: 'overlay',
      shellMinimap: 'off',
    });
    const el = await mount();
    const root = el.shadowRoot;
    expect(root?.querySelector('s-space-hud')).toBeNull();
    expect(root?.querySelector('graph-minimap')).toBeNull();
    expect(root?.querySelector('graph-toolbar')).not.toBeNull();
    expect(root?.querySelector('.body-area')?.firstElementChild?.tagName.toLowerCase()).toBe(
      's-shell-drawer'
    );
    expect(root?.querySelector('.bottom-area')?.getAttribute('data-composer')).toBe('overlay');
    expect($shell.get().preset).toBe('unified');
  });

  it('renders canvas: hidden top bar with HUD and overlay composer', async () => {
    applyShellPreset('canvas');
    const el = await mount();
    const root = el.shadowRoot;
    expect(root?.querySelector('.workspace-bar')).toBeNull();
    expect(root?.querySelector('s-space-hud')).not.toBeNull();
    expect(root?.querySelector('.bottom-area')?.getAttribute('data-composer')).toBe('overlay');
  });

  it('keeps the minimap capability reachable when a preset hides it', () => {
    applyShellPreset('focus');
    expect($shell.get().minimap).toBe('off');
    expect(dispatchCommand('view.minimap')).toBe(true);
    expect($shell.get().minimap).toBe('open');
  });

  it('exposes the telemetry overlay as a palette command', () => {
    expect(activeCommands().some((command) => command.id === 'view.telemetry')).toBe(true);
    expect(dispatchCommand('view.telemetry')).toBe(true);
  });

  it('restores the shell preset from the URL hash and includes it in permalinks', () => {
    window.location.hash = '#shell=classic';
    hydrateFromUrl();
    expect($shell.get().preset).toBe('classic');
    expect($activeRenderer.get()).toBe('graph-3d');
    applyShellPreset('unified');
    expect($shell.get().preset).toBe('unified');
    expect(DEFAULT_UI_CONFIG.shellPreset).toBe('unified');
  });
});
