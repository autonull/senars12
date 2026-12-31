/**
 * AppChrome — the one header every app shares.
 *
 * The shell owns chrome: a wordmark, the app title, live connection status,
 * a preset switcher for compositions, and a `controls` slot for contextual
 * toolbars. Surfaces never draw a header again.
 */

import { css, html, nothing, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { BaseComponent } from '../../core/base-component';
import { dispatchCommand } from '../../core/commands';
import { $config, $workspaceStateNotice } from '../../core/index';
import { resetWorkspaceState } from '../../core/workspace-state';
import { type Composition, compositionFor, getCompositions } from '../../framework/composition';
import { glyphFor, glyphText } from '../../utils/glyph-registry';
import { $connectionState } from '../../kernel/index';
import '../../components/layout-menu';
import '../../components/outcome-markers';
import '../../components/work-status';

const THEMES = ['dark', 'light', 'auto'] as const;
type ThemeMode = (typeof THEMES)[number];

const THEME_LABELS: Record<ThemeMode, string> = {
  dark: 'Dark',
  light: 'Light',
  auto: 'Auto',
};

type ConnectionState = 'connected' | 'disconnected' | 'connecting' | 'reconnecting' | 'standalone';

@customElement('app-chrome')
export class AppChrome extends BaseComponent {
  static override styles = css`
    :host {
      display: block;
      flex: 0 0 auto;
    }
    header {
      display: flex;
      align-items: center;
      gap: var(--spacing-scale-3);
      padding: var(--spacing-scale-2) var(--spacing-scale-4);
      border-bottom: 1px solid var(--colors-semantic-border-subtle);
      background: var(--colors-semantic-bg-panel-solid);
      flex-wrap: wrap;
      min-height: 44px;
      box-sizing: border-box;
    }
    .wordmark {
      font-weight: 700;
      letter-spacing: 0.03em;
    }
    .wordmark span {
      color: var(--colors-semantic-accent-primary);
    }
    .title {
      font-weight: 600;
    }
    .tagline {
      font-size: 12.5px;
      color: var(--colors-semantic-text-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }
    @media (max-width: 900px) {
      .tagline { display: none; }
    }
    .controls {
      margin-left: auto;
      display: flex;
      align-items: center;
      gap: var(--spacing-scale-3);
      flex-wrap: wrap;
      min-width: 0;
    }
    .context-row {
      flex: 1 1 100%;
      display: flex;
      align-items: center;
      gap: var(--spacing-scale-3);
      min-width: 0;
      overflow-x: auto;
      scrollbar-width: thin;
    }
    .context-row:empty { display: none; }
    .preset-switcher {
      position: relative;
    }
    .preset-switcher select {
      background: var(--colors-semantic-bg-base);
      color: var(--colors-semantic-text-primary);
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: 6px;
      padding: 4px 28px 4px 10px;
      font-size: 12px;
      font-family: inherit;
      cursor: pointer;
      appearance: none;
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");
      background-repeat: no-repeat;
      background-position: right 6px center;
    }
    .preset-switcher select:focus {
      outline: none;
      border-color: var(--colors-semantic-accent-primary);
    }
    .preset-switcher { position: relative; display: inline-flex; align-items: center; gap: 4px; }
    .state-notice {
      flex: 1 1 100%;
      display: flex;
      align-items: center;
      gap: var(--spacing-scale-2);
      padding: var(--spacing-scale-1) var(--spacing-scale-3);
      border-radius: 6px;
      background: var(--colors-semantic-accent-primary-subtle);
      color: var(--colors-semantic-text-primary);
      font-size: 12px;
    }
    .state-notice button {
      margin-left: auto;
      background: var(--colors-semantic-bg-base);
      color: var(--colors-semantic-text-primary);
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: 5px;
      font: inherit;
      padding: 2px 8px;
      cursor: pointer;
    }
    .selector-label {
      font-size: 10px;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--colors-semantic-text-muted);
      white-space: nowrap;
    }
    @media (max-width: 900px) {
      .selector-label { display: none; }
    }
    .quick {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: 6px;
      padding: 1px;
      background: var(--colors-semantic-bg-base);
    }
    .quick button {
      background: transparent;
      border: none;
      border-radius: 5px;
      color: var(--colors-semantic-text-secondary);
      font: inherit;
      font-size: 11.5px;
      padding: 4px 8px;
      min-height: 28px;
      cursor: pointer;
      line-height: 1;
    }
    .quick button:hover { color: var(--colors-semantic-text-primary); }
    .quick button[aria-pressed='true'] {
      background: var(--colors-semantic-accent-primary-subtle);
      color: var(--colors-semantic-text-primary);
    }
    .quick button:focus-visible {
      outline: 2px solid var(--colors-semantic-focus-ring);
      outline-offset: 1px;
    }
    .status {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      color: var(--colors-semantic-text-muted);
    }
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--colors-semantic-text-muted);
    }
    .dot.connected {
      background: var(--colors-semantic-status-connected);
    }
    .dot.disconnected {
      background: var(--colors-semantic-status-disconnected);
    }
    .dot.connecting {
      background: var(--colors-semantic-status-connecting);
    }
    .dot.reconnecting {
      background: var(--colors-semantic-status-reconnecting);
    }
  `;

  @property({ type: String }) appId = '';
  @property({ type: String }) appTitle = '';
  @property({ type: String }) tagline = '';
  @property({ type: Boolean }) showPresetSwitcher = false;
  /** The active preset (composition) id — the preset-switcher's selected option. */
  @property({ type: String }) presetId = '';

  @state() private connectionState: ConnectionState = 'disconnected';
  @state() private compositions: readonly Composition[] = [];
  @state() private themeMode: ThemeMode = 'dark';
  @state() private density: 'comfortable' | 'compact' = 'comfortable';
  @state() private stateNotice: string | null = null;
  #presetsLoaded = false;

  override connectedCallback(): void {
    super.connectedCallback();
    this.watchWith($connectionState, (state) => (this.connectionState = state));
    this.watchWith($config, (config) => {
      this.themeMode = config.theme;
      this.density = config.density;
    });
    this.watchWith($workspaceStateNotice, (notice) => (this.stateNotice = notice));
    this.refreshCompositions();
  }

  override updated(): void {
    // Presets can register after the chrome connects (async app imports); read
    // the registry once more after the first paint, never on every update.
    if (!this.#presetsLoaded) {
      this.#presetsLoaded = true;
      this.refreshCompositions();
    }
  }

  /** Apply a UI config patch locally (theme/density are client-level, no server round-trip). */
  private patchConfig(
    patch: Partial<{ theme: ThemeMode; density: 'comfortable' | 'compact' }>
  ): void {
    $config.set({ ...$config.get(), ...patch });
  }

  private cycleTheme = (): void => {
    const index = THEMES.indexOf(this.themeMode);
    this.patchConfig({ theme: THEMES[(index + 1) % THEMES.length]! });
  };

  private toggleDensity = (): void => {
    this.patchConfig({ density: this.density === 'compact' ? 'comfortable' : 'compact' });
  };

  private openPalette = (): void => {
    void dispatchCommand('overlay.palette');
  };

  private restoreDefaults = (): void => {
    resetWorkspaceState();
    window.location.assign('/');
  };

  private refreshCompositions(): void {
    this.compositions = getCompositions();
  }

  /** Preset options: glyph-prefixed, grouped by purpose (optgroup) when any preset declares one. */
  private presetOptions(): TemplateResult[] {
    const option = (c: Composition): TemplateResult => {
      const glyph = c.glyphId ? glyphText(c.glyphId) : '';
      return html`<option value=${c.id} ?selected=${c.id === this.presetId}>${glyph ? `${glyph} ` : ''}${c.name}</option>`;
    };
    if (!this.compositions.some((c) => c.purpose)) return this.compositions.map(option);
    const groups = new Map<string, Composition[]>();
    for (const c of this.compositions) {
      const key = c.purpose ?? '';
      groups.set(key, [...(groups.get(key) ?? []), c]);
    }
    return [...groups].map(([purpose, items]) => {
      const meta = purpose ? glyphFor(purpose) : undefined;
      const label = meta ? `${meta.glyph} ${meta.label}` : purpose;
      return label
        ? html`<optgroup label=${label}>${items.map(option)}</optgroup>`
        : html`${items.map(option)}`;
    });
  }

  private onPresetChange = (e: Event): void => {
    const target = e.target as HTMLSelectElement;
    const compositionId = target.value;
    const composition = compositionFor(compositionId);
    if (composition) {
      this.dispatchEvent(
        new CustomEvent<Composition>('preset-change', {
          detail: composition,
          bubbles: true,
          composed: true,
        })
      );
    }
  };

  protected override render(): TemplateResult {
    return html`
      <header>
        <span class="wordmark">SeNARS${this.appTitle ? html` <span>${this.appTitle}</span>` : ''}</span>
        ${this.tagline ? html`<span class="tagline">${this.tagline}</span>` : ''}
        <div class="controls">
          <s-outcome-markers></s-outcome-markers>
          <s-work-status></s-work-status>
          <s-layout-menu></s-layout-menu>
          ${
            this.showPresetSwitcher && this.compositions.length > 0
              ? html`
                <div class="preset-switcher">
                  <span class="selector-label">View</span>
                  <select @change=${this.onPresetChange} aria-label="Select preset">
                    ${this.presetOptions()}
                  </select>
                </div>
              `
              : nothing
          }
          <div class="quick" role="group" aria-label="Appearance">
            <button type="button" data-action="palette" title="Open command palette (⌘K)"
              @click=${this.openPalette}>Commands</button>
            <button type="button" data-action="theme" title="Cycle theme (dark / light / auto)"
              @click=${this.cycleTheme}>${THEME_LABELS[this.themeMode]}</button>
            <button type="button" data-action="density"
              aria-pressed=${this.density === 'compact'} title="Toggle density"
              @click=${this.toggleDensity}>Compact</button>
          </div>
          <span class="status">
            <span class="dot ${this.connectionState}"></span>${this.connectionState}
          </span>
        </div>
        <div class="context-row"><slot name="controls"></slot></div>
        ${
          this.stateNotice
            ? html`
              <div class="state-notice" role="status">
                <span>${this.stateNotice}</span>
                <button type="button" data-action="reset-workspace-state"
                  @click=${this.restoreDefaults}>Reset workspace</button>
              </div>
            `
            : nothing
        }
      </header>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'app-chrome': AppChrome;
  }
  interface HTMLElementEventMap {
    'preset-change': CustomEvent<{ readonly id: string; readonly name: string }>;
  }
}
