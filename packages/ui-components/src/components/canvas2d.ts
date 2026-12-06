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

export const canvas2dPropsSchema = z.object({
  backend: z.enum(['canvas', 'webgl', 'spacegraphjs']).default('canvas'),
  mode: z.enum(['draw', 'plot', 'diagram', 'annotate']).default('draw'),
  tool: z.enum(['select', 'pen', 'line', 'rect', 'ellipse', 'text', 'eraser']).default('select'),
  brush: z
    .object({
      color: z.string().default('#3b82f6'),
      size: z.number().positive().default(2),
      opacity: z.number().min(0).max(1).default(1),
    })
    .default({ color: '#3b82f6', size: 2, opacity: 1 }),
  grid: z.boolean().default(true),
  snap: z.number().int().positive().default(8),
  width: z.string().default('100%'),
  height: z.string().default('320px'),
  fallback: z.string().default(''),
  ariaLabel: z.string().optional(),
  ariaDescribedBy: z.string().optional(),
});

export const canvas2dStateSchema = z.object({
  ready: z.boolean().default(false),
  failed: z.boolean().default(false),
  drawing: z.boolean().default(false),
  strokes: z.number().int().default(0),
  pointer: z.object({ x: z.number(), y: z.number() }).default({ x: 0, y: 0 }),
  width: z.number().default(0),
  height: z.number().default(0),
});

export const canvas2dEventsSchema = z.object({
  ready: z.boolean(),
  stroke: z.object({
    start: z.object({ x: z.number(), y: z.number() }),
    end: z.object({ x: z.number(), y: z.number() }),
    color: z.string(),
  }),
  pointer: z.object({ x: z.number(), y: z.number() }),
  resize: z.object({ width: z.number(), height: z.number() }),
  error: z.string(),
});

export const canvas2dSpec = defineSpec({
  props: canvas2dPropsSchema,
  state: canvas2dStateSchema,
  events: canvas2dEventsSchema,
  derived: {
    isReady: (state: any) => state.ready && !state.failed,
    isDrawing: (state: any) => !!state.drawing,
    isDrawMode: (props: any) => props.mode === 'draw' || props.mode === 'annotate',
    isGridEnabled: (props: any) => !!props.grid,
    hasBrush: (props: any) => props.brush.size > 0,
    coordinateSpace: (props: any) => (props.mode === 'plot' ? 'data' : 'canvas'),
    projectionLabel: () => '2D',
  },
});

export type Canvas2DProps = z.infer<typeof canvas2dPropsSchema>;
export type Canvas2DState = z.infer<typeof canvas2dStateSchema>;
export type Canvas2DEvents = z.infer<typeof canvas2dEventsSchema>;

export const Canvas2DComponent = composeComponent({
  name: 'canvas2d',
  version: '1.0.0',
  spec: canvas2dSpec,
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
    theming: { variant: 'canvas2d' },
    layouting: { inline: false },
    interactive: { keyboard: true, drag: true, hover: true },
    rendering: { backend: 'canvas', projection: '2d', lod: true, physics: false },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Draw, plot, or annotate on a 2D canvas with grid snapping and brush tools',
    variants: ['draw', 'plot', 'diagram', 'annotate'],
    patterns: [
      'Render at devicePixelRatio for crisp strokes',
      'Use vector redraws instead of accumulating pixels',
      'Expose the active tool to keyboard shortcuts',
    ],
    antiPatterns: [
      'Do not leak canvas contexts on remount',
      'Do not issue a redraw per pointer event without batching',
      'Do not hide the grid toggle from assistive tech',
    ],
    related: ['canvas', 'canvas3d', 'chart', 'graph'],
    complexity: 'medium',
    performance: { memoize: false, virtualize: false, lazyLoad: false, bundleSize: 'medium' },
    accessibility: {
      roles: ['img', 'application'],
      ariaAttributes: ['label', 'describedby'],
      keyboardSupport: true,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, theme, t }) => {
    const p = props as Canvas2DProps;
    const s = state as Canvas2DState;
    return html`
      <div
        class=${theme.classes({ variant: 'canvas2d', mode: p.mode, tool: p.tool })}
        style=${`width: ${p.width}; height: ${p.height};`}
        role="application"
        aria-label=${p.ariaLabel ?? t('canvas2d.label', { mode: p.mode })}
        aria-describedby=${p.ariaDescribedBy ?? ''}
        data-ready=${s.ready || undefined}
        data-failed=${s.failed || undefined}
        data-drawing=${s.drawing || undefined}
      >
        <canvas
          class=${theme.classes({ variant: 'canvas2d-surface' })}
          data-mode=${p.mode}
          data-tool=${p.tool}
          data-grid=${p.grid}
          data-snap=${p.snap}
          data-brush-color=${p.brush.color}
          data-brush-size=${p.brush.size}
          data-brush-opacity=${p.brush.opacity}
          aria-hidden="true"
        ></canvas>
        ${
          s.failed && p.fallback
            ? html`<div class=${theme.classes({ variant: 'canvas2d-fallback' })} role="status">${p.fallback}</div>`
            : nothing
        }
        ${
          s.ready
            ? html`<span class=${theme.classes({ variant: 'canvas2d-caption' })} aria-hidden="true">
              ${p.mode} · ${p.tool} · ${s.strokes} strokes · ${Math.round(s.pointer.x)},${Math.round(s.pointer.y)}
            </span>`
            : nothing
        }
      </div>
    `;
  },
});
