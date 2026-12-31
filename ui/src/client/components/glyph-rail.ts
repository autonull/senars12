/**
 * Glyph rail (TODO34 P1) — the mission-control left rail: jump-to-kind lens
 * buttons plus inspect/compose actions. Glyph, hue and label always travel
 * together (registry-driven); lens buttons reflect $activeLens.
 */
import { css, html, type TemplateResult } from 'lit';
import { customElement } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import { eventBus } from '../core/events';
import { $activeLens } from '../core/store';
import { glyphFor } from '../utils/glyph-registry';

const hueVar = (token: string): string => `var(--${token.replace(/\./g, '-')})`;

const LENSES = ['belief', 'goal', 'contradiction'] as const;

@customElement('s-glyph-rail')
export class GlyphRail extends BaseComponent {
  static override styles = css`
    :host {
      display: flex; flex-direction: column; align-items: stretch; gap: var(--spacing-scale-1);
      padding: var(--spacing-scale-2); height: 100%; box-sizing: border-box;
      background: var(--colors-semantic-bg-panel);
      border-right: 1px solid var(--colors-semantic-border-subtle);
    }
    button {
      display: flex; flex-direction: column; align-items: center; gap: 2px;
      padding: var(--spacing-scale-2) 0; min-height: 44px;
      background: none; border: 1px solid transparent; border-radius: var(--borderRadius-component-panel);
      color: var(--colors-semantic-text-secondary); cursor: pointer; font: inherit;
    }
    button .glyph { font-size: var(--typography-scale-lg); line-height: 1; }
    button .label { font-size: var(--typography-scale-xs); letter-spacing: var(--typography-letterSpacing-label); }
    button:hover { color: var(--colors-semantic-text-primary); }
    button:focus-visible { outline: 2px solid var(--colors-semantic-focus-ring); outline-offset: 1px; }
    button[aria-pressed='true'] {
      color: var(--rail-hue, var(--colors-semantic-text-primary));
      border-color: var(--rail-hue, var(--colors-semantic-border-default));
      background: var(--colors-semantic-bg-panel-hover);
    }
    .sep { height: 1px; background: var(--colors-semantic-border-subtle); margin: var(--spacing-scale-1) 0; }
  `;

  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($activeLens);
  }

  private lensButton(id: (typeof LENSES)[number]): TemplateResult {
    const meta = glyphFor(id);
    if (!meta) return html``;
    return html`<button type="button" aria-pressed=${$activeLens.get() === id}
      style="--rail-hue:${hueVar(meta.hue)}" title="${meta.label} lens"
      @click=${() => $activeLens.set(id)}>
      <span class="glyph" aria-hidden="true">${meta.glyph}</span><span class="label">${meta.label}</span>
    </button>`;
  }

  private actionButton(id: string, run: () => void): TemplateResult {
    const meta = glyphFor(id);
    if (!meta) return html``;
    return html`<button type="button" style="--rail-hue:${hueVar(meta.hue)}" title="${meta.label}" @click=${run}>
      <span class="glyph" aria-hidden="true">${meta.glyph}</span><span class="label">${meta.label}</span>
    </button>`;
  }

  protected override render(): TemplateResult {
    return html`
      ${LENSES.map((lens) => this.lensButton(lens))}
      <span class="sep" aria-hidden="true"></span>
      ${this.actionButton('inspect', () => eventBus.emit('drawer:open', { section: 'knowledge' }))}
      ${this.actionButton('compose', () => eventBus.emit('composer:focus', {}))}
    `;
  }
}
