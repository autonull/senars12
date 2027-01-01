import { css, html, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { BaseComponent } from '../../core/base-component';

@customElement('lazy-logic-workbench')
export class LazyLogicWorkbench extends BaseComponent {
  static override styles = css`
    :host { display: block; height: 100%; min-height: 0; }
    .placeholder { display: flex; align-items: center; justify-content: center; height: 100%; color: var(--colors-semantic-text-muted); font-size: var(--typography-scale-sm); }
    s-logic-workbench { display: block; height: 100%; min-height: 0; }
  `;

  @state() private loaded = false;

  override async connectedCallback() {
    super.connectedCallback();
    if (this.loaded) return;
    await import('./logic-workbench');
    this.loaded = true;
  }

  protected override render(): TemplateResult {
    return this.loaded
      ? html`<s-logic-workbench></s-logic-workbench>`
      : html`<div class="placeholder">Loading logic workbench…</div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lazy-logic-workbench': LazyLogicWorkbench;
  }
}
