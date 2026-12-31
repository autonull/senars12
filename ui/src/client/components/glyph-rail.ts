/**
 * Glyph rail (TODO34 P1, revised) — a slim 44px toggle rail: one button
 * showing the active lens glyph opens a popup card with labeled lens options
 * plus inspect/compose actions. Progressive disclosure: the controls occupy
 * zero canvas space until summoned, and the column is activity-bar slim.
 * Lens selection drives both the global lens and the mission graph scope.
 */
import { css, html, nothing, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import { eventBus } from '../core/events';
import { $activeLens } from '../core/store';
import { getViewScope, type ViewScope } from '../core/view-scope';
import { glyphFor } from '../utils/glyph-registry';

const hueVar = (token: string): string => `var(--${token.replace(/\./g, '-')})`;

const LENSES = ['belief', 'goal', 'contradiction'] as const;

@customElement('s-glyph-rail')
export class GlyphRail extends BaseComponent {
  static override styles = css`
    :host {
      display: block; position: relative; height: 100%; box-sizing: border-box;
      background: var(--colors-semantic-bg-panel);
      border-right: 1px solid var(--colors-semantic-border-subtle);
      padding: var(--spacing-scale-1);
    }
    .toggle {
      display: flex; align-items: center; justify-content: center;
      width: 100%; height: 36px; font-size: var(--typography-scale-lg); line-height: 1;
      background: none; border: 1px solid transparent; border-radius: var(--borderRadius-component-panel);
      color: var(--colors-semantic-text-secondary); cursor: pointer;
    }
    .toggle:hover { color: var(--colors-semantic-text-primary); }
    .toggle:focus-visible { outline: 2px solid var(--colors-semantic-focus-ring); outline-offset: 1px; }
    .toggle[aria-expanded='true'] {
      border-color: var(--rail-hue, var(--colors-semantic-border-default));
      background: var(--colors-semantic-bg-panel-hover);
      color: var(--rail-hue, var(--colors-semantic-text-primary));
    }
    .popup {
      position: absolute; left: calc(100% + var(--spacing-scale-2)); top: var(--spacing-scale-1);
      z-index: var(--zIndex-layers-popover); min-width: 168px;
      display: flex; flex-direction: column; gap: var(--spacing-scale-1);
      padding: var(--spacing-scale-2);
      background: var(--colors-semantic-bg-panel-solid);
      border: 1px solid var(--colors-semantic-border-default);
      border-radius: var(--borderRadius-component-panel);
      box-shadow: var(--shadows-panel);
    }
    .opt {
      display: flex; align-items: center; gap: var(--spacing-scale-2);
      padding: var(--spacing-scale-1) var(--spacing-scale-2);
      background: none; border: none; border-left: 2px solid transparent;
      border-radius: var(--borderRadius-component-input);
      color: var(--colors-semantic-text-primary); cursor: pointer; font: inherit;
      font-size: var(--typography-scale-sm); text-align: left;
    }
    .opt:hover { background: var(--colors-semantic-bg-panel-hover); }
    .opt:focus-visible { outline: 2px solid var(--colors-semantic-focus-ring); outline-offset: -2px; }
    .opt[aria-checked='true'] {
      border-left-color: var(--rail-hue, var(--colors-semantic-border-default));
      background: var(--colors-semantic-bg-panel-hover);
      font-weight: var(--typography-fontWeights-semibold);
    }
    .opt .glyph { font-size: var(--typography-scale-base); line-height: 1; }
    .sep { height: 1px; background: var(--colors-semantic-border-subtle); margin: var(--spacing-scale-1) 0; }
  `;

  @state() private open = false;
  private scope?: ViewScope;

  override connectedCallback(): void {
    super.connectedCallback();
    this.scope = getViewScope('mission-graph');
    this.watch(this.scope.lens);
    this.watch($activeLens);
    document.addEventListener('click', this.onDocumentClick, true);
    document.addEventListener('keydown', this.onDocumentKey);
  }

  override disconnectedCallback(): void {
    document.removeEventListener('click', this.onDocumentClick, true);
    document.removeEventListener('keydown', this.onDocumentKey);
    super.disconnectedCallback();
  }

  private onDocumentClick = (e: Event): void => {
    if (this.open && !e.composedPath().includes(this)) this.open = false;
  };

  private onDocumentKey = (e: KeyboardEvent): void => {
    if (this.open && e.key === 'Escape') this.open = false;
  };

  private get activeLens(): string {
    return this.scope?.lens.get() ?? $activeLens.get();
  }

  private selectLens(id: (typeof LENSES)[number]): void {
    $activeLens.set(id);
    this.scope?.lens.set(id);
    this.open = false;
  }

  private lensOption(id: (typeof LENSES)[number]): TemplateResult {
    const meta = glyphFor(id);
    if (!meta) return html``;
    return html`<button type="button" role="radio" aria-checked=${this.activeLens === id} data-lens=${id}
      class="opt" style="--rail-hue:${hueVar(meta.hue)}" @click=${() => this.selectLens(id)}>
      <span class="glyph" style="color:${hueVar(meta.hue)}" aria-hidden="true">${meta.glyph}</span><span>${meta.label}</span>
    </button>`;
  }

  private actionOption(id: string, run: () => void): TemplateResult {
    const meta = glyphFor(id);
    if (!meta) return html``;
    return html`<button type="button" class="opt" style="--rail-hue:${hueVar(meta.hue)}" @click=${() => {
      this.open = false;
      run();
    }}>
      <span class="glyph" style="color:${hueVar(meta.hue)}" aria-hidden="true">${meta.glyph}</span><span>${meta.label}</span>
    </button>`;
  }

  protected override render(): TemplateResult {
    const activeMeta = glyphFor(this.activeLens);
    return html`
      <button type="button" class="toggle" data-rail-toggle aria-haspopup="dialog" aria-expanded=${this.open}
        aria-label="Lens and actions" title="Lens and actions"
        style="--rail-hue:${activeMeta ? hueVar(activeMeta.hue) : ''}"
        @click=${() => (this.open = !this.open)}>
        <span aria-hidden="true">${activeMeta?.glyph ?? ''}</span>
      </button>
      ${
        this.open
          ? html`<div class="popup" role="dialog" aria-label="Lens and actions">
              <div role="radiogroup" aria-label="Lens">
                ${LENSES.map((lens) => this.lensOption(lens))}
              </div>
              <span class="sep" aria-hidden="true"></span>
              ${this.actionOption('inspect', () => eventBus.emit('drawer:open', { section: 'knowledge' }))}
              ${this.actionOption('compose', () => eventBus.emit('composer:focus', {}))}
            </div>`
          : nothing
      }
    `;
  }
}
