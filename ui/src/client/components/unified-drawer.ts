import { css, html, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { Announcer } from '../core/announcer';
import { BaseComponent } from '../core/base-component';
import { matchCommands } from '../core/command-match';
import { dispatchCommand, paletteCommands } from '../core/commands';
import { DRAWER_SECTIONS, type DrawerSection, type DrawerTab, eventBus } from '../core/events';
import {
  nearestSheetSnap,
  SHEET_DEFAULT_FRACTION,
  sheetDragFraction,
  stepSheetSnap,
} from '../core/sheet-snap';
import { $urlState, copyPermalink } from '../core/store';
import './primitives/icon';
import './chat-history-panel';
import './components-panel';
import './knowledge-panel';
import './runs-panel';

export type { DrawerSection, DrawerTab };

const SECTION_META: readonly { id: DrawerSection; label: string; icon: string }[] = [
  { id: 'chat', label: 'Chat', icon: 'chat' },
  { id: 'knowledge', label: 'Knowledge', icon: 'notebook' },
  { id: 'agent', label: 'Agent', icon: 'play' },
  { id: 'operate', label: 'Operate', icon: 'settingsGear' },
];

const MIN_WIDTH = 320;
const MAX_WIDTH = 720;
const DEFAULT_WIDTH = 440;
const PIN_STORAGE_KEY = 'senars.drawer.pinned';

const readPinned = (): boolean => {
  try {
    return localStorage.getItem(PIN_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};

const writePinned = (pinned: boolean): void => {
  try {
    if (pinned) localStorage.setItem(PIN_STORAGE_KEY, 'true');
    else localStorage.removeItem(PIN_STORAGE_KEY);
  } catch {
    // Storage unavailable: pin stays session-local.
  }
};

/** Detached tools window URL: opens the same drawer section in a compact chat shell. */
export function toolsPopoutUrl(href: string, section: DrawerSection, tab?: DrawerTab): string {
  const url = new URL(href);
  const params = new URLSearchParams(url.hash.replace(/^#/, ''));
  params.set('drawer', section);
  params.set('shell', 'chat');
  if (tab) params.set('drawerTab', tab);
  else params.delete('drawerTab');
  url.hash = params.toString();
  return url.toString();
}

/** One drawer for every capability — replaces workspace navigation. */
@customElement('s-unified-drawer')
export class UnifiedDrawer extends BaseComponent {
  static override styles = css`
    :host {
      display: block;
      width: var(--drawer-width, min(440px, 100vw));
      max-width: 100vw;
      height: 100%;
      border-left: 1px solid var(--colors-semantic-border-subtle);
      background: var(--colors-semantic-bg-panel-solid);
      box-shadow: var(--shadows-panel);
      overflow: hidden;
      position: relative;
    }
    :host([hidden]) { display: none; }
    :host([data-side='left']) {
      border-left: none;
      border-right: 1px solid var(--colors-semantic-border-subtle);
    }
    .resize-handle {
      position: absolute; top: 0; bottom: 0; left: 0; width: 6px;
      cursor: col-resize; z-index: 2; touch-action: none;
    }
    :host([data-side='left']) .resize-handle { left: auto; right: 0; }
    .resize-handle:hover, .resize-handle:focus-visible {
      background: var(--colors-semantic-accent-primary-subtle);
      outline: none;
    }
    .shell { display: flex; height: 100%; min-height: 0; }
    .rail {
      flex: 0 0 92px; display: flex; flex-direction: column; gap: var(--spacing-scale-1);
      padding: var(--spacing-scale-3) var(--spacing-scale-2);
      border-right: 1px solid var(--colors-semantic-border-subtle);
      background: var(--colors-semantic-bg-panel);
    }
    .sheet-handle { display: none; }
    .rail button {
      display: flex; flex-direction: column; align-items: center; gap: 2px;
      min-height: 48px; padding: var(--spacing-scale-2);
      background: transparent; border: 1px solid transparent;
      border-radius: var(--borderRadius-component-button);
      color: var(--colors-semantic-text-secondary); cursor: pointer;
      font: inherit; font-size: var(--typography-scale-xs);
      transition: var(--transitions-fast);
    }
    .rail button:hover { color: var(--colors-semantic-text-primary); background: var(--colors-semantic-bg-panel-hover); }
    .rail button:focus-visible, .pane-header button:focus-visible {
      outline: 2px solid var(--colors-semantic-border-focus); outline-offset: 1px;
    }
    .rail button[aria-selected='true'] {
      color: var(--colors-semantic-accent-primary);
      background: var(--colors-semantic-accent-primary-subtle);
      border-color: var(--colors-semantic-accent-primary);
    }
    .rail .icon { font-size: var(--typography-scale-lg); line-height: 1; }
    .pane { flex: 1; min-width: 0; overflow-y: auto; display: flex; flex-direction: column; }
    .pane-header {
      display: flex; align-items: center; justify-content: space-between; gap: var(--spacing-scale-2);
      padding: var(--spacing-scale-3) var(--spacing-scale-4);
      border-bottom: 1px solid var(--colors-semantic-border-subtle);
    }
    .pane-header h2 { margin: 0; font-size: var(--typography-scale-base); }
    .pane-actions { display: flex; align-items: center; gap: var(--spacing-scale-1); }
    .pane-header button, .pane-header summary {
      background: transparent; border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: 999px; padding: 4px var(--spacing-scale-3); min-height: 28px;
      color: var(--colors-semantic-text-secondary); cursor: pointer; font: inherit;
      font-size: var(--typography-scale-xs); white-space: nowrap;
    }
    .pane-header button:hover, .pane-header summary:hover { color: var(--colors-semantic-text-primary); border-color: var(--colors-semantic-border-default); }
    .drawer-more { position: relative; }
    .drawer-more summary { list-style: none; display: inline-flex; align-items: center; }
    .drawer-more summary::-webkit-details-marker { display: none; }
    .drawer-more[open] summary { color: var(--colors-semantic-accent-primary); border-color: var(--colors-semantic-accent-primary); }
    .more-actions {
      position: absolute; right: 0; top: calc(100% + 4px); z-index: 3;
      display: flex; flex-direction: column; gap: 4px; padding: 4px;
      background: var(--colors-semantic-bg-panel-solid);
      border: 1px solid var(--colors-semantic-border-default);
      border-radius: var(--borderRadius-component-panel);
      box-shadow: var(--shadows-panel);
    }
    .more-actions button { justify-content: flex-start; }
    .pane-header button[aria-pressed='true'] {
      color: var(--colors-semantic-accent-primary);
      border-color: var(--colors-semantic-accent-primary);
      background: var(--colors-semantic-accent-primary-subtle);
    }
    .capability-index {
      display: flex; flex-direction: column; max-height: 46%;
      border-bottom: 1px solid var(--colors-semantic-border-subtle);
      background: var(--colors-semantic-bg-panel);
    }
    .capability-index input {
      margin: var(--spacing-scale-2) var(--spacing-scale-3);
      padding: var(--spacing-scale-2) var(--spacing-scale-3);
      background: var(--colors-semantic-bg-base);
      border: 1px solid var(--colors-semantic-border-default);
      border-radius: var(--borderRadius-component-button);
      color: var(--colors-semantic-text-primary); font: inherit;
      font-size: var(--typography-scale-sm);
    }
    .capability-index input:focus-visible { outline: 2px solid var(--colors-semantic-border-focus); outline-offset: 1px; }
    .capability-index ul {
      list-style: none; margin: 0; padding: 0 var(--spacing-scale-2) var(--spacing-scale-2);
      overflow-y: auto;
    }
    .capability-index .group {
      padding: var(--spacing-scale-2) var(--spacing-scale-2) var(--spacing-scale-1);
      font-size: var(--typography-scale-xs); text-transform: uppercase;
      letter-spacing: 0.05em; color: var(--colors-semantic-text-muted);
    }
    .capability-index button {
      display: block; width: 100%; text-align: left; min-height: 28px;
      padding: var(--spacing-scale-1) var(--spacing-scale-2);
      background: transparent; border: none; border-radius: 4px;
      color: var(--colors-semantic-text-primary); cursor: pointer; font: inherit;
      font-size: var(--typography-scale-sm);
    }
    .capability-index button[aria-selected='true'], .capability-index button:hover {
      background: var(--colors-semantic-bg-panel-hover);
      outline: 1px solid var(--colors-semantic-accent-primary);
    }
    .capability-index .empty {
      padding: var(--spacing-scale-3); color: var(--colors-semantic-text-muted);
      font-size: var(--typography-scale-sm);
    }
    .content { flex: 1; min-height: 0; }
    .content > * { display: block; }
    .content > [hidden] { display: none; }
    @media (max-width: 640px) {
      :host {
        width: 100vw; height: var(--sheet-height, 70vh); max-height: var(--sheet-height, 70vh);
        border-left: none; border-top: 1px solid var(--colors-semantic-border-subtle);
      }
      .resize-handle { display: none; }
      .sheet-handle {
        display: block; width: 36px; height: 4px; margin: 0 auto var(--spacing-scale-2);
        border-radius: 999px; background: var(--colors-semantic-border-default);
        touch-action: none; cursor: ns-resize;
      }
      .sheet-handle:focus-visible { outline: 2px solid var(--colors-semantic-accent-primary); }
      .rail { flex-basis: 76px; }
    }
  `;

  @state() private section: DrawerSection = 'chat';
  @state() private mounted = new Set<DrawerSection>(['chat']);
  @state() private indexOpen = false;
  @state() private query = '';
  @state() private active = 0;
  @state() private pinned = false;
  @state() private sheetFraction: number = SHEET_DEFAULT_FRACTION;
  #pendingTab?: DrawerTab;
  #opener: Element | null = null;

  override connectedCallback(): void {
    super.connectedCallback();
    this.pinned = readPinned();
    if (this.pinned) this.setAttribute('data-pinned', 'true');
    const initial = $urlState.get().drawer;
    if (initial && DRAWER_SECTIONS.includes(initial)) {
      this.open(initial, $urlState.get().drawerTab);
    }
  }

  open(section: DrawerSection = this.section, tab?: DrawerTab): void {
    if (this.hidden) this.#opener = document.activeElement;
    this.hidden = false;
    this.#pendingTab = tab;
    this.select(section);
    eventBus.emit('drawer:state', { section, tab });
    void this.updateComplete.then(() =>
      this.renderRoot.querySelector<HTMLButtonElement>('.rail button')?.focus()
    );
  }

  close(): void {
    if (this.pinned) return;
    this.hide();
  }

  private hide(): void {
    if (this.hidden) return;
    this.hidden = true;
    this.indexOpen = false;
    this.query = '';
    eventBus.emit('drawer:state', {});
    if (this.#opener?.isConnected && 'focus' in this.#opener) {
      (this.#opener as HTMLElement).focus();
    }
    this.#opener = null;
  }

  private togglePin = (): void => {
    this.pinned = !this.pinned;
    writePinned(this.pinned);
    if (this.pinned) this.setAttribute('data-pinned', 'true');
    else this.removeAttribute('data-pinned');
    Announcer.getInstance().announce(this.pinned ? 'Drawer pinned open' : 'Drawer unpinned');
  };

  private hideFromControl = (): void => {
    if (this.pinned) {
      this.pinned = false;
      writePinned(false);
      this.removeAttribute('data-pinned');
    }
    this.hide();
  };

  private onPopout = (): void => {
    const tab = $urlState.get().drawer === this.section ? $urlState.get().drawerTab : undefined;
    const url = toolsPopoutUrl(window.location.href, this.section, tab);
    const popup =
      typeof window.open === 'function'
        ? window.open(url, 'senars-tools', 'popup=yes,width=520,height=820')
        : null;
    Announcer.getInstance().announce(
      popup ? 'Opened tools in a separate window' : 'Pop-out blocked by the browser'
    );
  };

  private onSheetPointerDown = (event: PointerEvent): void => {
    event.preventDefault();
    const startY = event.clientY;
    const startFraction = this.sheetFraction;
    const viewportHeight = window.innerHeight || 1;
    const onMove = (move: PointerEvent) => {
      this.setSheetFraction(
        sheetDragFraction(startFraction, move.clientY - startY, viewportHeight)
      );
    };
    const onEnd = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      this.setSheetFraction(nearestSheetSnap(this.sheetFraction));
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
  };

  private onSheetKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    this.setSheetFraction(stepSheetSnap(this.sheetFraction, event.key === 'ArrowUp' ? 1 : -1));
  };

  private setSheetFraction(fraction: number): void {
    this.sheetFraction = fraction;
    this.style.setProperty('--sheet-height', `${Math.round(fraction * 100)}vh`);
  }

  private select(section: DrawerSection): void {
    this.section = section;
    this.mounted = new Set([...this.mounted, section]);
    void this.updateComplete.then(() => {
      const root = this.renderRoot;
      const activate = (selector: string, fn: (el: HTMLElement) => void) => {
        const el = root.querySelector<HTMLElement>(selector);
        if (el) fn(el);
      };
      if (section === 'knowledge') {
        activate('s-knowledge-panel', (el) => (el as unknown as { show(): void }).show?.());
      }
      if (section === 'agent') {
        const tab = this.#pendingTab ?? 'runs';
        this.#pendingTab = undefined;
        activate('s-runs-panel', (el) =>
          (el as unknown as { show(tab: DrawerTab): void }).show?.(tab)
        );
        eventBus.emit('drawer:state', { section, tab });
      }
      if (section === 'operate') {
        activate('s-components-panel', (el) => (el as unknown as { show(): void }).show?.());
      }
    });
  }

  private commands() {
    return matchCommands(paletteCommands(), this.query);
  }

  private runCommand(id: string): void {
    dispatchCommand(id);
    this.indexOpen = false;
    this.query = '';
    this.active = 0;
  }

  private onIndexKey = (event: KeyboardEvent): void => {
    const rows = this.commands();
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.active = Math.min(this.active + 1, rows.length - 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.active = Math.max(this.active - 1, 0);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const row = rows[this.active];
      if (row) this.runCommand(row.id);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.indexOpen = false;
      this.query = '';
    }
  };

  private onRailKey = (event: KeyboardEvent): void => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const index = SECTIONS_IDS.indexOf(this.section);
    const delta = event.key === 'ArrowDown' ? 1 : -1;
    const next = SECTIONS_IDS[(index + delta + SECTIONS_IDS.length) % SECTIONS_IDS.length];
    if (next) {
      this.select(next);
      this.renderRoot
        .querySelectorAll<HTMLButtonElement>('.rail button')
        [SECTIONS_IDS.indexOf(next)]?.focus();
    }
  };

  private onCopyLink = async (): Promise<void> => {
    const copied = await copyPermalink();
    Announcer.getInstance().announce(
      copied ? 'Link to current focus and view copied' : 'Copy link unavailable in this browser'
    );
  };

  private onResizeStart = (event: PointerEvent): void => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = this.getBoundingClientRect().width;
    const left = this.getAttribute('data-side') === 'left';
    const onMove = (move: PointerEvent) => {
      const delta = left ? move.clientX - startX : startX - move.clientX;
      const width = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, startWidth + delta));
      this.style.setProperty('--drawer-width', `${width}px`);
    };
    const onEnd = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
  };

  private onResizeReset = (): void => {
    this.style.removeProperty('--drawer-width');
  };

  private renderIndex(): TemplateResult {
    const rows = this.commands();
    const groups = new Map<string, { id: string; title: string; index: number }[]>();
    rows.forEach((row, index) => {
      const list = groups.get(row.group) ?? [];
      list.push({ id: row.id, title: row.title, index });
      groups.set(row.group, list);
    });
    return html`
      <div class="capability-index" role="region" aria-label="Capability index">
        <input type="search" role="combobox" aria-expanded="true" aria-controls="capability-results"
          placeholder="Search capabilities…" aria-label="Search capabilities"
          .value=${this.query}
          @input=${(e: Event) => {
            this.query = (e.target as HTMLInputElement).value;
            this.active = 0;
          }}
          @keydown=${this.onIndexKey}
        />
        ${
          rows.length > 0
            ? html`<ul id="capability-results" role="listbox" aria-label="Capabilities">
                ${[...groups].map(
                  ([group, entries]) => html`
                    <li class="group" role="presentation">${group}</li>
                    ${entries.map(
                      (entry) => html`<li role="presentation">
                        <button role="option" data-id=${entry.id}
                          aria-selected=${String(entry.index === this.active)}
                          @mousemove=${() => (this.active = entry.index)}
                          @click=${() => this.runCommand(entry.id)}>${entry.title}</button>
                      </li>`
                    )}
                  `
                )}
              </ul>`
            : html`<p class="empty">No matching capabilities</p>`
        }
      </div>
    `;
  }

  protected override render(): TemplateResult {
    const active = SECTION_META.find((s) => s.id === this.section) ?? SECTION_META[0]!;
    return html`
      <div class="resize-handle" role="separator" aria-orientation="vertical"
        aria-label="Resize tools drawer" tabindex="0"
        @pointerdown=${this.onResizeStart} @dblclick=${this.onResizeReset}
        @keydown=${(e: KeyboardEvent) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            const sign = this.getAttribute('data-side') === 'left' ? -1 : 1;
            const delta = (e.key === 'ArrowLeft' ? 24 : -24) * sign;
            const width = Math.min(
              MAX_WIDTH,
              Math.max(MIN_WIDTH, this.getBoundingClientRect().width - delta)
            );
            this.style.setProperty('--drawer-width', `${width}px`);
          }
        }}
      ></div>
      <div class="shell">
        <div class="rail" role="tablist" aria-label="Tools" @keydown=${this.onRailKey}>
          <div class="sheet-handle" role="separator" aria-orientation="horizontal"
            aria-label="Resize tools sheet" tabindex="0"
            @pointerdown=${this.onSheetPointerDown} @keydown=${this.onSheetKeyDown}></div>
          ${SECTION_META.map(
            (section) => html`<button
              role="tab"
              data-section=${section.id}
              aria-selected=${String(section.id === this.section)}
              title=${section.label}
              @click=${() => this.select(section.id)}
            ><s-icon name=${section.icon} size="16" aria-hidden="true"></s-icon>${section.label}</button>`
          )}
        </div>
        <div class="pane">
          <div class="pane-header">
            <h2>${active.label}</h2>
            <div class="pane-actions">
              <button data-action="drawer-index" aria-pressed=${String(this.indexOpen)}
                title="Search all capabilities" @click=${() => {
                  this.indexOpen = !this.indexOpen;
                  if (this.indexOpen) {
                    void this.updateComplete.then(() =>
                      this.renderRoot
                        .querySelector<HTMLInputElement>('.capability-index input')
                        ?.focus()
                    );
                  }
                }}>Index</button>
              <button data-action="drawer-copy-link" title="Copy link to this focus and view"
                @click=${this.onCopyLink}>Copy link</button>
              <details class="drawer-more">
                <summary title="More drawer actions">More</summary>
                <div class="more-actions">
                  <button data-action="drawer-pin" aria-pressed=${String(this.pinned)}
                    title="Pin drawer open" @click=${this.togglePin}>${this.pinned ? 'Pinned' : 'Pin'}</button>
                  <button data-action="drawer-popout" title="Open tools in a separate window"
                    @click=${this.onPopout}>Pop out</button>
                </div>
              </details>
              <button data-action="drawer-close" @click=${this.hideFromControl}>Close · Esc</button>
            </div>
          </div>
          ${this.indexOpen ? this.renderIndex() : ''}
          <div class="content">
            ${this.mounted.has('chat') ? html`<chat-history-panel ?hidden=${this.section !== 'chat'}></chat-history-panel>` : ''}
            ${this.mounted.has('knowledge') ? html`<s-knowledge-panel ?hidden=${this.section !== 'knowledge'}></s-knowledge-panel>` : ''}
            ${this.mounted.has('agent') ? html`<s-runs-panel ?hidden=${this.section !== 'agent'}></s-runs-panel>` : ''}
            ${this.mounted.has('operate') ? html`<s-components-panel ?hidden=${this.section !== 'operate'}></s-components-panel>` : ''}
          </div>
        </div>
      </div>
    `;
  }
}

const SECTIONS_IDS = DRAWER_SECTIONS;

declare global {
  interface HTMLElementTagNameMap {
    's-unified-drawer': UnifiedDrawer;
  }
}
