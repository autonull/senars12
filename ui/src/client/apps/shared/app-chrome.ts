/**
 * AppChrome — the one header every app shares.
 *
 * The shell owns chrome: live connection status,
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
import { compileComposition } from '../../framework/layout';
import { glyphFor, glyphText } from '../../utils/glyph-registry';
import { $connectionState } from '../../kernel/index';
import {
  $agentBudget,
  $cycleCount,
  $knowledgeContradictions,
  $memoryBudget,
} from '../../core/store';
import '../../components/layout-menu';
import '../../components/primitives/icon';
import '../../components/status-rail';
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
    .title {
      font-weight: 600;
    }
    .controls {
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
    /* The wrapper is rendered only when slotted controls actually render
       content (see syncContextRow) — an empty strip costs no header row. */
    .preset-switcher {
      position: relative;
      display: inline-flex;
      align-items: center;
    }
    .preset-switcher select {
      background: var(--colors-semantic-bg-base);
      color: var(--colors-semantic-text-primary);
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: 6px;
      padding: 4px 28px 4px 10px;
      min-height: 28px;
      font-size: 12px;
      font-family: inherit;
      cursor: pointer;
      appearance: none;
    }
    .preset-switcher select:focus {
      outline: none;
      border-color: var(--colors-semantic-accent-primary);
    }
    .preset-chevron {
      position: absolute;
      right: 8px;
      top: 50%;
      transform: translateY(-50%);
      pointer-events: none;
      color: var(--colors-semantic-text-muted);
    }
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
      display: inline-flex;
      align-items: center;
      gap: 4px;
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
    .quick details { position: relative; display: inline-flex; }
    .quick summary {
      display: inline-flex; align-items: center; justify-content: center;
      min-height: 28px; padding: 4px 8px; border-radius: 5px; line-height: 1;
      color: var(--colors-semantic-text-secondary); cursor: pointer; list-style: none;
    }
    .quick summary::-webkit-details-marker { display: none; }
    .quick summary:hover { color: var(--colors-semantic-text-primary); }
    .quick summary:focus-visible { outline: 2px solid var(--colors-semantic-focus-ring); outline-offset: 1px; }
    .appearance-menu {
      position: absolute; right: 0; top: calc(100% + 4px); z-index: 200;
      min-width: 180px; padding: 4px;
      display: flex; flex-direction: column; gap: 2px;
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: 8px;
      background: var(--colors-semantic-bg-panel-solid);
      box-shadow: var(--shadows-panel);
    }
    .appearance-menu button { text-align: left; width: 100%; }
    .status {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      margin-left: auto;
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
    .status-details { position: relative; }
    .status-summary {
      display: inline-flex; align-items: center; gap: var(--spacing-scale-2);
      list-style: none; cursor: pointer; padding: 2px 6px; border-radius: 6px;
      font-variant-numeric: var(--typography-numericFeatures);
      font-size: var(--typography-scale-xs);
      color: var(--colors-semantic-text-muted);
    }
    .status-summary::-webkit-details-marker { display: none; }
    .status-summary:hover { color: var(--colors-semantic-text-primary); background: var(--colors-semantic-bg-panel-hover); }
    .status-summary:focus-visible { outline: 2px solid var(--colors-semantic-focus-ring); outline-offset: 1px; }
    .status-popover {
      position: absolute; right: 0; top: calc(100% + 4px); z-index: 220;
      width: min(560px, 90vw); display: block;
      border: 1px solid var(--colors-semantic-border-default);
      border-radius: var(--borderRadius-component-panel);
      background: var(--colors-semantic-bg-panel-solid);
      box-shadow: var(--shadows-panel);
      padding: var(--spacing-scale-1);
    }
    .status-popover s-status-rail { display: flex; min-height: 36px; border-bottom: none; border-radius: inherit; }
  `;

  @property({ type: String }) appId = '';
  @property({ type: Boolean }) showPresetSwitcher = false;
  /** The active preset (composition) id — the preset-switcher's selected option. */
  @property({ type: String }) presetId = '';

  @state() private connectionState: ConnectionState = 'disconnected';
  @state() private compositions: readonly Composition[] = [];
  @state() private themeMode: ThemeMode = 'dark';
  @state() private density: 'comfortable' | 'compact' = 'comfortable';
  @state() private stateNotice: string | null = null;
  /** True only when the `controls` slot carries rendered content. */
  @state() private showContextRow = false;
  @state() private cycleCount = 0;
  @state() private budgetPct: number | null = null;
  @state() private contradictions = 0;
  #presetsLoaded = false;

  override connectedCallback(): void {
    super.connectedCallback();
    this.watchWith($connectionState, (state) => (this.connectionState = state));
    this.watchWith($config, (config) => {
      this.themeMode = config.theme;
      this.density = config.density;
    });
    this.watchWith($workspaceStateNotice, (notice) => (this.stateNotice = notice));
    this.watchWith($cycleCount, (count) => (this.cycleCount = count));
    this.watchWith($agentBudget, () => this.syncBudget());
    this.watchWith($memoryBudget, () => this.syncBudget());
    this.watchWith($knowledgeContradictions, (items) => (this.contradictions = items.length));
    this.syncBudget();
    this.refreshCompositions();
  }

  private syncBudget(): void {
    const agent = $agentBudget.get();
    if (agent) {
      this.budgetPct = Math.round(Math.min(1, Math.max(0, agent.budget.pressure)) * 100);
      return;
    }
    const memory = $memoryBudget.get();
    if (memory.maxChars) {
      this.budgetPct = Math.round(Math.min(1, (memory.usedChars ?? 0) / memory.maxChars) * 100);
      return;
    }
    this.budgetPct = null;
  }

  override updated(): void {
    // Presets can register after the chrome connects (async app imports); read
    // the registry once more after the first paint, never on every update.
    if (!this.#presetsLoaded) {
      this.#presetsLoaded = true;
      this.refreshCompositions();
    }
    this.syncContextRow();
  }

  /**
   * `composer-controls` renders nothing for custom-grid presets (its host is
   * `display: contents`, so it has no box to measure). Detect real content
   * via the assigned element's shadow/light children instead of paying for
   * an empty flex row in the header (TODO35 P1).
   */
  private syncContextRow(): void {
    const slot = this.shadowRoot?.querySelector<HTMLSlotElement>('slot[name="controls"]');
    const assigned = slot?.assignedElements?.({ flatten: true }) ?? [];
    const hasContent = assigned.some((el) => {
      const root = (el as HTMLElement).shadowRoot;
      return root ? root.childElementCount > 0 : el.childElementCount > 0;
    });
    if (hasContent !== this.showContextRow) this.showContextRow = hasContent;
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

  /** Close the appearance menu after an action (details/summary popup). */
  private closeAppearance = (e: Event): void => {
    const details = (e.currentTarget as HTMLElement).closest('details');
    if (details) (details as HTMLDetailsElement).open = false;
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
    // Grid compositions render through the grid host: dock/tab layout actions
    // do not apply, so the Layout menu (a second arrangement control next to
    // the preset switcher) is hidden there.
    const preset = this.presetId ? compositionFor(this.presetId) : undefined;
    const presetIsGrid = preset ? compileComposition(preset).kind === 'grid' : false;
    return html`
      <header>
        <div class="controls">
          <s-outcome-markers></s-outcome-markers>
          <s-work-status></s-work-status>
          ${presetIsGrid ? nothing : html`<s-layout-menu></s-layout-menu>`}
          ${
            this.showPresetSwitcher && this.compositions.length > 0
              ? html`
                <div class="preset-switcher">
                  <select @change=${this.onPresetChange} aria-label="Select preset">
                    ${this.presetOptions()}
                  </select>
                  <s-icon class="preset-chevron" name="chevronDown" size="12"></s-icon>
                </div>
              `
              : nothing
          }
          <div class="quick" role="group" aria-label="Quick actions">
            <button type="button" data-action="palette" title="Open command palette (⌘K)"
              @click=${this.openPalette}><s-icon name="palette" size="13"></s-icon><span>Commands</span></button>
            <details>
              <summary data-action="appearance-menu" aria-label="Appearance" title="Appearance (theme and density)">
                <s-icon name="settings" size="14"></s-icon>
              </summary>
              <div class="appearance-menu" role="menu">
                <button type="button" data-action="theme" title="Cycle theme (dark / light / auto)"
                  @click=${(e: Event) => { this.cycleTheme(); this.closeAppearance(e); }}>Theme: ${THEME_LABELS[this.themeMode]}</button>
                <button type="button" data-action="density"
                  aria-pressed=${this.density === 'compact'} title="Toggle density"
                  @click=${(e: Event) => { this.toggleDensity(); this.closeAppearance(e); }}>Compact density</button>
              </div>
            </details>
          </div>
          <details class="status-details">
            <summary class="status-summary" data-action="status-summary" aria-label="Live status" title="Connection, cycles, budget and contradictions">
              <span class="dot ${this.connectionState}"></span><span>${this.connectionState}</span>
              <span aria-hidden="true">·</span><span>${glyphText('cycles')} Cycles ${this.cycleCount}</span>
              <span aria-hidden="true">·</span><span>${this.budgetPct === null ? `${glyphText('unknown')} Budget unknown` : `${glyphText('budget')} Budget ${this.budgetPct}%`}</span>
              <span aria-hidden="true">·</span><span>${glyphText('contradiction')} ${this.contradictions}</span>
            </summary>
            <div class="status-popover" role="region" aria-label="Full status">
              <s-status-rail></s-status-rail>
            </div>
          </details>
        </div>
        ${
          this.showContextRow
            ? html`<div class="context-row"><slot name="controls" @slotchange=${() => this.syncContextRow()}></slot></div>`
            : html`<slot name="controls" @slotchange=${() => this.syncContextRow()}></slot>`
        }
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
