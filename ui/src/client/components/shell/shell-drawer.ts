import { html } from 'lit';
import { customElement } from 'lit/decorators.js';
import type { DrawerSection, DrawerTab } from '../../core/events';
import { $shell, $urlState } from '../../core/index';
import { LightComponent } from './light-component';
import '../unified-drawer';

interface DrawerHandle extends HTMLElement {
  open(section?: DrawerSection, tab?: DrawerTab): void;
  close(): void;
}

@customElement('s-shell-drawer')
export class ShellDrawer extends LightComponent {
  #wasOpen: boolean | null = null;

  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($shell);
    this.watchWith($shell, () => this.syncOpen());
  }

  private syncOpen(): void {
    const want = $shell.get().drawerOpen;
    if (this.#wasOpen === want) return;
    const previous = this.#wasOpen;
    this.#wasOpen = want;
    void this.updateComplete.then(() => {
      const drawer = this.querySelector('s-unified-drawer') as DrawerHandle | null;
      if (!drawer) return;
      if (want) drawer.open($urlState.get().drawer ?? 'chat', $urlState.get().drawerTab);
      else if (previous === true) drawer.close();
    });
  }

  protected override render() {
    return html`<s-unified-drawer hidden data-side=${$shell.get().drawerSide}></s-unified-drawer>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    's-shell-drawer': ShellDrawer;
  }
}
