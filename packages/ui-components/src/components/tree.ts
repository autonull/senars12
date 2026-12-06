import { z } from 'zod';
import { AccessibilizingCapability } from '../capabilities/accessibilizing.js';
import { AIEnablingCapability } from '../capabilities/ai-enabling.js';
import { DataDrivenCapability } from '../capabilities/data-driven.js';
import { InteractiveCapability } from '../capabilities/interactive.js';
import { InternationalizingCapability } from '../capabilities/internationalizing.js';
import { LayoutingCapability } from '../capabilities/layouting.js';
import { SchemaCapability } from '../capabilities/schema.js';
import { ThemingCapability } from '../capabilities/theming.js';
import { composeComponent, defineSpec } from '../core/component.js';
import { html, nothing } from '../core/types.js';

export interface TreeNodeData {
  id: string;
  label?: string;
  icon?: string;
  children?: TreeNodeData[];
  disabled?: boolean;
  expanded?: boolean;
  selected?: boolean;
  data?: Record<string, unknown>;
}

export const treeNodeSchema: z.ZodType<TreeNodeData> = z.object({
  id: z.string(),
  label: z.string().default(''),
  icon: z.string().optional(),
  children: z.array(z.lazy(() => treeNodeSchema)).optional(),
  disabled: z.boolean().default(false),
  expanded: z.boolean().default(false),
  selected: z.boolean().default(false),
  data: z.record(z.string(), z.unknown()).optional(),
}) as z.ZodType<TreeNodeData>;

export const treePropsSchema = z.object({
  nodes: z.array(treeNodeSchema).default([]),
  selectedIds: z.array(z.string()).default([]),
  expandedIds: z.array(z.string()).default([]),
  multiSelect: z.boolean().default(false),
  showGuides: z.boolean().default(true),
  indentSize: z.number().int().positive().default(16),
  ariaLabel: z.string().optional(),
});

export const treeStateSchema = z.object({
  focusedId: z.string().optional(),
  hoveredId: z.string().optional(),
});

export const treeEventsSchema = z.object({
  select: z.object({ id: z.string(), selected: z.boolean() }),
  expand: z.object({ id: z.string(), expanded: z.boolean() }),
  toggle: z.string(),
  focus: z.string(),
  hover: z.string().nullable(),
});

export const treeSpec = defineSpec({
  props: treePropsSchema,
  state: treeStateSchema,
  events: treeEventsSchema,
  derived: {
    isEmpty: (props: any) => Array.isArray(props.nodes) && props.nodes.length === 0,
    isExpanded: (props: any) => (id: string) =>
      Array.isArray(props.expandedIds) && props.expandedIds.includes(id),
    isSelected: (props: any) => (id: string) =>
      Array.isArray(props.selectedIds) && props.selectedIds.includes(id),
    visibleNodes: (props: any) => {
      const expanded = Array.isArray(props.expandedIds) ? props.expandedIds : [];
      const walk = (nodes: any[]): any[] => {
        const out: any[] = [];
        for (const node of nodes) {
          out.push(node);
          if (node.children?.length && expanded.includes(node.id)) {
            out.push(...walk(node.children));
          }
        }
        return out;
      };
      return walk(Array.isArray(props.nodes) ? props.nodes : []);
    },
  },
});

export type TreeNode = z.infer<typeof treeNodeSchema>;
export type TreeProps = z.infer<typeof treePropsSchema>;
export type TreeState = z.infer<typeof treeStateSchema>;
export type TreeEvents = z.infer<typeof treeEventsSchema>;

export const TreeComponent = composeComponent({
  name: 'tree',
  version: '1.0.0',
  spec: treeSpec,
  capabilities: {
    theming: ThemingCapability,
    layouting: LayoutingCapability,
    interactive: InteractiveCapability,
    internationalizing: InternationalizingCapability,
    accessibilizing: AccessibilizingCapability,
    'data-driven': DataDrivenCapability,
    schema: SchemaCapability,
    'ai-enabling': AIEnablingCapability,
  },
  defaults: {
    theming: { variant: 'tree' },
    layouting: { inline: false },
    interactive: { keyboard: true },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Display and navigate hierarchical data with expand/collapse and selection',
    variants: ['default', 'compact', 'file', 'outline'],
    patterns: [
      'Use for file systems, outlines, and nested categories',
      'Support multi-select for bulk operations',
      'Preserve expanded state across re-renders',
      'Provide keyboard navigation for accessibility',
    ],
    antiPatterns: [
      'Do not use for flat lists (use lens)',
      'Do not render deep trees without virtualization',
      'Do not nest trees more than 8 levels',
    ],
    related: ['code', 'lens', 'graph', 'list'],
    complexity: 'complex',
    performance: { memoize: true, virtualize: true, lazyLoad: true, bundleSize: 'medium' },
    accessibility: {
      roles: ['tree', 'treeitem', 'group'],
      ariaAttributes: ['expanded', 'selected', 'level', 'label'],
      keyboardSupport: true,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t, ai }) => {
    const treeProps = props as TreeProps;
    const treeState = state as TreeState;
    const expanded = new Set(treeProps.expandedIds);
    const selected = new Set(treeProps.selectedIds);

    const renderNodes = (nodes: TreeNode[], depth: number): unknown[] =>
      nodes.map((node) => {
        const hasChildren = !!(node.children && node.children.length > 0);
        const isExpanded = expanded.has(node.id);
        const isSelected = selected.has(node.id);
        const padding = depth * treeProps.indentSize;
        return html`
          <li
            role="treeitem"
            class=${theme.classes({ variant: 'tree-item', selected: isSelected, disabled: node.disabled, expanded: isExpanded })}
            aria-selected=${isSelected}
            aria-expanded=${hasChildren ? isExpanded : undefined}
            aria-level=${depth + 1}
            aria-disabled=${node.disabled || undefined}
            data-id=${node.id}
            style=${`padding-left: ${padding}px;`}
            @click=${() => emit('select', { id: node.id, selected: !isSelected })}
            @keydown=${(e: KeyboardEvent) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                emit('select', { id: node.id, selected: !isSelected });
              } else if (e.key === 'ArrowRight' && hasChildren) {
                emit('expand', { id: node.id, expanded: true });
              } else if (e.key === 'ArrowLeft' && hasChildren) {
                emit('expand', { id: node.id, expanded: false });
              }
            }}
            @focus=${() => emit('focus', node.id)}
            @mouseenter=${() => emit('hover', node.id)}
            @mouseleave=${() => emit('hover', null)}
          >
            ${
              hasChildren
                ? html`
              <button
                type="button"
                class=${theme.classes({ variant: 'tree-toggle', expanded: isExpanded })}
                aria-label=${isExpanded ? t('tree.collapse') : t('tree.expand')}
                @click=${(e: MouseEvent) => {
                  e.stopPropagation();
                  emit('toggle', node.id);
                }}
              >${isExpanded ? '−' : '+'}</button>
            `
                : html`<span class=${theme.classes({ variant: 'tree-spacer' })} aria-hidden="true"></span>`
            }
            ${node.icon ? html`<sg-glyph class=${theme.classes({ variant: 'tree-icon' })} name=${node.icon} aria-hidden="true"></sg-glyph>` : nothing}
            <span class=${theme.classes({ variant: 'tree-label' })}>${node.label || node.id}</span>
          </li>
          ${
            hasChildren && isExpanded
              ? html`
            <li role="group">
              <ul role="group" class=${theme.classes({ variant: 'tree-children' })}>
                ${renderNodes(node.children ?? [], depth + 1)}
              </ul>
            </li>
          `
              : nothing
          }
        `;
      });

    return html`
      <div
        class=${theme.classes({ variant: 'tree', focusedId: treeState.focusedId })}
        role="tree"
        aria-label=${treeProps.ariaLabel ?? t('tree.label')}
        aria-multiselectable=${treeProps.multiSelect || undefined}
      >
        ${
          treeProps.nodes.length === 0
            ? html`<span class=${theme.classes({ variant: 'tree-empty' })}>${t('tree.empty')}</span>`
            : html`<ul role="group" class=${theme.classes({ variant: 'tree-root' })}>${renderNodes(treeProps.nodes, 0)}</ul>`
        }
      </div>
    `;
  },
});
