import { css, html, nothing, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';

@customElement('lazy-spacegraph-viewport')
export class LazySpaceGraphViewport extends BaseComponent {
  static override styles = css`
    :host { display: block; width: 100%; height: 100%; }
    .placeholder { display: flex; align-items: center; justify-content: center; height: 100%; color: var(--colors-semantic-text-muted); font-size: var(--typography-scale-sm); }
  `;

  @property({ attribute: false }) filter?: { mode?: string; layer?: string; shape?: string };
  @property() mode?: string;
  @property({ type: String, attribute: 'view-id' }) viewId?: string;

  @state() private loaded = false;

  override async connectedCallback() {
    super.connectedCallback();
    if (!this.loaded) {
      // @vite-chunkName: spacegraph-viewport
      await import('./spacegraph-viewport');
      this.loaded = true;
    }
  }

  protected override render(): TemplateResult {
    if (!this.loaded) {
      return html`<div class="placeholder">Loading 3D graph…</div>`;
    }
    return html`<spacegraph-viewport style="width:100%;height:100%" .filter=${this.filter} .mode=${this.mode} .viewId=${this.viewId}></spacegraph-viewport>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lazy-spacegraph-viewport': LazySpaceGraphViewport;
  }
}
