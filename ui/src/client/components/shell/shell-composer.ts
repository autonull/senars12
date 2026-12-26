import { html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { LightComponent } from './light-component';
import '../composer';

@customElement('s-shell-composer')
export class ShellComposer extends LightComponent {
  protected override render() {
    return html`
      <senars-composer placement="docked"></senars-composer>
      <!-- Floating composer opens on composer:open (agent positioning); the docked instance owns focus/prefill. -->
      <senars-composer placement="floating"></senars-composer>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    's-shell-composer': ShellComposer;
  }
}
