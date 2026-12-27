import { html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { $panels, $shell } from '../../core/index';
import { panelKindsWhere } from '../../core/panel-defs';
import { LightComponent } from './light-component';
import '../panel-dock';

const DOCK_PANELS = panelKindsWhere(() => true);

@customElement('s-shell-panels')
export class ShellPanels extends LightComponent {
  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($shell);
    this.watch($panels);
  }

  protected override render() {
    if (!$shell.get().panels) return html``;
    const panels = $panels.get();
    const anyOpen = DOCK_PANELS.some((id) => panels.get(id)?.open);
    if (!anyOpen) return html``;
    return html`<div class="panel-right panel-dock"><panel-dock></panel-dock></div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    's-shell-panels': ShellPanels;
  }
}
