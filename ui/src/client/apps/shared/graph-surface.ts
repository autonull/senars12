/**
 * Shared chrome for the graph-bearing surfaces (Explore, HUD, Goals): one
 * viewport, one empty state, one stats overlay. Importing this module also
 * registers `lazy-graph-viewport` — a surface that renders the tag without
 * importing its module renders an unupgraded inline element of height 0,
 * which reads as a blank black canvas.
 */
import { css, html, type TemplateResult } from 'lit';
import '../../components/lazy-graph-viewport';

export const graphSurfaceStyles = css`
  :host {
    display: flex;
    flex-direction: column;
    height: 100%;
    background: var(--colors-semantic-bg-base);
    color: var(--colors-semantic-text-primary);
    font-family: var(--typography-fontFamilies-ui, system-ui, sans-serif);
  }
  .app {
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  .viewport {
    flex: 1;
    position: relative;
    overflow: hidden;
  }
  .graph-container {
    position: relative;
    width: 100%;
    height: 100%;
  }
  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 100%;
    color: var(--colors-semantic-text-muted);
    text-align: center;
    padding: 24px;
    line-height: 1.6;
  }
  .empty h2 {
    font-size: 18px;
    font-weight: 600;
    color: var(--colors-semantic-text-primary);
    margin: 0 0 8px;
  }
  .empty a {
    color: var(--colors-semantic-accent-primary);
    text-underline-offset: 2px;
  }
  .stats {
    position: absolute;
    top: 12px;
    left: 16px;
    z-index: 2;
    pointer-events: none;
    display: flex;
    gap: 24px;
    padding: 8px 14px;
    border: 1px solid var(--colors-semantic-border-subtle);
    border-radius: 8px;
    background: var(--colors-semantic-bg-panel-solid);
    font-size: 14px;
  }
  .stat {
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .stat-value {
    font-size: 28px;
    font-weight: 700;
    line-height: 1.1;
    color: var(--colors-semantic-accent-primary);
  }
  .stat-label {
    font-size: 12px;
    color: var(--colors-semantic-text-muted);
  }
`;

/** Node/edge counts, overlaid on the graph (never in flow — flow pushes a full-height viewport out). */
export const graphStats = (nodes: number, edges: number): TemplateResult => html`
  <div class="stats">
    <div class="stat">
      <span class="stat-value">${nodes}</span>
      <span class="stat-label">Nodes</span>
    </div>
    <div class="stat">
      <span class="stat-value">${edges}</span>
      <span class="stat-label">Edges</span>
    </div>
  </div>
`;

export interface GraphSurfaceFilter {
  readonly mode: string;
  readonly layer: string;
  readonly shape: string;
}

/** The one lazy graph viewport every graph surface mounts. */
export const graphViewport = (filter: GraphSurfaceFilter, mode: string): TemplateResult => html`
  <lazy-graph-viewport
    style="width:100%;height:100%"
    .filter=${filter}
    .mode=${mode}
  ></lazy-graph-viewport>
`;
