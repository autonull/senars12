import { css, html, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { BaseComponent } from '../../core/base-component';

@customElement('lazy-arcade-workbench')
export class LazyArcadeWorkbench extends BaseComponent {
  static override styles = css`
    :host { display: block; height: 100%; min-height: 0; }
    .placeholder { display: flex; align-items: center; justify-content: center; height: 100%; color: var(--colors-semantic-text-muted); font-size: var(--typography-scale-sm); }
    s-arcade-workbench { display: block; height: 100%; min-height: 0; }
  `;

  @state() private loaded = false;

  override async connectedCallback() {
    super.connectedCallback();
    if (this.loaded) return;
    await import('./arcade-workbench');
    this.loaded = true;
  }

  protected override render(): TemplateResult {
    return this.loaded
      ? html`<s-arcade-workbench></s-arcade-workbench>`
      : html`<div class="placeholder">Loading arcade workbench…</div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lazy-arcade-workbench': LazyArcadeWorkbench;
  }
}
