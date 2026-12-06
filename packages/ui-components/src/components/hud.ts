import { z } from 'zod';
import { AccessibilizingCapability } from '../capabilities/accessibilizing.js';
import { AIEnablingCapability } from '../capabilities/ai-enabling.js';
import { AnalyzingCapability } from '../capabilities/analyzing.js';
import { DataDrivenCapability } from '../capabilities/data-driven.js';
import { InteractiveCapability } from '../capabilities/interactive.js';
import { InternationalizingCapability } from '../capabilities/internationalizing.js';
import { LayoutingCapability } from '../capabilities/layouting.js';
import { SchemaCapability } from '../capabilities/schema.js';
import { ThemingCapability } from '../capabilities/theming.js';
import { composeComponent, defineSpec } from '../core/component.js';
import { html, nothing } from '../core/types.js';

export const hudMetricSchema = z.object({
  key: z.string(),
  label: z.string(),
  value: z.number().default(0),
  unit: z.string().default(''),
  max: z.number().optional(),
  status: z.enum(['ok', 'warn', 'critical']).default('ok'),
});

export const hudPropsSchema = z.object({
  metrics: z.array(hudMetricSchema).default([]),
  position: z.enum(['top-left', 'top-right', 'bottom-left', 'bottom-right']).default('top-right'),
  refreshInterval: z.number().int().min(0).default(1000),
  visible: z.boolean().default(true),
  compact: z.boolean().default(false),
  opacity: z.number().min(0).max(1).default(0.9),
  ariaLabel: z.string().optional(),
  ariaDescribedBy: z.string().optional(),
});

export const hudStateSchema = z.object({
  updatedAt: z.number().default(0),
  sampled: z.number().int().default(0),
  visible: z.boolean().default(true),
  status: z.enum(['ok', 'warn', 'critical']).default('ok'),
  dropped: z.number().int().default(0),
});

export const hudEventsSchema = z.object({
  sample: z.object({ metrics: z.array(hudMetricSchema), at: z.number() }),
  refresh: z.boolean(),
  visibilityChange: z.boolean(),
  threshold: z.object({ key: z.string(), status: z.enum(['ok', 'warn', 'critical']) }),
});

const worstMetricStatus = (props: HudProps): 'ok' | 'warn' | 'critical' => {
  const order = ['ok', 'warn', 'critical'] as const;
  return props.metrics.reduce<HudMetric['status']>(
    (worst, metric) =>
      order.indexOf(metric.status) > order.indexOf(worst) ? metric.status : worst,
    'ok'
  );
};

const isStaleSample = (props: HudProps, state: HudState): boolean =>
  props.refreshInterval > 0 &&
  state.updatedAt > 0 &&
  Date.now() - state.updatedAt > props.refreshInterval * 3;

export const hudSpec = defineSpec({
  props: hudPropsSchema,
  state: hudStateSchema,
  events: hudEventsSchema,
  derived: {
    isCompact: (props: any) => !!props.compact,
    isVisible: (props: any, state: any) => !!props.visible && !!state.visible,
    hasMetrics: (props: any) => props.metrics.length > 0,
    metricCount: (props: any) => props.metrics.length,
    worstStatus: (props: any) => worstMetricStatus(props as HudProps),
    isStale: (props: any, state: any) => isStaleSample(props as HudProps, state as HudState),
  },
});

export type HudMetric = z.infer<typeof hudMetricSchema>;
export type HudProps = z.infer<typeof hudPropsSchema>;
export type HudState = z.infer<typeof hudStateSchema>;
export type HudEvents = z.infer<typeof hudEventsSchema>;

export const HudComponent = composeComponent({
  name: 'hud',
  version: '1.0.0',
  spec: hudSpec,
  capabilities: {
    theming: ThemingCapability,
    layouting: LayoutingCapability,
    interactive: InteractiveCapability,
    internationalizing: InternationalizingCapability,
    accessibilizing: AccessibilizingCapability,
    analyzing: AnalyzingCapability,
    'data-driven': DataDrivenCapability,
    schema: SchemaCapability,
    'ai-enabling': AIEnablingCapability,
  },
  defaults: {
    theming: { variant: 'hud' },
    layouting: { inline: true },
    interactive: { hover: true },
    analyzing: { events: [], consent: false, sampling: 0.1 },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Display a live heads-up overlay of sampled performance and resource metrics',
    variants: ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'compact'],
    patterns: [
      'Sample metrics off the animation frame',
      'Mark stale values when the refresh interval overruns',
      'Escalate the HUD status to the worst metric status',
    ],
    antiPatterns: [
      'Do not sample faster than the refresh interval',
      'Do not block rendering for metric collection',
      'Do not show the HUD over a modal overlay',
    ],
    related: ['aspects', 'canvas3d', 'fractal-workspace', 'analyzing'],
    complexity: 'medium',
    performance: { memoize: true, virtualize: false, lazyLoad: true, bundleSize: 'small' },
    accessibility: {
      roles: ['status', 'list'],
      ariaAttributes: ['label', 'describedby', 'live'],
      keyboardSupport: false,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t }) => {
    const p = props as HudProps;
    const s = state as HudState;
    const worst = worstMetricStatus(p) as string;
    return html`
      <aside
        class=${theme.classes({ variant: 'hud', position: p.position, compact: p.compact, status: worst })}
        style=${`opacity: ${p.opacity};`}
        role="status"
        aria-live="polite"
        aria-label=${p.ariaLabel ?? t('hud.label')}
        aria-describedby=${p.ariaDescribedBy ?? ''}
        data-visible=${p.visible && s.visible ? 'true' : 'false'}
        data-stale=${isStaleSample(p, s) || undefined}
      >
        <header class=${theme.classes({ variant: 'hud-header' })}>
          <span>${t('hud.title')}</span>
          <sg-action variant="ghost" size="sm" icon=${s.visible ? 'eye-off' : 'eye'}
            @click=${() => emit('visibilityChange', !s.visible)}
            aria-label=${t('hud.toggle')}></sg-action>
        </header>
        <ul class=${theme.classes({ variant: 'hud-metrics' })} role="list">
          ${p.metrics.map(
            (metric: HudMetric) => html`
            <li class=${theme.classes({ variant: 'hud-metric', status: metric.status })} role="listitem">
              <span class=${theme.classes({ variant: 'hud-metric-label' })}>${metric.label}</span>
              <span class=${theme.classes({ variant: 'hud-metric-value' })}>
                ${metric.value}${metric.unit}
              </span>
              ${
                typeof metric.max === 'number' && metric.max > 0
                  ? html`<meter
                    class=${theme.classes({ variant: 'hud-meter' })}
                    min="0" max=${metric.max} value=${Math.min(metric.value, metric.max)}
                    aria-label=${metric.label}></meter>`
                  : nothing
              }
            </li>
          `
          )}
        </ul>
        ${
          p.metrics.length === 0
            ? html`<div class=${theme.classes({ variant: 'hud-empty' })}>${t('hud.empty')}</div>`
            : nothing
        }
        <footer class=${theme.classes({ variant: 'hud-footer' })}>
          ${s.dropped > 0 ? html`<span>${s.dropped} ${t('hud.dropped')}</span>` : nothing}
          <span>${s.updatedAt > 0 ? new Date(s.updatedAt).toLocaleTimeString() : t('hud.never')}</span>
        </footer>
      </aside>
    `;
  },
});
