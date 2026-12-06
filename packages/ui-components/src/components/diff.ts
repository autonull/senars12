import { z } from 'zod';
import { AccessibilizingCapability } from '../capabilities/accessibilizing.js';
import { AIEnablingCapability } from '../capabilities/ai-enabling.js';
import { DataDrivenCapability } from '../capabilities/data-driven.js';
import { InternationalizingCapability } from '../capabilities/internationalizing.js';
import { LayoutingCapability } from '../capabilities/layouting.js';
import { SchemaCapability } from '../capabilities/schema.js';
import { ThemingCapability } from '../capabilities/theming.js';
import { composeComponent, defineSpec } from '../core/component.js';
import { html, nothing } from '../core/types.js';

export const diffLineSchema = z.object({
  type: z.enum(['add', 'remove', 'context']),
  content: z.string().default(''),
  oldLineNumber: z.number().int().positive().optional(),
  newLineNumber: z.number().int().positive().optional(),
});

export const diffHunkSchema = z.object({
  header: z.string().default(''),
  lines: z.array(diffLineSchema).default([]),
});

export const diffPropsSchema = z.object({
  hunks: z.array(diffHunkSchema).default([]),
  filename: z.string().optional(),
  language: z.string().default('text'),
  view: z.enum(['unified', 'split']).default('unified'),
  showLineNumbers: z.boolean().default(true),
  wrap: z.boolean().default(false),
  collapsed: z.boolean().default(false),
  ariaLabel: z.string().optional(),
});

export const diffStateSchema = z.object({
  expanded: z.boolean().default(true),
  focused: z.boolean().default(false),
});

export const diffEventsSchema = z.object({
  toggle: z.boolean(),
  lineClick: diffLineSchema,
  collapseChange: z.boolean(),
});

export const diffSpec = defineSpec({
  props: diffPropsSchema,
  state: diffStateSchema,
  events: diffEventsSchema,
  derived: {
    isEmpty: (props: any) => !Array.isArray(props.hunks) || props.hunks.length === 0,
    additions: (props: any) =>
      Array.isArray(props.hunks)
        ? props.hunks.reduce(
            (sum: number, hunk: any) =>
              sum + (hunk.lines?.filter((l: any) => l.type === 'add').length ?? 0),
            0
          )
        : 0,
    deletions: (props: any) =>
      Array.isArray(props.hunks)
        ? props.hunks.reduce(
            (sum: number, hunk: any) =>
              sum + (hunk.lines?.filter((l: any) => l.type === 'remove').length ?? 0),
            0
          )
        : 0,
    isSplit: (props: any) => props.view === 'split',
    hasFilename: (props: any) => typeof props.filename === 'string' && props.filename.length > 0,
  },
});

export type DiffLine = z.infer<typeof diffLineSchema>;
export type DiffHunk = z.infer<typeof diffHunkSchema>;
export type DiffProps = z.infer<typeof diffPropsSchema>;
export type DiffState = z.infer<typeof diffStateSchema>;
export type DiffEvents = z.infer<typeof diffEventsSchema>;

export const DiffComponent = composeComponent({
  name: 'diff',
  version: '1.0.0',
  spec: diffSpec,
  capabilities: {
    theming: ThemingCapability,
    layouting: LayoutingCapability,
    internationalizing: InternationalizingCapability,
    accessibilizing: AccessibilizingCapability,
    'data-driven': DataDrivenCapability,
    schema: SchemaCapability,
    'ai-enabling': AIEnablingCapability,
  },
  defaults: {
    theming: { variant: 'diff' },
    layouting: { inline: false },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Display code changes with added and removed lines for review',
    variants: ['unified', 'split', 'inline'],
    patterns: [
      'Use unified view for compact reviews',
      'Use split view for larger changes',
      'Show line numbers on both old and new sides',
      'Collapse unchanged context for long files',
    ],
    antiPatterns: [
      'Do not render diffs without line references',
      'Do not hide removed lines in review UI',
      'Do not auto-apply a diff without confirmation',
    ],
    related: ['code', 'code-view', 'diff-view'],
    complexity: 'medium',
    performance: { memoize: true, virtualize: true, lazyLoad: true, bundleSize: 'medium' },
    accessibility: {
      roles: ['table', 'region'],
      ariaAttributes: ['label', 'describedby'],
      keyboardSupport: true,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t, ai }) => {
    const diffProps = props as DiffProps;
    const diffState = state as DiffState;
    const additions = diffProps.hunks.reduce(
      (sum, hunk) => sum + hunk.lines.filter((l) => l.type === 'add').length,
      0
    );
    const deletions = diffProps.hunks.reduce(
      (sum, hunk) => sum + hunk.lines.filter((l) => l.type === 'remove').length,
      0
    );

    return html`
      <section
        class=${theme.classes({ variant: 'diff', view: diffProps.view, collapsed: !diffState.expanded })}
        role="region"
        aria-label=${diffProps.ariaLabel ?? (diffProps.filename ? t('diff.label', { filename: diffProps.filename }) : t('diff.changes'))}
        @focus=${() => emit('focus', true)}
        @blur=${() => emit('focus', false)}
      >
        ${
          diffProps.filename || diffProps.collapsed
            ? html`
          <header class=${theme.classes({ variant: 'diff-header' })}>
            ${diffProps.filename ? html`<span class=${theme.classes({ variant: 'diff-filename' })}>${diffProps.filename}</span>` : nothing}
            <span class=${theme.classes({ variant: 'diff-stat-add' })} aria-label=${t('diff.additions', { count: additions })}>+${additions}</span>
            <span class=${theme.classes({ variant: 'diff-stat-remove' })} aria-label=${t('diff.deletions', { count: deletions })}>−${deletions}</span>
            ${
              diffProps.collapsed
                ? html`
              <button
                class=${theme.classes({ variant: 'diff-toggle' })}
                type="button"
                aria-expanded=${diffState.expanded}
                @click=${() => {
                  emit('toggle', !diffState.expanded);
                  emit('collapseChange', !diffState.expanded);
                }}
              >${diffState.expanded ? t('diff.collapse') : t('diff.expand')}</button>
            `
                : nothing
            }
          </header>
        `
            : nothing
        }

        ${
          diffState.expanded
            ? html`
          <div class=${theme.classes({ variant: 'diff-body' })}>
            ${
              diffProps.hunks.length === 0
                ? html`<p class=${theme.classes({ variant: 'diff-empty' })}>${t('diff.empty')}</p>`
                : diffProps.hunks.map(
                    (hunk, hunkIndex) => html`
                <div class=${theme.classes({ variant: 'diff-hunk' })} role="rowgroup">
                  <div class=${theme.classes({ variant: 'diff-hunk-header' })}>${hunk.header}</div>
                  <table class=${theme.classes({ variant: 'diff-table' })} role="presentation">
                    <tbody>
                      ${hunk.lines.map(
                        (line, lineIndex) => html`
                        <tr
                          class=${theme.classes({ variant: 'diff-line', add: line.type === 'add', remove: line.type === 'remove', wrap: diffProps.wrap })}
                          role="row"
                          data-hunk=${hunkIndex}
                          data-line=${lineIndex}
                          @click=${() => emit('lineClick', line)}
                        >
                          <td class=${theme.classes({ variant: 'diff-marker' })} aria-hidden="true">${line.type === 'add' ? '+' : line.type === 'remove' ? '−' : ' '}</td>
                          ${
                            diffProps.showLineNumbers
                              ? html`
                            <td class=${theme.classes({ variant: 'diff-line-number' })} aria-hidden="true">${line.oldLineNumber ?? ''}</td>
                            <td class=${theme.classes({ variant: 'diff-line-number' })} aria-hidden="true">${line.newLineNumber ?? ''}</td>
                          `
                              : nothing
                          }
                          <td class=${theme.classes({ variant: 'diff-line-content' })}><code>${line.content || ' '}</code></td>
                        </tr>
                      `
                      )}
                    </tbody>
                  </table>
                </div>
              `
                  )
            }
          </div>
        `
            : nothing
        }
      </section>
    `;
  },
});
