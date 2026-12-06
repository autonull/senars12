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

export const canvasPropsSchema = z.object({
  projection: z.enum(['2d', '3d', 'fractal']).default('2d'),
  backend: z.enum(['spacegraphjs', 'three', 'canvas', 'webgl']).default('canvas'),
  width: z.string().default('100%'),
  height: z.string().default('320px'),
  fallback: z.string().default(''),
  fit: z.enum(['contain', 'cover', 'fill', 'none', 'scale-down']).default('contain'),
  pixelRatio: z.number().min(1).max(4).default(1),
  antialias: z.boolean().default(true),
  preserveDrawingBuffer: z.boolean().default(false),
  ariaLabel: z.string().optional(),
  ariaDescribedBy: z.string().optional(),
});

export const canvasStateSchema = z.object({
  ready: z.boolean().default(false),
  failed: z.boolean().default(false),
  width: z.number().default(0),
  height: z.number().default(0),
  fps: z.number().default(0),
});

export const canvasEventsSchema = z.object({
  ready: z.boolean(),
  resize: z.object({ width: z.number(), height: z.number() }),
  error: z.string(),
  frame: z.number(),
});

export const canvasSpec = defineSpec({
  props: canvasPropsSchema,
  state: canvasStateSchema,
  events: canvasEventsSchema,
  derived: {
    is3D: (props: any) => props.projection === '3d',
    isFractal: (props: any) => props.projection === 'fractal',
    isWebGL: (props: any) => props.backend === 'three' || props.backend === 'webgl',
    hasFallback: (props: any) => typeof props.fallback === 'string' && props.fallback.length > 0,
    aspectLabel: (props: any) =>
      props.projection === '3d' ? '3D' : props.projection === 'fractal' ? 'Fractal' : '2D',
  },
});

export type CanvasProps = z.infer<typeof canvasPropsSchema>;
export type CanvasState = z.infer<typeof canvasStateSchema>;
export type CanvasEvents = z.infer<typeof canvasEventsSchema>;

export const CanvasComponent = composeComponent({
  name: 'canvas',
  version: '1.0.0',
  spec: canvasSpec,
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
    theming: { variant: 'canvas' },
    layouting: { inline: false },
    interactive: { keyboard: false, drag: false },
    rendering: { backend: 'canvas', projection: '2d', lod: true, physics: false },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Render interactive 2D or 3D graphics using a pluggable rendering backend',
    variants: ['2d', '3d', 'fractal', 'webgl'],
    patterns: [
      'Pick the backend that matches the projection',
      'Always provide a text fallback for accessibility',
      'Dispose of GPU resources when unmounting',
      'Use pixelRatio to match high-DPI displays',
    ],
    antiPatterns: [
      'Do not render without a canvas or fallback',
      'Do not share a single canvas context across components',
      'Do not block the main thread with heavy 3D work',
    ],
    related: ['graph', 'canvas2d', 'canvas3d', 'chart'],
    complexity: 'complex',
    performance: { memoize: false, virtualize: false, lazyLoad: true, bundleSize: 'large' },
    accessibility: {
      roles: ['img', 'application'],
      ariaAttributes: ['label', 'describedby'],
      keyboardSupport: true,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t, ai }) => {
    const canvasProps = props as CanvasProps;
    const canvasState = state as CanvasState;
    return html`
      <div
        class=${theme.classes({ variant: 'canvas', projection: canvasProps.projection, backend: canvasProps.backend })}
        style=${`width: ${canvasProps.width}; height: ${canvasProps.height};`}
        role=${canvasProps.projection === '3d' ? 'application' : 'img'}
        aria-label=${canvasProps.ariaLabel ?? t('canvas.label', { projection: canvasProps.projection })}
        aria-describedby=${canvasProps.ariaDescribedBy ?? ''}
        data-ready=${canvasState.ready || undefined}
        data-failed=${canvasState.failed || undefined}
      >
        <canvas
          class=${theme.classes({ variant: 'canvas-surface', fit: canvasProps.fit })}
          data-projection=${canvasProps.projection}
          data-backend=${canvasProps.backend}
          data-pixel-ratio=${canvasProps.pixelRatio}
          data-antialias=${canvasProps.antialias}
          data-preserve-drawing-buffer=${canvasProps.preserveDrawingBuffer}
          aria-hidden="true"
        ></canvas>
        ${
          canvasState.failed && canvasProps.fallback
            ? html`<div class=${theme.classes({ variant: 'canvas-fallback' })} role="status">${canvasProps.fallback}</div>`
            : nothing
        }
        ${
          canvasState.ready && canvasState.width > 0
            ? html`<span class=${theme.classes({ variant: 'canvas-caption' })} aria-hidden="true">${canvasState.width}×${canvasState.height} ${canvasProps.projection}</span>`
            : nothing
        }
      </div>
    `;
  },
});
