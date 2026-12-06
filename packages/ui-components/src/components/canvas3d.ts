import { z } from 'zod';
import { AccessibilizingCapability } from '../capabilities/accessibilizing.js';
import { AIEnablingCapability } from '../capabilities/ai-enabling.js';
import { AnimatingCapability } from '../capabilities/animating.js';
import { DataDrivenCapability } from '../capabilities/data-driven.js';
import { InteractiveCapability } from '../capabilities/interactive.js';
import { InternationalizingCapability } from '../capabilities/internationalizing.js';
import { LayoutingCapability } from '../capabilities/layouting.js';
import { SchemaCapability } from '../capabilities/schema.js';
import { ThemingCapability } from '../capabilities/theming.js';
import { composeComponent, defineSpec } from '../core/component.js';
import { RenderingCapability } from '../core/renderer.js';
import { html, nothing } from '../core/types.js';

export const canvas3dPropsSchema = z.object({
  backend: z.enum(['three', 'webgl', 'spacegraphjs']).default('three'),
  camera: z.enum(['perspective', 'orthographic']).default('perspective'),
  fov: z.number().min(1).max(179).default(50),
  near: z.number().positive().default(0.1),
  far: z.number().positive().default(1000),
  shadows: z.boolean().default(false),
  toneMapping: z.enum(['none', 'linear', 'aces', 'reinhard']).default('aces'),
  environment: z.string().default('studio'),
  background: z.string().default('#0a0a0a'),
  width: z.string().default('100%'),
  height: z.string().default('480px'),
  fallback: z.string().default(''),
  ariaLabel: z.string().optional(),
  ariaDescribedBy: z.string().optional(),
});

export const canvas3dStateSchema = z.object({
  ready: z.boolean().default(false),
  failed: z.boolean().default(false),
  fps: z.number().default(0),
  drawCalls: z.number().int().default(0),
  triangles: z.number().int().default(0),
  width: z.number().default(0),
  height: z.number().default(0),
});

export const canvas3dEventsSchema = z.object({
  ready: z.boolean(),
  frame: z.object({ fps: z.number(), drawCalls: z.number() }),
  resize: z.object({ width: z.number(), height: z.number() }),
  cameraChange: z.object({
    position: z.tuple([z.number(), z.number(), z.number()]),
    target: z.tuple([z.number(), z.number(), z.number()]),
  }),
  error: z.string(),
  dispose: z.boolean(),
});

export const canvas3dSpec = defineSpec({
  props: canvas3dPropsSchema,
  state: canvas3dStateSchema,
  events: canvas3dEventsSchema,
  derived: {
    isReady: (state: any) => state.ready && !state.failed,
    hasFallback: (props: any) => typeof props.fallback === 'string' && props.fallback.length > 0,
    usesShadows: (props: any) => !!props.shadows,
    usesPerspective: (props: any) => props.camera === 'perspective',
    drawCallBudget: (state: any) => (state.drawCalls > 500 ? 'over' : 'ok'),
    projectionLabel: () => '3D',
  },
});

export type Canvas3DProps = z.infer<typeof canvas3dPropsSchema>;
export type Canvas3DState = z.infer<typeof canvas3dStateSchema>;
export type Canvas3DEvents = z.infer<typeof canvas3dEventsSchema>;

export const Canvas3DComponent = composeComponent({
  name: 'canvas3d',
  version: '1.0.0',
  spec: canvas3dSpec,
  capabilities: {
    theming: ThemingCapability,
    layouting: LayoutingCapability,
    interactive: InteractiveCapability,
    internationalizing: InternationalizingCapability,
    accessibilizing: AccessibilizingCapability,
    rendering: RenderingCapability,
    animating: AnimatingCapability,
    'data-driven': DataDrivenCapability,
    schema: SchemaCapability,
    'ai-enabling': AIEnablingCapability,
  },
  defaults: {
    theming: { variant: 'canvas3d' },
    layouting: { inline: false },
    interactive: { keyboard: true, drag: true, hover: true },
    rendering: { backend: 'three', projection: '3d', lod: true, physics: false },
    animating: { reducedMotion: false },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose: 'Render interactive 3D scenes with camera, lighting, and GPU budget reporting',
    variants: ['perspective', 'orthographic', 'webgl', 'shadows'],
    patterns: [
      'Reuse one renderer per scene and dispose on unmount',
      'Prefer orthographic cameras for CAD-style views',
      'Budget draw calls below 500 for 60fps targets',
    ],
    antiPatterns: [
      'Do not allocate geometries inside the frame loop',
      'Do not render without a text fallback',
      'Do not block the main thread with shader compilation',
    ],
    related: ['canvas', 'canvas2d', 'graph', 'fractal-workspace'],
    complexity: 'complex',
    performance: { memoize: false, virtualize: false, lazyLoad: true, bundleSize: 'large' },
    accessibility: {
      roles: ['application', 'img'],
      ariaAttributes: ['label', 'describedby'],
      keyboardSupport: true,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t }) => {
    const p = props as Canvas3DProps;
    const s = state as Canvas3DState;
    return html`
      <div
        class=${theme.classes({ variant: 'canvas3d', backend: p.backend, camera: p.camera })}
        style=${`width: ${p.width}; height: ${p.height}; background: ${p.background};`}
        role="application"
        aria-label=${p.ariaLabel ?? t('canvas3d.label')}
        aria-describedby=${p.ariaDescribedBy ?? ''}
        data-ready=${s.ready || undefined}
        data-failed=${s.failed || undefined}
        data-shadows=${p.shadows || undefined}
      >
        <canvas
          class=${theme.classes({ variant: 'canvas3d-surface' })}
          data-camera=${p.camera}
          data-fov=${p.fov}
          data-near=${p.near}
          data-far=${p.far}
          data-tone-mapping=${p.toneMapping}
          data-environment=${p.environment}
          aria-hidden="true"
        ></canvas>
        ${
          s.failed && p.fallback
            ? html`<div class=${theme.classes({ variant: 'canvas3d-fallback' })} role="status">${p.fallback}</div>`
            : nothing
        }
        ${
          s.ready
            ? html`<dl class=${theme.classes({ variant: 'canvas3d-stats' })} aria-hidden="true">
              <div><dt>FPS</dt><dd>${Math.round(s.fps)}</dd></div>
              <div><dt>Draws</dt><dd>${s.drawCalls}</dd></div>
              <div><dt>Tris</dt><dd>${s.triangles.toLocaleString()}</dd></div>
            </dl>`
            : nothing
        }
      </div>
    `;
  },
});
