import { html, type TemplateResult } from 'lit';
import { lassoPathData, type PeekLens, type Point } from './graph-peek';

export interface GraphContextMenuState {
  readonly x: number;
  readonly y: number;
  readonly nodeId: string;
  readonly blockRef?: string;
}

export interface GraphPopoverState {
  readonly x: number;
  readonly y: number;
  readonly ref?: string;
  readonly link?: string;
}

export interface GraphContextMenuHandlers {
  readonly onFocus: () => void;
  readonly onOpenBlock: () => void;
  readonly onPin: () => void;
  readonly onHide: () => void;
  readonly onCopy: () => void;
}

export function renderGraphWarnings(
  meta: { readonly truncated?: boolean; readonly totalHidden?: number } | undefined,
  channelsWarning: string | null
): TemplateResult | string {
  if (!meta?.truncated && !channelsWarning) return '';
  return html`
    ${
      meta?.truncated
        ? html`<div class="warning">▼ ${meta.totalHidden} lower-priority concepts hidden</div>`
        : ''
    }
    ${channelsWarning ? html`<div class="warning">${channelsWarning}</div>` : ''}
  `;
}

export function renderPeekLens(peek: PeekLens | null): TemplateResult | string {
  if (!peek) return '';
  return html`<div
    class="peek-lens"
    style="left:${peek.x}px;top:${peek.y}px;width:${peek.radius * 2}px;height:${peek.radius * 2}px"
    role="img"
    aria-label="Hover magnifier"
  >
    ${peek.items.map(
      (node) =>
        html`<div
          class="peek-item"
          data-contradiction=${String(Boolean(node.contradiction))}
          style="left:${node.px - (peek.x - peek.radius)}px;top:${node.py - (peek.y - peek.radius)}px;width:${node.pw}px;height:${node.ph}px"
        >
          ${node.label}
        </div>`
    )}
  </div>`;
}

export function renderLasso(path: readonly Point[]): TemplateResult | string {
  return path.length > 1
    ? html`<svg class="lasso" aria-hidden="true"><path d=${lassoPathData(path)} /></svg>`
    : '';
}

export function renderGraphPopover(popover: GraphPopoverState | null): TemplateResult | string {
  if (!popover) return '';
  return html`<graph-popover
    style="left:${popover.x}px;top:${popover.y}px"
    .ref=${popover.ref ?? ''}
    .link=${popover.link ?? ''}
  ></graph-popover>`;
}

export function renderContextMenu(
  menu: GraphContextMenuState | null,
  handlers: GraphContextMenuHandlers
): TemplateResult | string {
  if (!menu) return '';
  return html`<div
    class="context-menu"
    style="left:${menu.x}px;top:${menu.y}px"
  >
    <button class="context-item" @click=${handlers.onFocus}>Focus Term</button>
    ${
      menu.blockRef
        ? html`<button class="context-item" @click=${handlers.onOpenBlock}>
            Open in Notebook
          </button>`
        : ''
    }
    <button class="context-item" @click=${handlers.onPin}>Pin to Selection</button>
    <button class="context-item" @click=${handlers.onHide}>Hide</button>
    <div class="context-divider"></div>
    <button class="context-item" @click=${handlers.onCopy}>Copy Term</button>
  </div>`;
}
