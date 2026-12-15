import { z } from 'zod';
import { AccessibilizingCapability } from '../capabilities/accessibilizing.js';
import { AIEnablingCapability } from '../capabilities/ai-enabling.js';
import { AnimatingCapability } from '../capabilities/animating.js';
import { DataDrivenCapability } from '../capabilities/data-driven.js';
import { InteractiveCapability } from '../capabilities/interactive.js';
import { LayoutingCapability } from '../capabilities/layouting.js';
import { SchemaCapability } from '../capabilities/schema.js';
import { ThemingCapability } from '../capabilities/theming.js';
import { composeComponent, defineSpec } from '../core/component.js';
import { RenderingCapability } from '../core/renderer.js';
import type { Component, Spec } from '../core/types.js';
import { html, nothing } from '../core/types.js';

export const lensPropsSchema = z.object({
  data: z.unknown().default([]),
  schema: z.any().optional(),
  view: z.enum(['grid', 'list', 'table', 'cards', 'masonry']).default('grid'),
  paginated: z.boolean().default(false),
  pageSize: z.number().int().positive().default(20),
  sortable: z.boolean().default(true),
  filterable: z.boolean().default(true),
  selectable: z.boolean().default(false),
  multiSelect: z.boolean().default(false),
  groupBy: z.string().optional(),
  layout: z
    .object({
      columns: z.number().int().positive().default(4),
      gap: z.string().default('md'),
      responsive: z.boolean().default(true),
    })
    .optional(),
  ariaLabel: z.string().optional(),
  ariaDescribedBy: z.string().optional(),
});

export const lensStateSchema = z.object({
  filteredData: z.unknown().default([]),
  sortedData: z.unknown().default([]),
  paginatedData: z.unknown().default([]),
  currentPage: z.number().int().positive().default(1),
  sortKey: z.string().optional(),
  sortDirection: z.enum(['asc', 'desc']).default('asc'),
  filters: z.record(z.string(), z.unknown()).default({}),
  selectedItems: z.array(z.unknown()).default([]),
  focusedIndex: z.number().int().default(-1),
});

export const lensEventsSchema = z.object({
  dataChange: z.unknown(),
  pageChange: z.number(),
  sortChange: z.object({ key: z.string(), direction: z.enum(['asc', 'desc']) }),
  filterChange: z.record(z.string(), z.unknown()),
  selectionChange: z.array(z.unknown()),
  itemClick: z.unknown(),
  focus: z.boolean(),
  keyDown: z.custom<KeyboardEvent>(
    (value) => typeof KeyboardEvent !== 'undefined' && value instanceof KeyboardEvent
  ),
});

export const lensSpec = defineSpec({
  props: lensPropsSchema,
  state: lensStateSchema,
  events: lensEventsSchema,
  derived: {
    totalPages: (state: any, props: any) =>
      Math.ceil((state.filteredData as unknown[]).length / props.pageSize),
    hasNextPage: (state: any, props: any) =>
      state.currentPage < Math.ceil((state.filteredData as unknown[]).length / props.pageSize),
    hasPrevPage: (state: any) => state.currentPage > 1,
    isEmpty: (state: any) => (state.filteredData as unknown[]).length === 0,
    showPagination: (state: any, props: any) =>
      props.paginated && Math.ceil((state.filteredData as unknown[]).length / props.pageSize) > 1,
  },
});

export type LensProps = z.infer<typeof lensPropsSchema>;
export type LensState = z.infer<typeof lensStateSchema>;
export type LensEvents = z.infer<typeof lensEventsSchema>;

export const LensComponent = composeComponent({
  name: 'lens',
  version: '1.0.0',
  spec: lensSpec,
  capabilities: {
    'data-driven': DataDrivenCapability,
    rendering: RenderingCapability,
    layouting: LayoutingCapability,
    interactive: InteractiveCapability,
    theming: ThemingCapability,
    accessibilizing: AccessibilizingCapability,
    animating: AnimatingCapability,
    schema: SchemaCapability,
    'ai-enabling': AIEnablingCapability,
  },
  defaults: {
    'data-driven': { validateOnChange: true },
    rendering: { backend: 'list', projection: '2d' },
    layouting: { grid: { columns: 4, gap: 'md' } },
    interactive: { keyboard: true },
    theming: { variant: 'lens' },
    animating: { transition: 'fade' },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Data exploration and visualization with filtering, sorting, and pagination',
    variants: ['grid', 'list', 'table', 'cards', 'masonry'],
    patterns: [
      'Use grid for visual content',
      'Use table for dense data',
      'Enable server-side pagination for large datasets',
      'Provide keyboard navigation for accessibility',
    ],
    antiPatterns: [
      'Do not render thousands of items without virtualization',
      'Do not use client-side filtering for large datasets',
      'Do not nest lenses',
    ],
    related: ['table', 'grid', 'list', 'tree', 'chart'],
    complexity: 'complex',
    performance: { memoize: true, virtualize: true, lazyLoad: true, bundleSize: 'large' },
    accessibility: {
      roles: ['grid', 'listbox', 'table'],
      ariaAttributes: ['label', 'describedby', 'selected', 'multiselectable', 'sort', 'busy'],
      keyboardSupport: true,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t, ai }) => {
    const lensProps = props as LensProps;
    const lensState = state as LensState & {
      showPagination: boolean;
      isEmpty: boolean;
      hasNextPage: boolean;
      hasPrevPage: boolean;
      totalPages: number;
      currentPage: number;
      selectedItems: unknown[];
      paginatedData: unknown[];
      filteredData: unknown[];
    };
    return html`
    <div
      class=${theme.classes({ variant: 'lens', view: lensProps.view })}
      role=${lensProps.view === 'table' ? 'grid' : 'list'}
      aria-label=${lensProps.ariaLabel ?? t('lens.dataView')}
      aria-describedby=${lensProps.ariaDescribedBy ?? ''}
      @focus=${() => emit('focus', true)}
      @blur=${() => emit('focus', false)}
      @keydown=${(e: KeyboardEvent) => emit('keyDown', e)}
    >
      ${
        lensProps.filterable
          ? html`
        <div class=${theme.classes({ variant: 'lens-toolbar' })}>
          <slot name="filters"></slot>
          <sg-field
            placeholder=${t('lens.searchPlaceholder')}
            icon="search"
            @input=${(e: Event) => emit('filterChange', { search: (e.target as HTMLInputElement).value })}
          ></sg-field>
        </div>
      `
          : nothing
      }

      <div class=${theme.classes({ variant: 'lens-content', view: lensProps.view })}>
        ${
          lensState.isEmpty
            ? html`
          <sg-placeholder
            variant=${lensProps.view === 'table' ? 'table' : lensProps.view === 'grid' ? 'cards' : 'list'}
            title=${t('lens.noDataTitle')}
            description=${t('lens.noDataDescription')}
          ></sg-placeholder>
        `
            : html`
          ${
            lensProps.view === 'table'
              ? html`
            <table class=${theme.classes({ variant: 'lens-table' })} role="grid">
              <thead>
                <tr>
                  <slot name="columns"></slot>
                </tr>
              </thead>
              <tbody>
                ${(lensState.paginatedData as unknown[]).map(
                  (item, index) => html`
                  <tr
                    class=${theme.classes({ variant: 'lens-row', selected: (lensState.selectedItems as unknown[]).includes(item) })}
                    @click=${() => emit('itemClick', item)}
                  >
                    <slot name="row" data=${JSON.stringify(item)}></slot>
                  </tr>
                `
                )}
              </tbody>
            </table>
          `
              : html`
            <div class=${theme.classes({ variant: 'lens-grid', columns: lensProps.layout?.columns ?? 4 })}>
              ${(lensState.paginatedData as unknown[]).map(
                (item) => html`
                <div
                  class=${theme.classes({ variant: 'lens-card', selected: (lensState.selectedItems as unknown[]).includes(item) })}
                  @click=${() => emit('itemClick', item)}
                >
                  <slot name="card" data=${JSON.stringify(item)}></slot>
                </div>
              `
              )}
            </div>
          `
          }
        `
        }
      </div>

      ${
        lensState.showPagination
          ? html`
        <div class=${theme.classes({ variant: 'lens-pagination' })}>
          <sg-action
            variant="ghost"
            size="sm"
            icon="chevron-left"
            ?disabled=${!lensState.hasPrevPage}
            @click=${() => emit('pageChange', lensState.currentPage - 1)}
          ></sg-action>
          <span class=${theme.classes({ variant: 'lens-page-info' })}>
            ${t('lens.page', { current: lensState.currentPage, total: lensState.totalPages })}
          </span>
          <sg-action
            variant="ghost"
            size="sm"
            icon="chevron-right"
            ?disabled=${!lensState.hasNextPage}
            @click=${() => emit('pageChange', lensState.currentPage + 1)}
          ></sg-action>
        </div>
      `
          : nothing
      }
    </div>
  `;
  },
});
