/**
 * `s-turn-map` — the workspace turn projected as a compact inline SVG graph.
 *
 * SpaceGraphJS owns the scoping, layout and static SVG; this surface owns only
 * the projection from the session substrate. A turn is the focus, or the newest
 * block when no turn is selected, so the pane works before a chat exists.
 */

import { css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { buildTurnRenderModel } from '@spacegraphjs/turn-map';
import { InlineGraph } from '@spacegraphjs/svg-renderer';
import type { GraphViewData } from '@spacegraphjs/shared/types';
import { projectWorkspaceGraph } from '../core/graph-projection';
import { $workspaceGraph, BaseComponent } from '../core/index';
import type { WorkspaceGraph } from '../core/workspace-graph';

export const toTurnViewData = (graph: WorkspaceGraph): GraphViewData => {
  const projection = projectWorkspaceGraph(graph);
  const nodes = [...projection.nodes.values()].map((node) => ({
    id: node.id,
    label: node.label,
    kind: node.kind,
    status: node.status,
    data: { role: node.role },
  }));
  const edges = [...projection.edges.values()].map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    kind: edge.type,
    label: edge.label,
  }));
  const turns = [...graph.blocks.values()]
    .filter((block) => block.kind === 'turn')
    .map((block) => block.id);
  const focused =
    graph.focus && graph.blocks.get(graph.focus)?.kind === 'turn' ? graph.focus : undefined;
  const newest = [...graph.blocks.values()].at(-1)?.id;

  return { nodes, edges, turns, activeTurn: focused ?? turns.at(-1) ?? newest };
};

@customElement('s-turn-map')
export class TurnMap extends BaseComponent {
  static override styles = css`
    :host {
      display: block;
      height: 100%;
      min-height: 120px;
      overflow: hidden;
    }
    .canvas {
      width: 100%;
      height: 100%;
    }
    .empty {
      display: grid;
      place-items: center;
      height: 100%;
      color: var(--colors-semantic-text-muted);
      font-family: var(--typography-fontFamilies-data);
      font-size: var(--typography-scale-xs);
    }
  `;

  /** Render one turn instead of the focused/newest one. */
  @property({ attribute: 'turn-id' }) turnId = '';
  /** Maximum nodes shown, including the turn itself. */
  @property({ type: Number }) limit = 7;

  #inline: InlineGraph | undefined;
  #host: HTMLElement | undefined;

  constructor() {
    super();
    this.watch($workspaceGraph);
  }

  protected override firstUpdated(): void {
    this.#host = this.renderRoot.querySelector<HTMLElement>('.canvas') ?? undefined;
    if (this.#host) this.#inline = new InlineGraph(this.#host, { responsive: true });
    this.paint();
  }

  protected override updated(): void {
    this.paint();
  }

  override disconnectedCallback(): void {
    this.#inline?.dispose();
    this.#inline = undefined;
    super.disconnectedCallback();
  }

  private paint(): void {
    if (!this.#inline) return;
    const view = toTurnViewData($workspaceGraph.get());
    const turn = this.turnId || view.activeTurn;
    if (!turn) {
      this.#host?.replaceChildren();
      return;
    }
    this.#inline.setModel(buildTurnRenderModel(view, turn, { limit: this.limit }));
  }

  protected override render() {
    return html`<div class="canvas" part="canvas"></div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    's-turn-map': TurnMap;
  }
}
