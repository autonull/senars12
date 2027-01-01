import { css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import { $unreadByPane, markPaneRead } from '../core/unread';
import { eventBus } from '../core/events';
import './primitives/badge';

/** Visible markers for outcomes whose owning pane is currently hidden. */
@customElement('s-outcome-markers')
export class OutcomeMarkers extends BaseComponent {
  static override styles = css`
    :host { display: inline-flex; }
    .markers { display: inline-flex; align-items: center; gap: var(--spacing-scale-1); }
    button {
      background: transparent;
      border: none;
      padding: 0;
      min-height: 28px;
      cursor: pointer;
      font: inherit;
      color: inherit;
    }
    button:focus-visible {
      outline: 2px solid var(--colors-semantic-focus-ring);
      outline-offset: 2px;
    }
  `;

  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($unreadByPane);
  }

  protected override render() {
    const unread = Object.entries($unreadByPane.get());
    if (unread.length === 0) return html``;
    return html`
      <span class="markers" role="status" aria-label="Unread pane outcomes">
        ${unread.map(
          ([pane, count]) => html`
            <button
              type="button"
              data-action="unread-pane"
              data-pane=${pane}
              title=${`${count} unread outcome${count === 1 ? '' : 's'} in ${pane}`}
              @click=${() => {
                markPaneRead(pane);
                const surface =
                  pane === 'knowledge'
                    ? 'knowledge-claims'
                    : pane === 'console'
                      ? 'console-surface'
                      : pane === 'notebook'
                        ? 'notebook-surface'
                        : '';
                if (surface) eventBus.emit('workspace:focus-surface', { surface });
              }}
            >
              <s-badge variant="count">${pane} · ${count}</s-badge>
            </button>
          `
        )}
      </span>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    's-outcome-markers': OutcomeMarkers;
  }
}
