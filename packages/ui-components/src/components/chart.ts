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
import { RenderingCapability } from '../core/renderer.js';
import { html, nothing } from '../core/types.js';

const dataPointSchema = z.object({
  label: z.string(),
  value: z.number(),
  color: z.string().optional(),
  group: z.string().optional(),
});

export const chartPropsSchema = z.object({
  type: z.enum(['bar', 'line', 'area', 'pie', 'donut', 'scatter']).default('bar'),
  data: z.array(dataPointSchema).default([]),
  series: z
    .array(
      z.object({
        name: z.string(),
        data: z.array(z.number()).default([]),
        color: z.string().optional(),
      })
    )
    .default([]),
  xAxisLabel: z.string().optional(),
  yAxisLabel: z.string().optional(),
  showLegend: z.boolean().default(true),
  showTooltip: z.boolean().default(true),
  showGrid: z.boolean().default(true),
  stacked: z.boolean().default(false),
  animate: z.boolean().default(true),
  ariaLabel: z.string().optional(),
});

export const chartStateSchema = z.object({
  hoveredIndex: z.number().int().default(-1),
  focused: z.boolean().default(false),
  ready: z.boolean().default(false),
});

export const chartEventsSchema = z.object({
  dataPointClick: z.object({ label: z.string(), value: z.number(), index: z.number() }),
  dataPointHover: z.number().int().nullable(),
  legendToggle: z.string(),
  ready: z.boolean(),
});

export const chartSpec = defineSpec({
  props: chartPropsSchema,
  state: chartStateSchema,
  events: chartEventsSchema,
  derived: {
    isEmpty: (props: any) => !Array.isArray(props.data) || props.data.length === 0,
    maxValue: (props: any) =>
      Array.isArray(props.data)
        ? props.data.reduce((max: number, p: any) => Math.max(max, Number(p.value) || 0), 0)
        : 0,
    minValue: (props: any) =>
      Array.isArray(props.data) && props.data.length > 0
        ? props.data.reduce((min: number, p: any) => Math.min(min, Number(p.value) || 0), Infinity)
        : 0,
    labels: (props: any) => (Array.isArray(props.data) ? props.data.map((p: any) => p.label) : []),
    values: (props: any) =>
      Array.isArray(props.data) ? props.data.map((p: any) => Number(p.value) || 0) : [],
    total: (props: any) =>
      Array.isArray(props.data)
        ? props.data.reduce((sum: number, p: any) => sum + (Number(p.value) || 0), 0)
        : 0,
  },
});

export type ChartDataPoint = z.infer<typeof dataPointSchema>;
export type ChartProps = z.infer<typeof chartPropsSchema>;
export type ChartState = z.infer<typeof chartStateSchema>;
export type ChartEvents = z.infer<typeof chartEventsSchema>;

export const ChartComponent = composeComponent({
  name: 'chart',
  version: '1.0.0',
  spec: chartSpec,
  capabilities: {
    theming: ThemingCapability,
    layouting: LayoutingCapability,
    interactive: InteractiveCapability,
    internationalizing: InternationalizingCapability,
    accessibilizing: AccessibilizingCapability,
    rendering: RenderingCapability,
    'data-driven': DataDrivenCapability,
    schema: SchemaCapability,
    'ai-enabling': AIEnablingCapability,
  },
  defaults: {
    theming: { variant: 'chart' },
    layouting: { inline: false },
    interactive: { keyboard: true },
    rendering: { backend: 'svg', projection: '2d' },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Visualize quantitative data as bars, lines, areas, or pie slices',
    variants: ['bar', 'line', 'area', 'pie', 'donut', 'scatter'],
    patterns: [
      'Use bar for comparisons across categories',
      'Use line/area for trends over time',
      'Use pie/donut for part-to-whole with few categories',
      'Label axes and include units',
      'Use stacked only when sub-totals are meaningful',
    ],
    antiPatterns: [
      'Do not use 3D charts for flat data',
      'Do not truncate the y-axis for misleading comparisons',
      'Do not exceed 7 categories in a pie chart',
      'Do not use charts without accessible descriptions',
    ],
    related: ['micro-chart', 'sparkline', 'graph', 'table'],
    complexity: 'complex',
    performance: { memoize: true, virtualize: true, lazyLoad: true, bundleSize: 'large' },
    accessibility: {
      roles: ['img', 'figure'],
      ariaAttributes: ['label', 'describedby'],
      keyboardSupport: true,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t, ai }) => {
    const chartProps = props as ChartProps;
    const values = chartProps.data.map((p) => Number(p.value) || 0);
    const max = values.reduce((m, v) => Math.max(m, v), 0) || 1;
    const min = values.length > 0 ? values.reduce((m, v) => Math.min(m, v), values[0] ?? 0) : 0;
    const range = max - min || 1;

    const renderBars = () => {
      const barWidth = 100 / Math.max(1, values.length);
      return values.map((value, index) => {
        const height = ((value - min) / range) * 100;
        const point = chartProps.data[index] ?? { label: '', value };
        return html`
          <rect
            class=${theme.classes({ variant: 'chart-bar', point: point.color })}
            x=${index * barWidth}
            y=${100 - height}
            width=${barWidth * 0.8}
            height=${height}
            role="presentation"
            data-index=${index}
            @click=${() => emit('dataPointClick', { label: point.label, value, index })}
            @mouseenter=${() => emit('dataPointHover', index)}
            @mouseleave=${() => emit('dataPointHover', null)}
          >
            <title>${point.label}: ${value}</title>
          </rect>
        `;
      });
    };

    const renderLine = () => {
      if (values.length === 0) return nothing;
      const stepX = 100 / Math.max(1, values.length - 1 || 1);
      const points = values
        .map((value, index) => {
          const x = index * stepX;
          const y = 100 - ((value - min) / range) * 100;
          return `${x},${y}`;
        })
        .join(' ');
      return html`<polyline class=${theme.classes({ variant: 'chart-line' })} points=${points} fill="none" />`;
    };

    const renderPie = () => {
      const total = values.reduce((sum, v) => sum + v, 0) || 1;
      let accumulated = 0;
      const radius = 40;
      const cx = 50;
      const cy = 50;
      const inner = chartProps.type === 'donut' ? 20 : 0;
      return values.map((value, index) => {
        const startAngle = (accumulated / total) * Math.PI * 2 - Math.PI / 2;
        accumulated += value;
        const endAngle = (accumulated / total) * Math.PI * 2 - Math.PI / 2;
        const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
        const x1 = cx + radius * Math.cos(startAngle);
        const y1 = cy + radius * Math.sin(startAngle);
        const x2 = cx + radius * Math.cos(endAngle);
        const y2 = cy + radius * Math.sin(endAngle);
        const x3 = cx + inner * Math.cos(endAngle);
        const y3 = cy + inner * Math.sin(endAngle);
        const x4 = cx + inner * Math.cos(startAngle);
        const y4 = cy + inner * Math.sin(startAngle);
        const path =
          inner > 0
            ? `M ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} L ${x3} ${y3} A ${inner} ${inner} 0 ${largeArc} 0 ${x4} ${y4} Z`
            : `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`;
        return html`
          <path
            class=${theme.classes({ variant: 'chart-slice', point: chartProps.data[index]?.color })}
            d=${path}
            data-index=${index}
            role="presentation"
            @click=${() => emit('dataPointClick', { label: chartProps.data[index]?.label ?? '', value, index })}
            @mouseenter=${() => emit('dataPointHover', index)}
            @mouseleave=${() => emit('dataPointHover', null)}
          >
            <title>${chartProps.data[index]?.label ?? ''}: ${value}</title>
          </path>
        `;
      });
    };

    const isPie = chartProps.type === 'pie' || chartProps.type === 'donut';

    return html`
      <figure
        class=${theme.classes({ variant: 'chart', type: chartProps.type })}
        role="figure"
        aria-label=${chartProps.ariaLabel ?? t('chart.label', { type: chartProps.type })}
      >
        ${
          chartProps.showLegend
            ? html`
          <figcaption class=${theme.classes({ variant: 'chart-legend' })}>
            ${chartProps.data.map(
              (point, index) => html`
              <span class=${theme.classes({ variant: 'chart-legend-item', point: point.color })}>
                <span class=${theme.classes({ variant: 'chart-swatch' })} aria-hidden="true"></span>
                ${point.label}
              </span>
            `
            )}
          </figcaption>
        `
            : nothing
        }
        <svg
          class=${theme.classes({ variant: 'chart-canvas' })}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          role="img"
          aria-label=${chartProps.ariaLabel ?? t('chart.label', { type: chartProps.type })}
        >
          ${isPie ? renderPie() : chartProps.type === 'bar' ? renderBars() : renderLine()}
        </svg>
        ${chartProps.data.length === 0 ? html`<p class=${theme.classes({ variant: 'chart-empty' })}>${t('chart.empty')}</p>` : nothing}
      </figure>
    `;
  },
});
