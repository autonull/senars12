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

export const microChartPropsSchema = z.object({
  data: z.array(z.number()).default([]),
  type: z.enum(['line', 'area', 'bar']).default('line'),
  width: z.number().int().positive().default(80),
  height: z.number().int().positive().default(24),
  min: z.number().optional(),
  max: z.number().optional(),
  variant: z.enum(['positive', 'negative', 'neutral', 'auto']).default('auto'),
  showTrend: z.boolean().default(true),
  showLast: z.boolean().default(false),
  ariaLabel: z.string().optional(),
});

export const microChartStateSchema = z.object({
  hoveredIndex: z.number().int().default(-1),
});

export const microChartEventsSchema = z.object({
  pointHover: z.number().int().nullable(),
  click: z.custom<MouseEvent>(
    (value) => typeof MouseEvent !== 'undefined' && value instanceof MouseEvent
  ),
});

export const microChartSpec = defineSpec({
  props: microChartPropsSchema,
  state: microChartStateSchema,
  events: microChartEventsSchema,
  derived: {
    isEmpty: (props: any) => !Array.isArray(props.data) || props.data.length < 2,
    values: (props: any) =>
      Array.isArray(props.data) ? props.data.map((v: unknown) => Number(v) || 0) : [],
    minValue: (props: any) => {
      const values = Array.isArray(props.data)
        ? props.data.map((v: unknown) => Number(v) || 0)
        : [];
      if (values.length === 0) return 0;
      return values.reduce((m: number, v: number) => Math.min(m, v), values[0]);
    },
    maxValue: (props: any) => {
      const values = Array.isArray(props.data)
        ? props.data.map((v: unknown) => Number(v) || 0)
        : [];
      if (values.length === 0) return 0;
      return values.reduce((m: number, v: number) => Math.max(m, v), values[0]);
    },
    trend: (props: any) => {
      const values = Array.isArray(props.data)
        ? props.data.map((v: unknown) => Number(v) || 0)
        : [];
      if (values.length < 2) return 0;
      return values[values.length - 1] - values[0];
    },
    last: (props: any) => {
      const values = Array.isArray(props.data)
        ? props.data.map((v: unknown) => Number(v) || 0)
        : [];
      return values.length > 0 ? values[values.length - 1] : 0;
    },
  },
});

export type MicroChartProps = z.infer<typeof microChartPropsSchema>;
export type MicroChartState = z.infer<typeof microChartStateSchema>;
export type MicroChartEvents = z.infer<typeof microChartEventsSchema>;

export const MicroChartComponent = composeComponent({
  name: 'micro-chart',
  version: '1.0.0',
  spec: microChartSpec,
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
    theming: { variant: 'micro-chart' },
    layouting: { inline: true },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Show a compact sparkline trend inline with metrics or tables',
    variants: ['line', 'area', 'bar'],
    patterns: [
      'Pair with numeric value and delta for KPIs',
      'Use area for cumulative metrics',
      'Use auto variant to color by trend direction',
      'Keep within 24-48px height for inline placement',
    ],
    antiPatterns: [
      'Do not use sparklines for precise readings',
      'Do not omit context (units, period) for dashboards',
    ],
    related: ['chart', 'stat', 'metric', 'table'],
    complexity: 'simple',
    performance: { memoize: true, virtualize: false, lazyLoad: false, bundleSize: 'small' },
    accessibility: {
      roles: ['img'],
      ariaAttributes: ['label', 'describedby'],
      keyboardSupport: false,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t, ai }) => {
    const microProps = props as MicroChartProps;
    const values = microProps.data.map((v) => Number(v) || 0);
    const firstValue = values[0] ?? 0;
    const lastValue = values[values.length - 1] ?? 0;
    const min =
      microProps.min ??
      (values.length > 0 ? values.reduce((m, v) => Math.min(m, v), firstValue) : 0);
    const max =
      microProps.max ??
      (values.length > 0 ? values.reduce((m, v) => Math.max(m, v), firstValue) : 0);
    const span = max - min || 1;
    const trend = values.length >= 2 ? lastValue - firstValue : 0;
    const trendClass =
      microProps.variant === 'auto' ? (trend >= 0 ? 'positive' : 'negative') : microProps.variant;

    const toY = (value: number) => microProps.height - ((value - min) / span) * microProps.height;
    const stepX = microProps.width / Math.max(1, values.length - 1 || 1);
    const points = values
      .map((value, index) => `${(index * stepX).toFixed(2)},${toY(value).toFixed(2)}`)
      .join(' ');
    const areaPoints = `0,${microProps.height} ${points} ${(microProps.width).toFixed(2)},${microProps.height}`;

    return html`
      <figure
        class=${theme.classes({ variant: 'micro-chart', type: microProps.type, trend: trendClass })}
        role="img"
        aria-label=${microProps.ariaLabel ?? t('microChart.label', { trend })}
        @click=${(e: MouseEvent) => emit('click', e)}
      >
        <svg
          class=${theme.classes({ variant: 'micro-chart-svg' })}
          width=${microProps.width}
          height=${microProps.height}
          viewBox=${`0 0 ${microProps.width} ${microProps.height}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          ${
            microProps.type === 'area'
              ? html`<polygon class=${theme.classes({ variant: 'micro-chart-area' })} points=${areaPoints} />`
              : nothing
          }
          ${
            microProps.type === 'bar'
              ? values.map((value, index) => {
                  const barWidth = Math.max(1, microProps.width / values.length - 1);
                  const y = toY(value);
                  return html`<rect class=${theme.classes({ variant: 'micro-chart-bar' })} x=${index * (microProps.width / values.length)} y=${y} width=${barWidth} height=${microProps.height - y} />`;
                })
              : html`<polyline class=${theme.classes({ variant: 'micro-chart-line' })} points=${points} fill="none" />`
          }
          ${
            values.length > 0 && microProps.type !== 'bar'
              ? html`<circle class=${theme.classes({ variant: 'micro-chart-last' })} cx=${(values.length - 1) * stepX} cy=${toY(lastValue)} r="1.5" />`
              : nothing
          }
        </svg>
        ${
          microProps.showTrend
            ? html`
          <span class=${theme.classes({ variant: 'micro-chart-trend', trend: trendClass })} aria-hidden="true">
            ${trend >= 0 ? '▲' : '▼'}
          </span>
        `
            : nothing
        }
        ${microProps.showLast ? html`<span class=${theme.classes({ variant: 'micro-chart-last-value' })}>${values[values.length - 1] ?? 0}</span>` : nothing}
      </figure>
    `;
  },
});
