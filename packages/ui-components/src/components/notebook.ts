import { z } from 'zod';
import { AccessibilizingCapability } from '../capabilities/accessibilizing.js';
import { AIEnablingCapability } from '../capabilities/ai-enabling.js';
import { CollaboratingCapability } from '../capabilities/collaborating.js';
import { DataDrivenCapability } from '../capabilities/data-driven.js';
import { InteractiveCapability } from '../capabilities/interactive.js';
import { InternationalizingCapability } from '../capabilities/internationalizing.js';
import { LayoutingCapability } from '../capabilities/layouting.js';
import { PersistingCapability } from '../capabilities/persisting.js';
import { SchemaCapability } from '../capabilities/schema.js';
import { ThemingCapability } from '../capabilities/theming.js';
import { composeComponent, defineSpec } from '../core/component.js';
import { html, nothing } from '../core/types.js';

export const notebookCellSchema = z.object({
  id: z.string(),
  kind: z.enum(['code', 'markdown', 'output']).default('code'),
  source: z.string().default(''),
  output: z.string().default(''),
  status: z.enum(['idle', 'queued', 'running', 'done', 'error']).default('idle'),
  executionCount: z.number().int().optional(),
});

export const notebookPropsSchema = z.object({
  cells: z.array(notebookCellSchema).default([]),
  kernel: z.enum(['javascript', 'python', 'typescript', 'none']).default('javascript'),
  executionMode: z.enum(['manual', 'auto', 'on-save']).default('manual'),
  readOnly: z.boolean().default(false),
  collaborative: z.boolean().default(false),
  room: z.string().default(''),
  ariaLabel: z.string().optional(),
  ariaDescribedBy: z.string().optional(),
});

export const notebookStateSchema = z.object({
  running: z.boolean().default(false),
  activeCell: z.string().optional(),
  executionCount: z.number().int().default(0),
  collaborators: z.number().int().default(0),
  dirty: z.boolean().default(false),
  error: z.string().default(''),
});

export const notebookEventsSchema = z.object({
  execute: z.object({ id: z.string(), source: z.string() }),
  change: z.object({ id: z.string(), source: z.string() }),
  add: z.object({ kind: z.enum(['code', 'markdown', 'output']), after: z.string().optional() }),
  remove: z.string(),
  move: z.object({ id: z.string(), index: z.number().int() }),
  focus: z.string(),
  runAll: z.boolean(),
  interrupt: z.boolean(),
  join: z.string(),
  leave: z.string(),
});

export const notebookSpec = defineSpec({
  props: notebookPropsSchema,
  state: notebookStateSchema,
  events: notebookEventsSchema,
  derived: {
    cellCount: (props: any) => props.cells.length,
    codeCells: (props: any) => props.cells.filter((c: any) => c.kind === 'code').length,
    hasCells: (props: any) => (props.cells?.length ?? 0) > 0,
    isRunning: (state: any) => !!state.running,
    isCollaborative: (props: any) => !!props.collaborative,
    canEdit: (props: any) => !props.readOnly,
    hasError: (state: any) => state.error.length > 0,
  },
});

export type NotebookCell = z.infer<typeof notebookCellSchema>;
export type NotebookProps = z.infer<typeof notebookPropsSchema>;
export type NotebookState = z.infer<typeof notebookStateSchema>;
export type NotebookEvents = z.infer<typeof notebookEventsSchema>;

export const NotebookComponent = composeComponent({
  name: 'notebook',
  version: '1.0.0',
  spec: notebookSpec,
  capabilities: {
    theming: ThemingCapability,
    layouting: LayoutingCapability,
    interactive: InteractiveCapability,
    internationalizing: InternationalizingCapability,
    accessibilizing: AccessibilizingCapability,
    'data-driven': DataDrivenCapability,
    schema: SchemaCapability,
    collaborating: CollaboratingCapability,
    persisting: PersistingCapability,
    'ai-enabling': AIEnablingCapability,
  },
  defaults: {
    theming: { variant: 'notebook' },
    layouting: { kind: 'list' },
    interactive: { keyboard: true, hover: true },
    collaborating: { presence: true, cursors: true, locks: false, crdt: false },
    persisting: { snapshot: true, restore: true, sync: true, undo: true, storage: 'memory' },
    'ai-enabling': { copilot: true, hints: true, explain: true },
  },
  ai: {
    purpose: 'Edit and execute a reactive notebook of code, markdown, and output cells',
    variants: ['javascript', 'python', 'typescript', 'collaborative'],
    patterns: [
      'Queue one execution at a time per kernel',
      'Show execution counts on code cells',
      'Sync cell edits through the collaborating capability',
    ],
    antiPatterns: [
      'Do not execute a cell while another is running',
      'Do not drop unsaved cell source on remount',
      'Do not render markdown output as raw HTML without sanitizing',
    ],
    related: ['code', 'text', 'canvas', 'fractal-workspace'],
    complexity: 'complex',
    performance: { memoize: true, virtualize: true, lazyLoad: true, bundleSize: 'large' },
    accessibility: {
      roles: ['document', 'group', 'status'],
      ariaAttributes: ['label', 'describedby'],
      keyboardSupport: true,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t }) => {
    const p = props as NotebookProps;
    const s = state as NotebookState;
    return html`
      <div
        class=${theme.classes({ variant: 'notebook', kernel: p.kernel })}
        role="document"
        aria-label=${p.ariaLabel ?? t('notebook.label', { kernel: p.kernel })}
        aria-describedby=${p.ariaDescribedBy ?? ''}
        aria-busy=${s.running}
        data-collaborative=${p.collaborative || undefined}
        data-dirty=${s.dirty || undefined}
      >
        <div class=${theme.classes({ variant: 'notebook-toolbar' })} role="toolbar">
          <sg-action variant="ghost" size="sm" icon="play" ?disabled=${p.readOnly || s.running}
            @click=${() => emit('runAll', true)} aria-label=${t('notebook.runAll')}></sg-action>
          <sg-action variant="ghost" size="sm" icon="square" ?disabled=${!s.running}
            @click=${() => emit('interrupt', true)} aria-label=${t('notebook.interrupt')}></sg-action>
          <sg-action variant="ghost" size="sm" icon="plus" ?disabled=${p.readOnly}
            @click=${() => emit('add', { kind: 'code' })} aria-label=${t('notebook.addCell')}></sg-action>
          <span class=${theme.classes({ variant: 'notebook-status' })} role="status">
            ${s.running ? t('notebook.running') : t('notebook.idle')} · ${s.executionCount}
            ${p.collaborative ? ` · ${s.collaborators} ${t('notebook.collaborators')}` : ''}
          </span>
        </div>
        <ol class=${theme.classes({ variant: 'notebook-cells' })}>
          ${p.cells.map(
            (cell: NotebookCell) => html`
            <li
              class=${theme.classes({ variant: 'notebook-cell', kind: cell.kind, status: cell.status, active: s.activeCell === cell.id })}
              data-cell-id=${cell.id}
              aria-current=${s.activeCell === cell.id ? 'true' : nothing}
            >
              <span class=${theme.classes({ variant: 'notebook-prompt' })} aria-hidden="true">
                ${cell.kind === 'code' ? `[${cell.executionCount ?? ' '}]:` : 'md'}
              </span>
              ${
                cell.kind === 'output'
                  ? html`<pre class=${theme.classes({ variant: 'notebook-output' })}>${cell.output || cell.source}</pre>`
                  : html`<textarea
                    class=${theme.classes({ variant: 'notebook-source' })}
                    .value=${cell.source}
                    ?readonly=${p.readOnly}
                    rows=${Math.max(1, cell.source.split('\n').length)}
                    aria-label=${t('notebook.cell', { kind: cell.kind })}
                    @focus=${() => emit('focus', cell.id)}
                    @input=${(e: Event) => emit('change', { id: cell.id, source: (e.target as HTMLTextAreaElement).value })}
                  ></textarea>`
              }
              ${
                cell.status === 'error' && cell.output
                  ? html`<pre class=${theme.classes({ variant: 'notebook-error' })} role="alert">${cell.output}</pre>`
                  : nothing
              }
            </li>
          `
          )}
        </ol>
        ${s.error ? html`<div class=${theme.classes({ variant: 'notebook-error' })} role="alert">${s.error}</div>` : nothing}
      </div>
    `;
  },
});
