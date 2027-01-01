/**
 * The keyboard-shortcuts help overlay (I5). One surface lists every global
 * shortcut the Workspace shell and palette handlers answer, grouped by scope, so
 * the palette's one-line footer can stay short and this stays authoritative.
 */

import { css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { defineSurface, SurfaceComponent } from '../../core/surface';
import type { Capability } from '../../core/capabilities';

interface ShortcutRow {
  readonly keys: string;
  readonly action: string;
}

const WORKSPACE: readonly ShortcutRow[] = [
  { keys: '/', action: 'Focus the composer' },
  { keys: '1–7', action: 'Switch aspect (neighborhood, content, provenance, origin, history, ambient, direct)' },
  { keys: 'a', action: 'Ask about the graph selection (2D renderer)' },
  { keys: '↑↓ ←→', action: 'Move workspace focus' },
];

const MODIFIERS: readonly ShortcutRow[] = [
  { keys: '⌘K / Ctrl+K', action: 'Open the command palette' },
  { keys: '⌘E / Ctrl+E', action: 'Export studio workspace' },
  { keys: '⌘I / Ctrl+I', action: 'Import studio workspace' },
  { keys: '⌘S / Ctrl+S', action: 'Save composition as preset' },
  { keys: 'Esc', action: 'Close the focused overlay' },
];

const rows = (data: readonly ShortcutRow[]) => html`
  <table>
    <tbody>
      ${data.map(
        (row) => html`<tr>
          <td><kbd>${row.keys}</kbd></td>
          <td>${row.action}</td>
        </tr>`
      )}
    </tbody>
  </table>
`;

@customElement('s-shortcuts')
export class ShortcutsView extends SurfaceComponent {
  static override styles = css`
    :host {
      display: block;
      overflow: auto;
    }
    :host([hidden]) {
      display: none;
    }
    .body {
      padding: var(--spacing-scale-3);
      display: flex;
      flex-direction: column;
      gap: var(--spacing-scale-3);
      color: var(--colors-semantic-text-primary);
      font-family: var(--typography-fontFamilies-ui);
      font-size: var(--typography-scale-sm);
    }
    h3 {
      margin: 0;
      font-size: var(--typography-scale-base);
      color: var(--colors-semantic-text-muted);
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    table {
      border-collapse: collapse;
      width: 100%;
    }
    td {
      padding: var(--spacing-scale-1) var(--spacing-scale-2);
      border-bottom: 1px solid var(--colors-semantic-border-subtle);
      vertical-align: top;
    }
    kbd {
      display: inline-block;
      padding: 1px 6px;
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: var(--borderRadius-scale-sm);
      background: var(--colors-semantic-bg-panel);
      font-family: var(--typography-fontFamilies-data, monospace);
      font-size: var(--typography-scale-sm);
      white-space: nowrap;
    }
  `;

  protected override renderBody() {
    return html`
      <div class="body">
        <h3>Workspace</h3>
        ${rows(WORKSPACE)}
        <h3>Modifiers & overlays</h3>
        ${rows(MODIFIERS)}
      </div>
    `;
  }

  protected override renderLoading() {
    return html`<div class="body">Loading shortcuts…</div>`;
  }
}

defineSurface(
  {
    id: 'shortcuts',
    title: 'Keyboard Shortcuts',
    group: 'overlay',
    a11y: { role: 'dialog' },
    capability: 'uiControl' as Capability,
    presentation: {
      window: {
        draggable: true,
        resizable: true,
        minimize: true,
        persist: false,
        defaultBounds: { anchor: 'top-right', y: 48, width: 420, height: 420 },
      },
    },
  },
  ShortcutsView
);

declare global {
  interface HTMLElementTagNameMap {
    's-shortcuts': ShortcutsView;
  }
}
