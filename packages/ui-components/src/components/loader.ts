import { z } from 'zod';
import { AccessibilizingCapability } from '../capabilities/accessibilizing.js';
import { AIEnablingCapability } from '../capabilities/ai-enabling.js';
import { AnimatingCapability } from '../capabilities/animating.js';
import { DataDrivenCapability } from '../capabilities/data-driven.js';
import { SchemaCapability } from '../capabilities/schema.js';
import { ThemingCapability } from '../capabilities/theming.js';
import { composeComponent, defineSpec } from '../core/component.js';
import type { Component, Spec } from '../core/types.js';
import { html, nothing } from '../core/types.js';

export const loaderPropsSchema = z.object({
  variant: z.enum(['spinner', 'dots', 'pulse', 'bar', 'skeleton']).default('spinner'),
  size: z.enum(['xs', 'sm', 'md', 'lg', 'xl']).default('md'),
  color: z.enum(['primary', 'secondary', 'neutral', 'inherit']).default('primary'),
  label: z.string().optional(),
  inline: z.boolean().default(false),
  overlay: z.boolean().default(false),
  progress: z.number().min(0).max(100).optional(),
  indeterminate: z.boolean().default(true),
  speed: z.number().positive().default(1),
  ariaLabel: z.string().optional(),
  ariaLive: z.enum(['polite', 'assertive', 'off']).default('polite'),
});

export const loaderStateSchema = z.object({
  visible: z.boolean().default(true),
  progress: z.number().min(0).max(100).optional(),
});

export const loaderEventsSchema = z.object({
  complete: z.void(),
  cancel: z.void(),
});

export const loaderSpec = defineSpec({
  props: loaderPropsSchema,
  state: loaderStateSchema,
  events: loaderEventsSchema,
  derived: {
    isIndeterminate: (state: any, props: any) =>
      props.indeterminate && props.progress === undefined,
    showProgress: (props: any) => props.progress !== undefined,
    isOverlay: (props: any) => props.overlay,
    isInline: (props: any) => props.inline,
    hasLabel: (props: any) => !!props.label,
  },
});

export type LoaderProps = z.infer<typeof loaderPropsSchema>;
export type LoaderState = z.infer<typeof loaderStateSchema>;
export type LoaderEvents = z.infer<typeof loaderEventsSchema>;

const spinnerSvg = (size: string, color: string) => html`
  <svg
    class="sg-loader-spinner"
    width=${size}
    height=${size}
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <circle
      class="sg-loader-spinner-track"
      cx="12"
      cy="12"
      r="10"
      stroke="currentColor"
      stroke-width="3"
      stroke-linecap="round"
      opacity="0.25"
    />
    <circle
      class="sg-loader-spinner-head"
      cx="12"
      cy="12"
      r="10"
      stroke="currentColor"
      stroke-width="3"
      stroke-linecap="round"
      stroke-dasharray="31.4 31.4"
      stroke-dashoffset="0"
    />
  </svg>
`;

const dotsSvg = (size: string) => html`
  <svg class="sg-loader-dots" width=${size} height=${size} viewBox="0 0 40 12" aria-hidden="true">
    <circle cx="6" cy="6" r="5" fill="currentColor" class="sg-loader-dot" />
    <circle cx="20" cy="6" r="5" fill="currentColor" class="sg-loader-dot" style="animation-delay: 0.15s" />
    <circle cx="34" cy="6" r="5" fill="currentColor" class="sg-loader-dot" style="animation-delay: 0.3s" />
  </svg>
`;

const pulseSvg = (size: string) => html`
  <svg class="sg-loader-pulse" width=${size} height=${size} viewBox="0 0 24 24" aria-hidden="true">
    <rect x="2" y="2" width="20" height="20" rx="4" fill="currentColor" class="sg-loader-pulse-rect" />
  </svg>
`;

const barSvg = (size: string, progress?: number) => html`
  <svg class="sg-loader-bar" width=${size} height="4" viewBox="0 0 100 4" aria-hidden="true">
    <rect x="0" y="0" width="100" height="4" rx="2" fill="currentColor" opacity="0.2" />
    <rect
      x="0"
      y="0"
      width=${progress ?? 0}
      height="4"
      rx="2"
      fill="currentColor"
      class="sg-loader-bar-progress"
    />
  </svg>
`;

const skeletonSvg = (width: string, height: string) => html`
  <svg class="sg-loader-skeleton" width=${width} height=${height} viewBox="0 0 100 10" aria-hidden="true">
    <rect x="0" y="0" width="100" height="10" rx="4" fill="currentColor" class="sg-loader-skeleton-rect" />
  </svg>
`;

const sizeMap = {
  xs: '16px',
  sm: '24px',
  md: '32px',
  lg: '48px',
  xl: '64px',
} as const;

export const LoaderComponent = composeComponent({
  name: 'loader',
  version: '1.0.0',
  spec: loaderSpec,
  capabilities: {
    theming: ThemingCapability,
    accessibilizing: AccessibilizingCapability,
    animating: AnimatingCapability,
    'data-driven': DataDrivenCapability,
    schema: SchemaCapability,
    'ai-enabling': AIEnablingCapability,
  },
  defaults: {
    theming: { variant: 'spinner', size: 'md', color: 'primary' },
    animating: { spin: 'linear', pulse: 'ease-in-out' },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Indicate loading, progress, or pending state',
    variants: ['spinner', 'dots', 'pulse', 'bar', 'skeleton'],
    patterns: [
      'Use spinner for indeterminate short loads',
      'Use progress bar for determinate operations',
      'Use skeleton for content placeholders',
      'Use dots/pulse for subtle inline loading',
      'Provide accessible label for screen readers',
    ],
    antiPatterns: [
      'Do not use spinner for long operations without progress',
      'Do not block interaction unnecessarily with overlays',
      'Do not use multiple loaders for the same operation',
    ],
    related: ['progress', 'skeleton', 'placeholder'],
    complexity: 'simple',
    performance: { memoize: true, virtualize: false, lazyLoad: false, bundleSize: 'small' },
    accessibility: {
      roles: ['status', 'progressbar'],
      ariaAttributes: ['label', 'live', 'valuenow', 'valuemin', 'valuemax'],
      keyboardSupport: false,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t, ai }) => {
    const loaderProps = props as z.infer<typeof loaderPropsSchema>;
    const loaderState = state as z.infer<typeof loaderStateSchema>;
    const size = sizeMap[loaderProps.size];
    const colorClass = theme.classes({ variant: 'loader', color: loaderProps.color });
    const wrapperClass = theme.classes({
      variant: 'loader-wrapper',
      inline: loaderProps.inline,
      overlay: loaderProps.overlay,
      loaderVariant: loaderProps.variant,
    });

    const renderLoader = () => {
      switch (loaderProps.variant) {
        case 'spinner':
          return spinnerSvg(size, colorClass);
        case 'dots':
          return dotsSvg(size);
        case 'pulse':
          return pulseSvg(size);
        case 'bar':
          return barSvg(size, loaderState.progress ?? loaderProps.progress);
        case 'skeleton':
          return skeletonSvg(loaderProps.inline ? 'auto' : '100%', size);
        default:
          return spinnerSvg(size, colorClass);
      }
    };

    return html`
      <div
        class=${wrapperClass}
        role=${loaderProps.progress !== undefined || !loaderProps.indeterminate ? 'progressbar' : 'status'}
        aria-label=${loaderProps.ariaLabel ?? t('loader.loading')}
        aria-live=${loaderProps.ariaLive}
        aria-busy=${loaderProps.indeterminate ? 'true' : 'false'}
        aria-valuenow=${loaderState.progress ?? loaderProps.progress ?? 0}
        aria-valuemin="0"
        aria-valuemax="100"
        style=${loaderProps.overlay ? 'position: fixed; inset: 0; z-index: var(--z-modal);' : ''}
      >
        <div class=${theme.classes({ variant: 'loader-content', color: loaderProps.color })} style="font-size: ${size};">
          ${renderLoader()}
        </div>
        ${loaderProps.label ? html`<span class=${theme.classes({ variant: 'loader-label' })}>${loaderProps.label}</span>` : nothing}
        ${
          loaderProps.overlay && !loaderProps.inline
            ? html`
          <div class=${theme.classes({ variant: 'loader-overlay' })} @click=${() => emit('cancel')}></div>
        `
            : nothing
        }
      </div>
    `;
  },
});
