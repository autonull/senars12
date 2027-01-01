import { css, html, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { BaseComponent } from '../../core/base-component';

@customElement('lazy-oracle-inspector')
export class LazyOracleInspector extends BaseComponent {
  static override styles = css`
    :host { display: block; height: 100%; min-height: 0; }
    .placeholder { display: flex; align-items: center; justify-content: center; height: 100%; color: var(--colors-semantic-text-muted); font-size: var(--typography-scale-sm); }
    s-oracle-inspector { display: block; height: 100%; min-height: 0; }
  `;

  @state() private loaded = false;

  override async connectedCallback() {
    super.connectedCallback();
    if (this.loaded) return;
    await import('./oracle-inspector');
    this.loaded = true;
  }

  protected override render(): TemplateResult {
    return this.loaded
      ? html`<s-oracle-inspector></s-oracle-inspector>`
      : html`<div class="placeholder">Loading oracle inspector…</div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lazy-oracle-inspector': LazyOracleInspector;
  }
}
