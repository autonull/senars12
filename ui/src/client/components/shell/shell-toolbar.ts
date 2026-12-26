import { html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { $activeRenderer, $shell } from '../../core/index';
import { LightComponent } from './light-component';
import '../graph-toolbar';

@customElement('s-shell-toolbar')
export class ShellToolbar extends LightComponent {
  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($shell);
    this.watch($activeRenderer);
  }

  protected override render() {
    const shell = $shell.get();
    const renderer = $activeRenderer.get();
    if (renderer === 'notebook' || shell.toolbar === 'never') return html``;
    const visible = shell.toolbar === 'always' || renderer !== 'graph-3d';
    if (!visible) return html``;
    return html`<div class="toolbar-area"><graph-toolbar></graph-toolbar></div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    's-shell-toolbar': ShellToolbar;
  }
}
