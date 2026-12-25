import { css, html, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import { eventBus } from '../core/events';
import { $workspace } from '../core/store';
import { WORKSPACES, workspaceForApp, workspaceHref, type WorkspaceId } from '../core/workspaces';

const appIdFromPath = (path: string): string | undefined =>
  /^\/apps\/([^/]+)/.exec(path)?.[1];

@customElement('s-workspace-switcher')
export class WorkspaceSwitcher extends BaseComponent {
  static override styles = css`
    :host { display: inline-flex; }
    .tabs {
      display: flex; flex-wrap: wrap; gap: var(--spacing-scale-1, 4px);
      padding: 2px; border-radius: 999px;
      background: var(--colors-semantic-bg-subtle, #1b1f2a);
      border: 1px solid var(--colors-semantic-border-subtle, #2b3140);
    }
    a {
      display: inline-flex; align-items: center; gap: 4px;
      padding: 3px var(--spacing-scale-3, 10px); border-radius: 999px;
      font-family: var(--typography-fontFamilies-ui, sans-serif);
      font-size: var(--typography-scale-xs, 11px);
      color: var(--colors-semantic-text-secondary, #9aa3b2);
      text-decoration: none; white-space: nowrap;
      transition: var(--transitions-fast, 120ms);
    }
    a:hover { color: var(--colors-semantic-text-primary, #e6eaf2); }
    a[aria-selected='true'] {
      color: var(--colors-semantic-bg-base, #12141a);
      background: var(--colors-semantic-accent-cyan, #5ad4e6);
      font-weight: 600;
    }
    a:focus-visible { outline: 2px solid var(--colors-semantic-accent-cyan, #5ad4e6); outline-offset: 2px; }
  `;

  @property({ attribute: 'app-id' }) appId?: string;

  private get currentApp(): string | undefined {
    return this.appId ?? appIdFromPath(globalThis.location?.pathname ?? '');
  }

  private get active(): WorkspaceId {
    return workspaceForApp(this.currentApp);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    $workspace.set(this.active);
    globalThis.addEventListener?.('keydown', this.onGlobalKey);
  }

  override disconnectedCallback(): void {
    globalThis.removeEventListener?.('keydown', this.onGlobalKey);
    super.disconnectedCallback();
  }

  private onGlobalKey = (event: KeyboardEvent): void => {
    if (!event.altKey || event.ctrlKey || event.metaKey) return;
    const index = Number(event.key) - 1;
    const target = WORKSPACES[index];
    if (!target) return;
    event.preventDefault();
    this.navigate(target.id);
  };

  private navigate(id: WorkspaceId): void {
    $workspace.set(id);
    const href = workspaceHref(id, this.currentApp);
    eventBus.emit('workspace:change', { workspace: id });
    if (globalThis.location?.pathname !== new URL(href, globalThis.location?.origin || 'http://localhost').pathname) {
      globalThis.location.assign(href);
    }
  }

  private onTabKey = (event: KeyboardEvent): void => {
    const delta = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!delta) return;
    const index = WORKSPACES.findIndex((w) => w.id === this.active);
    const next = WORKSPACES[(index + delta + WORKSPACES.length) % WORKSPACES.length];
    if (!next) return;
    event.preventDefault();
    const tabs = this.shadowRoot?.querySelectorAll<HTMLAnchorElement>('a[role="tab"]');
    tabs?.[WORKSPACES.indexOf(next)]?.focus();
  };

  protected override render(): TemplateResult {
    const active = this.active;
    return html`
      <div class="tabs" role="tablist" aria-label="Workspaces" @keydown=${this.onTabKey}>
        ${WORKSPACES.map(
          (workspace, index) => html`<a
            role="tab"
            href=${workspaceHref(workspace.id, this.currentApp)}
            aria-selected=${String(workspace.id === active)}
            title=${`${workspace.label} (Alt+${index + 1})`}
            @click=${(event: MouseEvent) => {
              if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
              event.preventDefault();
              this.navigate(workspace.id);
            }}
          >${workspace.label}</a>`
        )}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    's-workspace-switcher': WorkspaceSwitcher;
  }
}
