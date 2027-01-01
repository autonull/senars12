import { css, html, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import { dispatch } from '../core/intent-registry';
import './primitives/icon';
import {
  $layoutState,
  type LayoutAction,
  type LayoutSnapshot,
} from '../core/workspace-layout';

interface MenuItem {
  readonly action: LayoutAction;
  readonly id: string;
  readonly label: string;
  readonly docking?: boolean;
}

const ITEMS: readonly MenuItem[] = [
  { action: 'split-right', id: 'workspace.layout.split-right', label: 'Split right', docking: true },
  { action: 'split-down', id: 'workspace.layout.split-down', label: 'Split down', docking: true },
  { action: 'focus-prev', id: 'workspace.layout.focus-prev', label: 'Focus previous pane' },
  { action: 'focus-next', id: 'workspace.layout.focus-next', label: 'Focus next pane' },
  { action: 'reorder-left', id: 'workspace.layout.reorder-left', label: 'Move tab left', docking: true },
  { action: 'reorder-right', id: 'workspace.layout.reorder-right', label: 'Move tab right', docking: true },
  { action: 'tab-next', id: 'workspace.layout.tab', label: 'Move to next group', docking: true },
  { action: 'maximize', id: 'workspace.layout.maximize', label: 'Maximize / restore', docking: true },
  { action: 'float', id: 'workspace.layout.float', label: 'Float pane', docking: true },
  { action: 'dock', id: 'workspace.layout.dock', label: 'Dock pane', docking: true },
  { action: 'popout', id: 'workspace.layout.popout', label: 'Pop out pane', docking: true },
  { action: 'close', id: 'workspace.layout.close', label: 'Close pane' },
  { action: 'reopen', id: 'workspace.layout.reopen', label: 'Reopen closed pane' },
  { action: 'reset', id: 'workspace.layout.reset', label: 'Restore preset layout' },
];

@customElement('s-layout-menu')
export class LayoutMenu extends BaseComponent {
  static override styles = css`
    :host { display: inline-block; position: relative; }
    details { position: relative; }
    summary {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      list-style: none;
      cursor: pointer;
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: 6px;
      padding: 3px 8px;
      font-size: 12px;
      color: var(--colors-semantic-text-secondary);
      background: var(--colors-semantic-bg-base);
      white-space: nowrap;
    }
    summary::-webkit-details-marker { display: none; }
    summary:hover, summary:focus-visible { color: var(--colors-semantic-text-primary); }
    summary:focus-visible { outline: 2px solid var(--colors-semantic-focus-ring); outline-offset: 1px; }
    .menu {
      position: absolute;
      right: 0;
      top: calc(100% + 4px);
      z-index: 200;
      min-width: 220px;
      padding: 6px;
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: 8px;
      background: var(--colors-semantic-bg-panel-solid);
      box-shadow: var(--shadows-panel);
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .context {
      padding: 4px 8px 6px;
      font-size: 11px;
      color: var(--colors-semantic-text-muted);
      border-bottom: 1px solid var(--colors-semantic-border-subtle);
      margin-bottom: 4px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    button {
      text-align: left;
      font: inherit;
      font-size: 12px;
      padding: 5px 8px;
      border: none;
      border-radius: 5px;
      background: transparent;
      color: var(--colors-semantic-text-primary);
      cursor: pointer;
    }
    button:hover:not(:disabled), button:focus-visible:not(:disabled) {
      background: var(--colors-semantic-accent-primary-subtle);
    }
    button:focus-visible { outline: 2px solid var(--colors-semantic-focus-ring); outline-offset: -2px; }
    button:disabled { color: var(--colors-semantic-text-muted); cursor: not-allowed; }
  `;

  @state() private snapshot: LayoutSnapshot = $layoutState.get();

  override connectedCallback(): void {
    super.connectedCallback();
    this.watchWith($layoutState, (snapshot) => (this.snapshot = snapshot));
  }

  private run(item: MenuItem, event: Event): void {
    event.preventDefault();
    if (!this.snapshot.actions[item.action]?.available) return;
    dispatch(item.id);
    const details = this.renderRoot.querySelector('details');
    if (details) details.open = false;
  }

  protected override render(): TemplateResult {
    const snapshot = this.snapshot;
    const docked = snapshot.mode === 'dock' && snapshot.supportsDocking;
    const items = ITEMS.filter((item) => {
      if (item.docking && !docked) return false;
      if (item.action === 'float' && snapshot.floating) return false;
      if (item.action === 'dock' && !snapshot.floating) return false;
      return true;
    });
    return html`
      <details>
        <summary title="Layout actions and docking menu" aria-label="Layout menu"><s-icon name="fit" size="14"></s-icon><span>Layout</span></summary>
        <div class="menu" role="menu" aria-label="Layout actions">
          <div class="context">
            ${snapshot.activePaneTitle
              ? `Active: ${snapshot.activePaneTitle}`
              : snapshot.mode === 'tabs'
                ? 'Tabs layout'
                : 'No active pane'}
          </div>
          ${items.map((item) => {
            const gate = snapshot.actions[item.action];
            return html`
              <button
                type="button"
                role="menuitem"
                data-layout-action=${item.action}
                ?disabled=${!gate?.available}
                title=${gate?.available ? item.label : (gate?.reason ?? item.label)}
                @click=${(event: Event) => this.run(item, event)}
              >${item.label}</button>
            `;
          })}
        </div>
      </details>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    's-layout-menu': LayoutMenu;
  }
}
