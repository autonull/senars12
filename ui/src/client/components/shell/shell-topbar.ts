import { html } from 'lit';
import { customElement } from 'lit/decorators.js';
import type { DrawerSection } from '../../core/events';
import { $shell, $urlState, eventBus } from '../../core/index';
import { LightComponent } from './light-component';
import '../work-status';

const WORKSPACE_TABS: readonly { section: DrawerSection; label: string }[] = [
  { section: 'chat', label: 'Work' },
  { section: 'knowledge', label: 'Knowledge' },
  { section: 'agent', label: 'Agent' },
  { section: 'operate', label: 'Operate' },
];

@customElement('s-shell-topbar')
export class ShellTopbar extends LightComponent {
  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($shell);
    this.watch($urlState);
    globalThis.addEventListener?.('keydown', this.onGlobalKey);
  }

  override disconnectedCallback(): void {
    globalThis.removeEventListener?.('keydown', this.onGlobalKey);
    super.disconnectedCallback();
  }

  private open(section: DrawerSection): void {
    eventBus.emit('drawer:open', { section });
  }

  private readonly onGlobalKey = (event: KeyboardEvent): void => {
    if (!event.altKey || event.ctrlKey || event.metaKey || !$shell.get().workspaceTabs) return;
    const tab = WORKSPACE_TABS[Number(event.key) - 1];
    if (!tab) return;
    event.preventDefault();
    this.open(tab.section);
  };

  private onTabKey = (event: KeyboardEvent): void => {
    const delta = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!delta) return;
    const active = $urlState.get().drawer;
    const index = Math.max(
      0,
      WORKSPACE_TABS.findIndex((tab) => tab.section === active)
    );
    const next = WORKSPACE_TABS[(index + delta + WORKSPACE_TABS.length) % WORKSPACE_TABS.length];
    if (!next) return;
    event.preventDefault();
    this.querySelectorAll<HTMLButtonElement>('.shell-tab')[WORKSPACE_TABS.indexOf(next)]?.focus();
  };

  protected override render() {
    const shell = $shell.get();
    if (shell.topbar === 'hidden') return html``;
    const active = $urlState.get().drawer;
    return html`
      <div class="workspace-bar" data-topbar=${shell.topbar}>
        ${shell.topbar === 'full' ? html`<span class="wordmark">SeNARS</span>` : ''}
        ${
          shell.workspaceTabs
            ? html`
          <div class="shell-tabs" role="tablist" aria-label="Workspaces" @keydown=${this.onTabKey}>
            ${WORKSPACE_TABS.map(
              (tab, index) => html`<button
                class="shell-tab"
                role="tab"
                data-workspace=${tab.section}
                aria-selected=${String(active === tab.section)}
                title=${`${tab.label} (Alt+${index + 1})`}
                @click=${() => this.open(tab.section)}
              >${tab.label}</button>`
            )}
          </div>`
            : ''
        }
        <s-work-status></s-work-status>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    's-shell-topbar': ShellTopbar;
  }
}
