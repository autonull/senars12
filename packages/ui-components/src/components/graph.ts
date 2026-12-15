import { z } from 'zod';
import { AccessibilizingCapability } from '../capabilities/accessibilizing.js';
import { AIEnablingCapability } from '../capabilities/ai-enabling.js';
import { AnimatingCapability } from '../capabilities/animating.js';
import { DataDrivenCapability } from '../capabilities/data-driven.js';
import { InteractiveCapability } from '../capabilities/interactive.js';
import { LayoutingCapability } from '../capabilities/layouting.js';
import { SchemaCapability } from '../capabilities/schema.js';
import { ThemingCapability } from '../capabilities/theming.js';
import { composeComponent, defineSpec } from '../core/component.js';
import { RenderingCapability } from '../core/renderer.js';
import type { Component, Spec } from '../core/types.js';
import { html, nothing } from '../core/types.js';

export const graphPropsSchema = z.object({
  nodes: z
    .array(
      z.object({
        id: z.string(),
        label: z.string().optional(),
        x: z.number().optional(),
        y: z.number().optional(),
        z: z.number().optional(),
        size: z.number().positive().optional(),
        color: z.string().optional(),
        shape: z.enum(['circle', 'rect', 'ellipse', 'diamond', 'triangle']).optional(),
        data: z.record(z.string(), z.unknown()).optional(),
      })
    )
    .default([]),
  edges: z
    .array(
      z.object({
        source: z.string(),
        target: z.string(),
        label: z.string().optional(),
        weight: z.number().optional(),
        directed: z.boolean().default(false),
        color: z.string().optional(),
        style: z.enum(['solid', 'dashed', 'dotted']).default('solid'),
        data: z.record(z.string(), z.unknown()).optional(),
      })
    )
    .default([]),
  backend: z
    .enum(['cytoscape', 'spacegraphjs', 'three', 'canvas', 'webgl'])
    .default('spacegraphjs'),
  projection: z.enum(['2d', '3d', 'fractal']).default('2d'),
  layout: z.enum(['force', 'hierarchical', 'circular', 'grid', 'preset']).default('force'),
  physics: z.boolean().default(false),
  lod: z.boolean().default(true),
  zoomable: z.boolean().default(true),
  panable: z.boolean().default(true),
  selectable: z.boolean().default(true),
  multiSelect: z.boolean().default(false),
  ariaLabel: z.string().optional(),
  ariaDescribedBy: z.string().optional(),
});

export const graphStateSchema = z.object({
  viewport: z.object({
    x: z.number().default(0),
    y: z.number().default(0),
    scale: z.number().positive().default(1),
  }),
  selectedNodes: z.array(z.string()).default([]),
  selectedEdges: z.array(z.string()).default([]),
  hoveredNode: z.string().optional(),
  hoveredEdge: z.string().optional(),
  layoutRunning: z.boolean().default(false),
});

export const graphEventsSchema = z.object({
  nodeClick: z.string(),
  edgeClick: z.string(),
  nodeHover: z.string().nullable(),
  edgeHover: z.string().nullable(),
  selectionChange: z.object({ nodes: z.array(z.string()), edges: z.array(z.string()) }),
  viewportChange: z.object({ x: z.number(), y: z.number(), scale: z.number() }),
  layoutComplete: z.void(),
  focus: z.boolean(),
  keyDown: z.custom<KeyboardEvent>(
    (value) => typeof KeyboardEvent !== 'undefined' && value instanceof KeyboardEvent
  ),
});

export const graphSpec = defineSpec({
  props: graphPropsSchema,
  state: graphStateSchema,
  events: graphEventsSchema,
  derived: {
    nodeCount: (props: any) => props.nodes.length,
    edgeCount: (props: any) => props.edges.length,
    hasSelection: (state: any) => state.selectedNodes.length > 0 || state.selectedEdges.length > 0,
    is3D: (props: any) => props.projection === '3d' || props.projection === 'fractal',
  },
});

export type GraphProps = z.infer<typeof graphPropsSchema>;
export type GraphState = z.infer<typeof graphStateSchema>;
export type GraphEvents = z.infer<typeof graphEventsSchema>;

export const GraphComponent = composeComponent({
  name: 'graph',
  version: '1.0.0',
  spec: graphSpec,
  capabilities: {
    rendering: RenderingCapability,
    interactive: InteractiveCapability,
    animating: AnimatingCapability,
    theming: ThemingCapability,
    layouting: LayoutingCapability,
    accessibilizing: AccessibilizingCapability,
    'data-driven': DataDrivenCapability,
    schema: SchemaCapability,
    'ai-enabling': AIEnablingCapability,
  },
  defaults: {
    rendering: { backend: 'spacegraphjs', projection: '2d', lod: true },
    interactive: { keyboard: true, drag: true, hover: true },
    animating: { transition: 'smooth' },
    theming: { variant: 'graph' },
    layouting: { kind: 'graph' },
    'ai-enabling': { copilot: false, hints: true, explain: true },
  },
  ai: {
    purpose:
      'Interactive graph visualization with multiple layout algorithms and rendering backends',
    variants: ['2d', '3d', 'fractal'],
    patterns: [
      'Use force layout for organic networks',
      'Use hierarchical for trees/DAGs',
      'Enable LOD for large graphs (>1000 nodes)',
      'Use 3D projection for spatial data',
    ],
    antiPatterns: [
      'Do not render >10000 nodes without LOD',
      'Do not use physics for static layouts',
      'Do not nest graph components',
    ],
    related: ['chart', 'tree', 'canvas', 'canvas3d'],
    complexity: 'complex',
    performance: { memoize: true, virtualize: true, lazyLoad: true, bundleSize: 'large' },
    accessibility: {
      roles: ['graphics-document', 'graphics-symbol'],
      ariaAttributes: ['label', 'describedby', 'roledescription', 'busy'],
      keyboardSupport: true,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t, ai }) => {
    const graphProps = props as z.infer<typeof graphPropsSchema>;
    const graphState = state as z.infer<typeof graphStateSchema>;
    return html`
    <div
      class=${theme.classes({ variant: 'graph', projection: graphProps.projection, backend: graphProps.backend })}
      role="graphics-document"
      aria-label=${graphProps.ariaLabel ?? t('graph.network')}
      aria-describedby=${graphProps.ariaDescribedBy ?? ''}
      aria-roledescription="interactive graph"
      aria-busy=${graphState.layoutRunning}
      @focus=${() => emit('focus', true)}
      @blur=${() => emit('focus', false)}
      @keydown=${(e: KeyboardEvent) => emit('keyDown', e)}
    >
      <div class=${theme.classes({ variant: 'graph-toolbar' })}>
        <div class=${theme.classes({ variant: 'graph-controls' })}>
          <sg-action
            variant="ghost"
            size="sm"
            icon="zoom-in"
            @click=${() => emit('viewportChange', { ...graphState.viewport, scale: graphState.viewport.scale * 1.2 })}
            aria-label=${t('graph.zoomIn')}
          ></sg-action>
          <sg-action
            variant="ghost"
            size="sm"
            icon="zoom-out"
            @click=${() => emit('viewportChange', { ...graphState.viewport, scale: graphState.viewport.scale / 1.2 })}
            aria-label=${t('graph.zoomOut')}
          ></sg-action>
          <sg-action
            variant="ghost"
            size="sm"
            icon="rotate-cw"
            @click=${() => emit('layoutChange', { layout: 'force' })}
            aria-label=${t('graph.relayout')}
          ></sg-action>
        </div>
        <div class=${theme.classes({ variant: 'graph-info' })}>
          <span>${graphProps.nodes.length} nodes, ${graphProps.edges.length} edges</span>
        </div>
      </div>
      <div
        class=${theme.classes({ variant: 'graph-canvas' })}
        ref=${(el: HTMLElement) => {
          if (el) emit('canvasReady', el);
        }}
      ></div>
      ${
        graphState.hoveredNode
          ? html`
        <div class=${theme.classes({ variant: 'graph-tooltip', target: 'node' })}>
          <sg-glyph name="circle" size="sm"></sg-glyph>
          <span>${graphState.hoveredNode}</span>
        </div>
      `
          : nothing
      }
      ${
        graphState.hoveredEdge
          ? html`
        <div class=${theme.classes({ variant: 'graph-tooltip', target: 'edge' })}>
          <sg-glyph name="arrow-right" size="sm"></sg-glyph>
          <span>${graphState.hoveredEdge}</span>
        </div>
      `
          : nothing
      }
    </div>
  `;
  },
});
