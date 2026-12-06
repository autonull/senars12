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

export const aspectSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(['cognitive', 'perceptual', 'social', 'technical']).default('cognitive'),
  weight: z.number().min(0).max(1).default(0.5),
  enabled: z.boolean().default(true),
  description: z.string().optional(),
  color: z.string().optional(),
});

export const aspectsPropsSchema = z.object({
  aspects: z.array(aspectSchema).default([]),
  taxonomy: z.enum(['cognitive', 'perceptual', 'social', 'technical', 'mixed']).default('mixed'),
  groupBy: z.enum(['kind', 'enabled', 'none']).default('kind'),
  sort: z.enum(['name', 'weight', 'kind']).default('weight'),
  filter: z.string().default(''),
  ariaLabel: z.string().optional(),
  ariaDescribedBy: z.string().optional(),
});

export const aspectsStateSchema = z.object({
  active: z.string().optional(),
  hovered: z.string().optional(),
  query: z.string().default(''),
  collapsed: z.array(z.string()).default([]),
  changed: z.boolean().default(false),
});

export const aspectsEventsSchema = z.object({
  select: z.object({ id: z.string(), enabled: z.boolean() }),
  toggle: z.object({ id: z.string(), enabled: z.boolean() }),
  reorder: z.object({ id: z.string(), index: z.number().int() }),
  filter: z.string(),
  hover: z.object({ id: z.string(), hovering: z.boolean() }),
  collapse: z.string(),
});

const totalAspectWeight = (props: AspectsProps): number =>
  props.aspects.reduce((sum, aspect) => sum + (aspect.enabled ? aspect.weight : 0), 0);

const groupAspects = (props: AspectsProps): Record<string, Aspect[]> => {
  if (props.groupBy === 'none') return { all: props.aspects };
  if (props.groupBy === 'enabled') {
    return {
      enabled: props.aspects.filter((aspect) => aspect.enabled),
      disabled: props.aspects.filter((aspect) => !aspect.enabled),
    };
  }
  return props.aspects.reduce<Record<string, Aspect[]>>((groups, aspect) => {
    const bucket = groups[aspect.kind] ?? [];
    bucket.push(aspect);
    groups[aspect.kind] = bucket;
    return groups;
  }, {});
};

export const aspectsSpec = defineSpec({
  props: aspectsPropsSchema,
  state: aspectsStateSchema,
  events: aspectsEventsSchema,
  derived: {
    enabledAspects: (props: any) => props.aspects.filter((a: any) => a.enabled),
    activeAspect: (props: any, state: any) => props.aspects.find((a: any) => a.id === state.active),
    aspectCount: (props: any) => props.aspects.length,
    enabledCount: (props: any) => props.aspects.filter((a: any) => a.enabled).length,
    totalWeight: (props: any) => totalAspectWeight(props as AspectsProps),
    grouped: (props: any) => groupAspects(props as AspectsProps),
  },
});

export type Aspect = z.infer<typeof aspectSchema>;
export type AspectsProps = z.infer<typeof aspectsPropsSchema>;
export type AspectsState = z.infer<typeof aspectsStateSchema>;
export type AspectsEvents = z.infer<typeof aspectsEventsSchema>;

export const AspectsComponent = composeComponent({
  name: 'aspects',
  version: '1.0.0',
  spec: aspectsSpec,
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
    theming: { variant: 'aspects' },
    layouting: { kind: 'list' },
    interactive: { keyboard: true, hover: true },
    'data-driven': { validate: true, transform: true },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Enumerate, weight, and toggle grouped cognitive or perceptual aspects',
    variants: ['cognitive', 'perceptual', 'social', 'technical', 'mixed'],
    patterns: [
      'Group by kind and sort by descending weight',
      'Keep enabled aspects above the fold',
      'Expose the total enabled weight for scoring',
    ],
    antiPatterns: [
      'Do not change aspect weights silently',
      'Do not drop disabled aspects from the source list',
      'Do not render an empty taxonomy group',
    ],
    related: ['field', 'graph', 'hud', 'fractal-workspace'],
    complexity: 'medium',
    performance: { memoize: true, virtualize: true, lazyLoad: false, bundleSize: 'small' },
    accessibility: {
      roles: ['list', 'listitem', 'switch'],
      ariaAttributes: ['label', 'describedby', 'checked'],
      keyboardSupport: true,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t }) => {
    const p = props as AspectsProps;
    const s = state as AspectsState;
    const groups = groupAspects(p);
    return html`
      <div
        class=${theme.classes({ variant: 'aspects', taxonomy: p.taxonomy, groupBy: p.groupBy })}
        role="list"
        aria-label=${p.ariaLabel ?? t('aspects.label', { taxonomy: p.taxonomy })}
        aria-describedby=${p.ariaDescribedBy ?? ''}
        data-total-weight=${totalAspectWeight(p)}
      >
        ${Object.entries(groups).map(
          ([group, items]) => html`
          <section class=${theme.classes({ variant: 'aspects-group', group })} aria-label=${group}>
            <header class=${theme.classes({ variant: 'aspects-group-header' })}>
              <span>${group}</span>
              <span>${items.length}</span>
            </header>
            <ul class=${theme.classes({ variant: 'aspects-list' })}>
              ${items.map(
                (aspect: Aspect) => html`
                <li
                  class=${theme.classes({ variant: 'aspect', kind: aspect.kind, enabled: aspect.enabled, active: s.active === aspect.id })}
                  role="listitem"
                  aria-current=${s.active === aspect.id ? 'true' : nothing}
                  @mouseenter=${() => emit('hover', { id: aspect.id, hovering: true })}
                  @mouseleave=${() => emit('hover', { id: aspect.id, hovering: false })}
                >
                  <button
                    type="button"
                    role="switch"
                    aria-checked=${aspect.enabled ? 'true' : 'false'}
                    class=${theme.classes({ variant: 'aspect-toggle' })}
                    @click=${() => emit('select', { id: aspect.id, enabled: !aspect.enabled })}
                  >
                    <span class=${theme.classes({ variant: 'aspect-name' })}>${aspect.name}</span>
                    <span class=${theme.classes({ variant: 'aspect-weight' })}>${Math.round(aspect.weight * 100)}%</span>
                  </button>
                  ${
                    aspect.description
                      ? html`<p class=${theme.classes({ variant: 'aspect-description' })}>${aspect.description}</p>`
                      : nothing
                  }
                </li>
              `
              )}
            </ul>
          </section>
        `
        )}
        ${
          p.aspects.length === 0
            ? html`<sg-placeholder variant="empty" message=${t('aspects.empty')}></sg-placeholder>`
            : nothing
        }
      </div>
    `;
  },
});
