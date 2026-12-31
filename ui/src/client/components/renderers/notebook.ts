/**
 * The Notebook renderer (§4, Phase 1.1) — the first workspace renderer and the
 * standalone semantic-LM wedge. It renders the **section model** (`sections.ts`)
 * as vertically sequenced pages and nested sections, giving each known block kind
 * its own affordance and degrading unknown kinds to text; containment nests to
 * any depth and folding a section hides its subtree. It registers with both
 * contracts: `defineSurface` (so it gets the reflective test API, story, gallery
 * cell and lifecycle slots) and `registerRenderer` (so the mode switcher and the
 * shell can admit it). Nothing here is graph-specific: with only `language`
 * enabled it is a complete conversation surface.
 */

import type { TemplateResult } from 'lit';
import { css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { blockDescriptor } from '../../core/block-descriptors';
import { collectSources } from '../../core/citations';
import { $embeddedViews, embeddedViewMeta, embeddedViewSpec } from '../../core/embedded-views';
import { eventBus } from '../../core/events';
import { breadcrumb } from '../../core/navigation';
import { admittedRoots, isAdmitted, type SectionNode, sectionTree } from '../../core/sections';
import {
  $collapsedBlocks,
  $workspaceGraph,
  setWorkspaceFocus,
  setWorkspaceSelection,
  toggleCollapsed,
} from '../../core/store';
import { defineSurface, SurfaceComponent } from '../../core/surface';
import type { Ref, SemanticBlock, SemanticLink, WorkspaceOp } from '../../core/workspace-graph';
import {
  type FocusRef,
  type IntentRef,
  type RendererContext,
  type RendererSnapshot,
  registerRenderer,
  WORKSPACE_INTERACTIONS,
  type WorkspaceRenderer,
  type WorkspaceRendererCaps,
} from '../../core/workspace-renderer';
import { focusRefId } from '../../framework/coordinates';
// UI.17 attention runtime
import {
  attendFocus,
  type FocusRef as FrameworkFocusRef,
  focus,
  MIND_FOCUS,
  tierOf,
} from '../../framework/index';
import type { Channel } from '../../modulation/types';
import { blockGlyphId, glyphFor } from '../../utils/glyph-registry';
import { blockBodyStyles, renderBlockBody } from '../../utils/render-block';

/** Epistemic-kind glyph prefix for block headers (TODO34 P0); structural kinds stay plain. */
function kindGlyph(kind: string): TemplateResult {
  const meta = glyphFor(blockGlyphId(kind) ?? '');
  return meta
    ? html`<span class="kind-glyph" style="color:var(--${meta.hue.replace(/\./g, '-')})" aria-hidden="true">${meta.glyph} </span>`
    : html``;
}
import '../primitives/empty-state';

const isSection = (block: SemanticBlock): boolean => blockDescriptor(block.kind).section;

function uncertaintyChip(block: SemanticBlock): TemplateResult {
  const { uncertainty } = block;
  if (!uncertainty) return html``;
  return html`<span class="chip" title=${uncertainty.vocabulary ?? 'uncertainty'}>
    f${uncertainty.frequency.toFixed(2)} c${uncertainty.confidence.toFixed(2)}
  </span>`;
}

interface FoldControl {
  folded: boolean;
  toggle: () => void;
}

interface RenderOptions {
  /** The bibliography inline `[n]` references and citation entries resolve against. */
  sources: Parameters<typeof renderBlockBody>[1];
  /** The derived views embedded under this block (§4.2). */
  views?: TemplateResult;
  focused?: boolean;
  fold?: FoldControl;
  /** Containment depth — 0 at a page root. */
  depth?: number;
  /** False while the present-anchored cursor is before the block (§4.4). */
  admitted?: boolean;
  /** Attention fidelity tier — drives render detail. */
  tier?: 'card' | 'full';
}

function renderBlock(
  block: SemanticBlock,
  { sources, views, focused, fold, depth, admitted = true, tier }: RenderOptions
): TemplateResult {
  return html`
    <article
      class="block"
      data-id=${block.id}
      data-kind=${block.kind}
      data-depth=${depth ?? 0}
      data-admitted=${admitted}
      data-role=${block.role}
      data-status=${block.status ?? 'complete'}
      data-focused=${focused}
      data-attention-tier=${tier}
      aria-current=${focused}
      @click=${() => setWorkspaceFocus(block.id)}
    >
      <header class="block-head">
        <span class="kind">${kindGlyph(block.kind)}${blockDescriptor(block.kind).label}</span>
        ${
          block.title && !isSection(block) && block.title !== blockDescriptor(block.kind).label
            ? html`<span class="title">${block.title}</span>`
            : ''
        }
        <span class="meta">
          ${uncertaintyChip(block)}
          ${
            fold
              ? html`<button
                  class="fold"
                  title=${fold.folded ? 'Expand' : 'Collapse'}
                  aria-expanded=${!fold.folded}
                  @click=${(event: Event) => {
                    event.stopPropagation();
                    fold.toggle();
                  }}
                >${fold.folded ? '▸' : '▾'}</button>`
              : ''
          }
          <button class="more" title="Block actions" aria-label="Block actions" @click=${(
            event: Event
          ) => {
            event.stopPropagation();
            eventBus.emit('overlay:open', {
              id: 'block-menu',
              ref: block.id,
              anchor: event.currentTarget as HTMLElement,
            });
          }}>⋯</button>
        </span>
      </header>
      ${renderBlockBody(block, sources, depth, tier)} ${views ?? ''}
    </article>
  `;
}

@customElement('s-notebook')
export class NotebookView extends SurfaceComponent {
  static override styles = [
    blockBodyStyles,
    css`
    :host {
      display: block;
      overflow: auto;
      padding: var(--spacing-scale-4);
    }
    .pages {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-scale-4);
      max-width: 96ch;
      margin: 0 auto;
    }
    .page {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-scale-2);
    }
    .page:not(:first-child) {
      border-top: 1px solid var(--colors-semantic-border-subtle);
      padding-top: var(--spacing-scale-4);
    }
    .node {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-scale-2);
      margin-left: var(--spacing-scale-2);
      padding-left: var(--spacing-scale-2);
      border-left: 1px solid var(--colors-semantic-border-subtle);
    }
    .block {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-scale-1);
      padding: var(--spacing-scale-3);
      border-radius: 6px;
      background: var(--colors-semantic-bg-subtle);
    }
    .block[data-role='user'] {
      border-left: 3px solid var(--colors-semantic-accent-primary);
    }
    .block[data-role='assistant'] {
      border-left: 3px solid var(--colors-semantic-accent-primary);
    }
    .block[data-status='streaming'] {
      opacity: 0.85;
    }
    .block[data-admitted='false'] {
      opacity: 0.35;
    }
    .block[data-attention-tier='reclaimed'],
    .block[data-attention-tier='glyph'],
    .block[data-attention-tier='label'] {
      opacity: 0.6;
    }
    .block[data-attention-tier='card'] {
      max-height: 120px;
      overflow: hidden;
    }
    .block-head {
      display: flex;
      align-items: center;
      gap: var(--spacing-scale-2);
      font-size: var(--typography-scale-xs);
    }
    .kind {
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--colors-semantic-text-muted);
    }
    .kind-glyph { text-transform: none; letter-spacing: 0; }
    .title {
      color: var(--colors-semantic-text-secondary);
      font-weight: var(--typography-fontWeights-medium);
    }
    .meta {
      display: flex;
      align-items: center;
      gap: var(--spacing-scale-2);
      margin-left: auto;
    }
    .breadcrumb {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--spacing-scale-1);
      max-width: 96ch;
      margin: 0 auto var(--spacing-scale-3);
      font-size: var(--typography-scale-xs);
    }
    .breadcrumb .crumb {
      border: none;
      background: transparent;
      color: var(--colors-semantic-text-muted);
      cursor: pointer;
      padding: 0;
      font-family: var(--typography-fontFamilies-ui);
      font-size: var(--typography-scale-xs);
    }
    .breadcrumb .crumb:hover {
      color: var(--colors-semantic-text-primary);
    }
    .breadcrumb .crumb[aria-current='true'] {
      color: var(--colors-semantic-text-secondary);
    }
    .breadcrumb .sep {
      color: var(--colors-semantic-text-muted);
    }
    .more {
      border: none;
      background: transparent;
      color: var(--colors-semantic-text-muted);
      cursor: pointer;
      font-size: var(--typography-scale-base);
      line-height: 1;
      padding: 0 var(--spacing-scale-1);
    }
    .more:hover {
      color: var(--colors-semantic-text-primary);
    }
    .fold {
      border: none;
      background: transparent;
      color: var(--colors-semantic-text-muted);
      cursor: pointer;
      font-size: var(--typography-scale-xs);
      line-height: 1;
      padding: 0 var(--spacing-scale-1);
    }
    .fold:hover {
      color: var(--colors-semantic-text-primary);
    }
    [data-folded='true'] {
      background: var(--colors-semantic-bg-subtle);
      border-radius: 6px;
    }
    .block[data-focused='true'] {
      outline: 1px solid var(--colors-semantic-accent-primary);
    }
    .embed {
      margin-top: var(--spacing-scale-2);
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: 6px;
      overflow: hidden;
    }
    .embed-label {
      display: block;
      padding: var(--spacing-scale-1) var(--spacing-scale-2);
      border-bottom: 1px solid var(--colors-semantic-border-subtle);
      color: var(--colors-semantic-text-muted);
      font-family: var(--typography-fontFamilies-ui);
      font-size: var(--typography-scale-xs);
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    .embed s-view {
      max-height: 16rem;
      padding: var(--spacing-scale-2);
    }
    .chip {
      padding: 0 var(--spacing-scale-1);
      border-radius: 4px;
      background: var(--colors-semantic-bg-overlay);
      color: var(--colors-semantic-text-secondary);
      font-family: var(--typography-fontFamilies-data);
    }
    `,
  ];

  protected override surfaceState() {
    return $workspaceGraph.get().roots.length > 0 ? 'ready' : 'empty';
  }

  protected override renderEmpty() {
    return html`<s-empty-state
      icon="notebook"
      heading="Empty notebook"
      description="Type a belief in the composer below — for example <bird --> animal>. — and the semantic notebook fills with turns, claims and proofs."
      size="lg"
    ></s-empty-state>`;
  }

  #scrolledFocus?: string;

  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($collapsedBlocks);
    this.watch($embeddedViews);
  }

  override updated(): void {
    const focus = $workspaceGraph.get().focus;
    if (focus === undefined || focus === this.#scrolledFocus) return;
    this.#scrolledFocus = focus;
    const escaped = globalThis.CSS?.escape?.(focus) ?? focus;
    this.renderRoot
      .querySelector<HTMLElement>(`[data-id="${escaped}"]`)
      ?.scrollIntoView?.({ block: 'center' });
  }

  protected override renderBody() {
    const graph = $workspaceGraph.get();
    const tree = sectionTree(graph, $collapsedBlocks.get());
    const sources = collectSources(graph);
    const shown = $embeddedViews.get();
    const crumbs = breadcrumb(graph, graph.focus);
    const cursor = graph.timeCursor;
    /** The derived views a block shows, rendered through the one view host. */
    const embedded = (block: SemanticBlock): TemplateResult | undefined => {
      const views = shown.get(block.id);
      if (!views) return undefined;
      return html`${[...views].map((id) => {
        const meta = embeddedViewMeta(id);
        return html`<div class="embed" data-embed=${id}>
          <span class="embed-label">${meta.label}</span>
          <s-view .spec=${embeddedViewSpec(block, id)} .chrome=${false} .budget=${'embedded'}></s-view>
        </div>`;
      })}`;
    };
    const render = (node: SectionNode): TemplateResult => {
      const fold =
        node.children.length > 0
          ? { folded: node.folded, toggle: () => toggleCollapsed(node.ref) }
          : undefined;
      // A container renders as its own header; its body is the subtree below.
      const header = node.children.length > 0 ? { ...node.block, text: undefined } : node.block;
      // Attend this block's focus and read its attention tier
      const focusRef = focus.concept(node.ref);
      attendFocus(focusRef, 'focus', 1.0);
      const tier = tierOf(focusRef) === 'full' ? 'full' : 'card';
      return html`
        <section
          class=${node.depth === 0 ? 'page' : 'node'}
          data-id=${node.ref}
          data-depth=${node.depth}
          data-folded=${node.folded}
        >
          ${renderBlock(header, {
            sources,
            views: embedded(header),
            focused: graph.focus === node.ref,
            fold,
            depth: node.depth,
            admitted: isAdmitted(node.block, cursor),
            tier,
          })}
          ${node.folded ? '' : node.children.map(render)}
        </section>
      `;
    };
    return html`
      ${
        crumbs.length > 0
          ? html`<nav class="breadcrumb" aria-label="Breadcrumb">
              ${crumbs.map(
                (crumb, index) => html`
                  ${index > 0 ? html`<span class="sep">›</span>` : ''}
                  <button
                    class="crumb"
                    data-ref=${crumb.ref}
                    aria-current=${index === crumbs.length - 1}
                    @click=${() => setWorkspaceFocus(crumb.ref)}
                  >${blockDescriptor(crumb.kind).label} · ${crumb.label}</button>
                `
              )}
            </nav>`
          : ''
      }
      <div class="pages">${admittedRoots(tree, cursor).map(render)}</div>
    `;
  }
}

defineSurface(
  {
    id: 'notebook',
    title: 'Notebook',
    group: 'workspace',
    placement: 'viewport',
    bindings: { graph: $workspaceGraph },
  },
  NotebookView
);

class NotebookRenderer implements WorkspaceRenderer {
  readonly id = 'notebook';
  readonly label = 'Notebook';

  #element?: NotebookView;
  #ctx?: RendererContext;

  capabilities(): WorkspaceRendererCaps {
    return {
      interactions: WORKSPACE_INTERACTIONS,
      blockKinds: 'all',
      parity: 'full',
      surface: 's-notebook',
      requiredCapability: 'language',
      channels: {
        node: new Set<Channel>(),
        edge: new Set<Channel>(),
      },
    };
  }

  mount(host: HTMLElement, ctx: RendererContext): void {
    this.#ctx = ctx;
    this.#element = document.createElement('s-notebook');
    host.appendChild(this.#element);
  }

  present(_blocks: readonly SemanticBlock[], _links: readonly SemanticLink[]): void {}

  apply(_ops: readonly WorkspaceOp[]): void {}

  focus(address: string | FocusRef): void {
    if (typeof address === 'string') {
      setWorkspaceFocus(address);
    } else {
      const ref = focusRefId(address);
      if (ref) setWorkspaceFocus(ref);
    }
  }

  select(ids: readonly string[]): void {
    setWorkspaceSelection(ids);
  }

  affordances(anchor?: string): readonly IntentRef[] {
    return [];
  }

  invoke(intentId: string, _args?: unknown): boolean {
    return false;
  }

  openComposer(anchor?: FocusRef): void {
    const refs = anchor ? [focusRefId(anchor)!] : undefined;
    eventBus.emit('composer:focus', { refs });
  }

  openExplain(ref: FocusRef): void {
    this.#ctx?.openOverlay('explain', ref);
  }

  snapshot(): RendererSnapshot {
    const { focus, selection } = $workspaceGraph.get();
    return { renderer: this.id, focus, selection: [...selection] };
  }

  restore(snap: RendererSnapshot): void {
    if (snap.focus) setWorkspaceFocus(snap.focus);
    setWorkspaceSelection(snap.selection);
  }

  dispose(): void {
    this.#element?.remove();
    this.#element = undefined;
    this.#ctx = undefined;
  }
}

export const notebookRenderer = new NotebookRenderer();

registerRenderer(notebookRenderer);

declare global {
  interface HTMLElementTagNameMap {
    's-notebook': NotebookView;
  }
}
