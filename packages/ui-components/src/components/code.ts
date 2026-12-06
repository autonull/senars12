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

export const codePropsSchema = z.object({
  code: z.string().default(''),
  language: z.string().default('text'),
  filename: z.string().optional(),
  lineNumbers: z.boolean().default(true),
  startLine: z.number().int().positive().default(1),
  highlight: z.array(z.number().int().positive()).default([]),
  highlightRange: z
    .object({ from: z.number().int().positive(), to: z.number().int().positive() })
    .optional(),
  copyable: z.boolean().default(false),
  wrap: z.boolean().default(false),
  tabSize: z.number().int().min(1).max(8).default(2),
  maxHeight: z.string().optional(),
  ariaLabel: z.string().optional(),
});

export const codeStateSchema = z.object({
  copied: z.boolean().default(false),
  focused: z.boolean().default(false),
  hovered: z.boolean().default(false),
});

export const codeEventsSchema = z.object({
  copy: z.string(),
  focus: z.boolean(),
  hover: z.boolean(),
  lineClick: z.number(),
});

export const codeSpec = defineSpec({
  props: codePropsSchema,
  state: codeStateSchema,
  events: codeEventsSchema,
  derived: {
    lines: (props: any) =>
      typeof props.code === 'string' && props.code.length > 0 ? props.code.split('\n') : [],
    lineCount: (props: any) =>
      typeof props.code === 'string' && props.code.length > 0 ? props.code.split('\n').length : 0,
    hasFilename: (props: any) => typeof props.filename === 'string' && props.filename.length > 0,
    isHighlighted: (props: any) => (line: number) => {
      if (Array.isArray(props.highlight) && props.highlight.includes(line)) return true;
      const range = props.highlightRange;
      return !!range && line >= range.from && line <= range.to;
    },
  },
});

export type CodeProps = z.infer<typeof codePropsSchema>;
export type CodeState = z.infer<typeof codeStateSchema>;
export type CodeEvents = z.infer<typeof codeEventsSchema>;

export const CodeComponent = composeComponent({
  name: 'code',
  version: '1.0.0',
  spec: codeSpec,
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
    theming: { variant: 'code', size: 'sm' },
    layouting: { inline: false },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Display source code with syntax, line numbers, and highlighting',
    variants: ['inline', 'block', 'diff', 'terminal'],
    patterns: [
      'Specify language for syntax highlighting',
      'Use line numbers for multi-line snippets',
      'Highlight the current or changed lines',
      'Make copyable for developer ergonomics',
      'Constrain maxHeight for long files',
    ],
    antiPatterns: [
      'Do not render untrusted code with script tags',
      'Do not paginate code blocks without copy affordance',
      'Do not use as an editable field (use code-editor)',
    ],
    related: ['code-view', 'diff', 'text', 'token'],
    complexity: 'medium',
    performance: { memoize: true, virtualize: false, lazyLoad: true, bundleSize: 'medium' },
    accessibility: {
      roles: ['code', 'figure'],
      ariaAttributes: ['label', 'describedby'],
      keyboardSupport: true,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t, ai }) => {
    const codeProps = props as CodeProps;
    const codeState = state as CodeState;
    const lines = codeProps.code.length > 0 ? codeProps.code.split('\n') : [];
    const highlight = new Set([...(codeProps.highlight ?? [])]);
    const range = codeProps.highlightRange;

    const isHighlighted = (line: number): boolean =>
      highlight.has(line) || (!!range && line >= range.from && line <= range.to);

    const copyLabel = codeState.copied ? t('code.copied') : t('code.copy');

    const style = codeProps.maxHeight
      ? `max-height: ${codeProps.maxHeight}; overflow: auto;`
      : undefined;

    return html`
      <figure
        class=${theme.classes({ variant: 'code', language: codeProps.language, wrap: codeProps.wrap })}
        aria-label=${codeProps.ariaLabel ?? t('code.label', { language: codeProps.language })}
        @focus=${() => emit('focus', true)}
        @blur=${() => emit('focus', false)}
        @mouseenter=${() => emit('hover', true)}
        @mouseleave=${() => emit('hover', false)}
      >
        ${
          codeProps.filename
            ? html`
          <figcaption class=${theme.classes({ variant: 'code-header' })}>
            <span class=${theme.classes({ variant: 'code-filename' })}>${codeProps.filename}</span>
            <span class=${theme.classes({ variant: 'code-language' })}>${codeProps.language}</span>
            ${
              codeProps.copyable
                ? html`
              <button
                class=${theme.classes({ variant: 'code-copy' })}
                type="button"
                aria-label=${copyLabel}
                @click=${() => emit('copy', codeProps.code)}
              >${copyLabel}</button>
            `
                : nothing
            }
          </figcaption>
        `
            : nothing
        }
        <pre class=${theme.classes({ variant: 'code-body' })} style=${style}>
          <code class=${theme.classes({ variant: 'code-code' })} data-language=${codeProps.language} data-tab-size=${codeProps.tabSize}>
            ${lines.map((line, index) => {
              const lineNumber = codeProps.startLine + index;
              return html`
                <span
                  class=${theme.classes({ variant: 'code-line', highlighted: isHighlighted(lineNumber) })}
                  data-line=${lineNumber}
                  @click=${() => emit('lineClick', lineNumber)}
                >
                  ${codeProps.lineNumbers ? html`<span class=${theme.classes({ variant: 'code-line-number' })} aria-hidden="true">${lineNumber}</span>` : nothing}
                  <span class=${theme.classes({ variant: 'code-line-content' })}>${line || ' '}</span>
                </span>
              `;
            })}
          </code>
        </pre>
      </figure>
    `;
  },
});
