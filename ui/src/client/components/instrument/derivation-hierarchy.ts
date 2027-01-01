/**
 * Hierarchical derivation tree — readable nested proof labels with a roving
 * tabindex tree keyboard path (Arrow keys, Home/End, Enter/Space).
 */
import { css, html, nothing, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { $cognitiveEvents } from '../../core/store';
import { latestDerivationRecord } from '../../core/derivation';
import {
  buildDerivationHierarchy,
  visibleHierarchyIds,
  type DerivationHierarchyNode,
} from '../../core/derivation-hierarchy';
import { defineSurface, SurfaceComponent } from '../../core/surface';

@customElement('s-derivation-hierarchy')
export class SDerivationHierarchy extends SurfaceComponent {
  static override styles = css`
    :host { display: block; font-family: var(--typography-fontFamilies-data); font-size: var(--typography-scale-sm); }
    .panel { padding: var(--spacing-scale-3); display: flex; flex-direction: column; gap: var(--spacing-scale-2); }
    h3 { margin: 0; font-size: var(--typography-scale-xs); text-transform: uppercase; letter-spacing: 0.04em; color: var(--colors-semantic-text-secondary); }
    ul { list-style: none; margin: 0; padding-left: var(--spacing-scale-4); }
    .panel > ul { padding-left: 0; }
    [role='treeitem'] {
      display: flex; flex-wrap: wrap; align-items: center; gap: var(--spacing-scale-2);
      padding: 2px 4px; border-radius: var(--borderRadius-scale-sm);
      color: var(--colors-semantic-text-secondary); cursor: pointer;
      max-width: 100%;
    }
    [role='treeitem']:focus-visible { outline: 2px solid var(--colors-semantic-focus-ring); outline-offset: 1px; }
    [role='treeitem'][aria-selected='true'] { background: var(--colors-semantic-accent-primary-subtle); color: var(--colors-semantic-text-primary); }
    .toggle {
      border: none; background: transparent; color: inherit; font: inherit; cursor: pointer;
      padding: 0; width: 14px; text-align: center; flex: none;
    }
    .label { overflow-wrap: anywhere; color: var(--colors-semantic-text-primary); }
    .meta { color: var(--colors-semantic-text-muted); font-size: var(--typography-scale-xs); }
    .dependent { color: var(--colors-primitive-accent-amber); }
    .empty { color: var(--colors-semantic-text-muted); font-size: var(--typography-scale-xs); }
  `;

  @state() private expanded = new Set<string>();
  @state() private activeId: string | null = null;

  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($cognitiveEvents);
  }

  private flatten(root: DerivationHierarchyNode): DerivationHierarchyNode[] {
    const expanded = this.expandedFor(root);
    const map = new Map<string, DerivationHierarchyNode>();
    const walk = (node: DerivationHierarchyNode): void => {
      map.set(node.id, node);
      if (expanded.has(node.id)) for (const child of node.children) walk(child);
    };
    walk(root);
    return visibleHierarchyIds(root, expanded)
      .map((id) => map.get(id))
      .filter((node): node is DerivationHierarchyNode => node !== undefined);
  }

  private expandedFor(root: DerivationHierarchyNode): ReadonlySet<string> {
    if (this.expanded.size > 0) return this.expanded;
    return new Set([root.id]);
  }

  private focusItem(id: string): void {
    this.activeId = id;
    queueMicrotask(() => {
      const items = this.renderRoot.querySelectorAll<HTMLElement>('[data-node-id]');
      for (const item of items) {
        if (item.dataset.nodeId === id) {
          item.focus();
          return;
        }
      }
    });
  }

  private onKeyDown(event: KeyboardEvent, root: DerivationHierarchyNode): void {
    const visible = this.flatten(root);
    const index = Math.max(
      0,
      visible.findIndex((node) => node.id === this.activeId)
    );
    const current = visible[index];
    if (!current) return;
    const expanded = this.expandedFor(root);
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.focusItem(visible[Math.min(index + 1, visible.length - 1)]!.id);
        return;
      case 'ArrowUp':
        event.preventDefault();
        this.focusItem(visible[Math.max(index - 1, 0)]!.id);
        return;
      case 'Home':
        event.preventDefault();
        this.focusItem(visible[0]!.id);
        return;
      case 'End':
        event.preventDefault();
        this.focusItem(visible[visible.length - 1]!.id);
        return;
      case 'ArrowRight':
        event.preventDefault();
        if (current.children.length > 0 && !expanded.has(current.id)) {
          this.expanded = new Set([...expanded, current.id]);
        } else if (current.children.length > 0) {
          this.focusItem(current.children[0]!.id);
        }
        return;
      case 'ArrowLeft':
        event.preventDefault();
        if (expanded.has(current.id) && current.children.length > 0) {
          const next = new Set(expanded);
          next.delete(current.id);
          this.expanded = next;
        }
        return;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (current.children.length > 0) {
          const next = new Set(expanded);
          if (next.has(current.id)) next.delete(current.id);
          else next.add(current.id);
          this.expanded = next;
        }
        return;
    }
  }

  private renderNode(
    node: DerivationHierarchyNode,
    root: DerivationHierarchyNode,
    depth: number
  ): TemplateResult {
    const expanded = this.expandedFor(root);
    const isExpanded = expanded.has(node.id);
    const active = (this.activeId ?? root.id) === node.id;
    const hasChildren = node.children.length > 0;
    return html`<li role="none">
      <div
        role="treeitem"
        data-node-id=${node.id}
        data-kind=${node.kind}
        aria-level=${depth + 1}
        aria-expanded=${hasChildren ? String(isExpanded) : nothing}
        aria-selected=${String(active)}
        tabindex=${active ? 0 : -1}
        @focus=${() => (this.activeId = node.id)}
        @click=${() => (this.activeId = node.id)}
        @keydown=${(event: KeyboardEvent) => this.onKeyDown(event, root)}
      >
        ${
          hasChildren
            ? html`<button class="toggle" tabindex="-1" aria-hidden="true"
                @click=${(event: Event) => {
                  event.stopPropagation();
                  const next = new Set(expanded);
                  if (next.has(node.id)) next.delete(node.id);
                  else next.add(node.id);
                  this.expanded = next;
                }}>${isExpanded ? '▾' : '▸'}</button>`
            : html`<span class="toggle" aria-hidden="true">·</span>`
        }
        <span class="label" title=${node.label}>${node.label}</span>
        ${node.ruleId ? html`<span class="meta">${node.ruleId}</span>` : nothing}
        ${node.truth
          ? html`<span class="meta">f=${node.truth.frequency.toFixed(2)} c=${node.truth.confidence.toFixed(2)}</span>`
          : nothing}
        ${node.evidenceCount !== undefined && node.evidenceCount > 0
          ? html`<span class="meta">${node.evidenceCount} evidence</span>`
          : nothing}
        ${node.independence === 'dependent'
          ? html`<span class="meta dependent">dependent</span>`
          : nothing}
      </div>
      ${
        hasChildren && isExpanded
          ? html`<ul role="group">${node.children.map((child) => this.renderNode(child, root, depth + 1))}</ul>`
          : nothing
      }
    </li>`;
  }

  protected override renderBody(): TemplateResult {
    const record = latestDerivationRecord($cognitiveEvents.get());
    const root = record ? buildDerivationHierarchy(record) : null;
    if (!record || !root) {
      return html`<div class="panel" data-action="derivation-hierarchy">
        <p class="empty">No derivation record to lay out yet.</p>
      </div>`;
    }
    return html`
      <div class="panel" data-action="derivation-hierarchy">
        <h3>Derivation hierarchy · ${record.goalTerm}</h3>
        <ul role="tree" aria-label="Derivation hierarchy">
          ${this.renderNode(root, root, 0)}
        </ul>
      </div>
    `;
  }
}

defineSurface(
  {
    id: 'derivation-hierarchy',
    title: 'Derivation Hierarchy',
    group: 'instrument',
    a11y: { role: 'region' },
    capability: 'reasoning',
    placement: 'panel',
  },
  SDerivationHierarchy
);

declare global {
  interface HTMLElementTagNameMap {
    's-derivation-hierarchy': SDerivationHierarchy;
  }
}
