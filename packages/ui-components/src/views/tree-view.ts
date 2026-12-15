import { css, html, LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';

interface TreeNode {
  id: string;
  label: string;
  children?: TreeNode[];
  expanded?: boolean;
  selected?: boolean;
  icon?: string;
  data?: unknown;
}

@customElement('sg-tree-view')
export class TreeView extends LitElement {
  static override styles = css`
    :host {
      display: block;
    }
    .tree {
      @apply overflow-auto;
    }
    .node {
      @apply flex items-center;
    }
    .node-content {
      @apply flex items-center gap-2 px-2 py-1.5 rounded cursor-pointer select-none
             hover:bg-gray-100 dark:hover:bg-gray-800;
    }
    .node-content.selected {
      @apply bg-blue-100 dark:bg-blue-900/30 text-blue-900 dark:text-blue-300;
    }
    .node-content.focused {
      @apply outline-none ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-gray-900;
    }
    .expand-icon {
      @apply w-5 h-5 flex items-center justify-center text-gray-400 dark:text-gray-500
             transition-transform duration-150;
    }
    .expand-icon.expanded {
      @apply rotate-90;
    }
    .expand-icon.leaf {
      @apply invisible;
    }
    .node-icon {
      @apply w-5 h-5 flex items-center justify-center;
    }
    .node-label {
      @apply flex-1 truncate text-sm;
    }
    .children {
      @apply ml-6 border-l border-gray-200 dark:border-gray-700 pl-2;
    }
    .children.collapsed {
      @apply hidden;
    }
  `;

  @property() nodes: TreeNode[] = [];
  @property() selectedId = '';
  @state() _focusedId = '';
  @state() _expandedIds = new Set<string>();

  private toggleExpand(node: TreeNode): void {
    const expanded = new Set(this._expandedIds);
    if (expanded.has(node.id)) {
      expanded.delete(node.id);
    } else {
      expanded.add(node.id);
    }
    this._expandedIds = expanded;
    this.dispatchEvent(
      new CustomEvent('sg-toggle', {
        detail: { node, expanded: expanded.has(node.id) },
        composed: true,
      })
    );
  }

  private selectNode(node: TreeNode): void {
    this.selectedId = node.id;
    this.dispatchEvent(new CustomEvent('sg-select', { detail: node, composed: true }));
  }

  private handleKeydown(e: KeyboardEvent, node: TreeNode): void {
    switch (e.key) {
      case 'Enter':
      case ' ':
        e.preventDefault();
        this.toggleExpand(node);
        break;
      case 'ArrowRight':
        if (!this._expandedIds.has(node.id) && node.children?.length) {
          e.preventDefault();
          this.toggleExpand(node);
        }
        break;
      case 'ArrowLeft':
        if (this._expandedIds.has(node.id)) {
          e.preventDefault();
          this.toggleExpand(node);
        }
        break;
      case 'ArrowDown':
      case 'ArrowUp':
        break;
    }
  }

  private renderNode(node: TreeNode, depth = 0): unknown {
    const hasChildren = node.children && node.children.length > 0;
    const expanded = this._expandedIds.has(node.id);
    const selected = this.selectedId === node.id;
    const focused = this._focusedId === node.id;

    return html`
      <div class="node" style="--depth: ${depth}">
        <div
          class="node-content ${classMap({ selected, focused })}"
          @click=${() => this.selectNode(node)}
          @keydown=${(e: KeyboardEvent) => this.handleKeydown(e, node)}
          tabindex=${selected ? 0 : -1}
          role="treeitem"
          aria-selected=${selected}
          aria-expanded=${hasChildren ? expanded : undefined}
          aria-level=${depth + 1}
        >
          ${
            hasChildren
              ? html`
                <svg
                  class="expand-icon ${classMap({ expanded, leaf: false })}"
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <path d="M5 4l6 4-6 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              `
              : html`<div class="expand-icon leaf"></div>`
          }
          ${
            node.icon
              ? html`<span class="node-icon"><sg-icon name=${node.icon} size="sm"></sg-icon></span>`
              : ''
          }
          <span class="node-label">${node.label}</span>
          <slot name=${`node-${node.id}`}></slot>
        </div>
        ${
          hasChildren && expanded
            ? html`
              <div class="children" role="group">
                ${node.children!.map((child) => this.renderNode(child, depth + 1))}
              </div>
            `
            : ''
        }
      </div>
    `;
  }

  override render() {
    return html`
      <div class="tree" role="tree">
        ${this.nodes.map((node) => this.renderNode(node))}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-tree-view': TreeView;
  }
}
