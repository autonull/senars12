import { z } from 'zod';
import { AccessibilizingCapability } from '../capabilities/accessibilizing.js';
import { AIEnablingCapability } from '../capabilities/ai-enabling.js';
import { CollaboratingCapability } from '../capabilities/collaborating.js';
import { DataDrivenCapability } from '../capabilities/data-driven.js';
import { InteractiveCapability } from '../capabilities/interactive.js';
import { InternationalizingCapability } from '../capabilities/internationalizing.js';
import { LayoutingCapability } from '../capabilities/layouting.js';
import { PersistingCapability } from '../capabilities/persisting.js';
import { SchemaCapability } from '../capabilities/schema.js';
import { ThemingCapability } from '../capabilities/theming.js';
import { composeComponent, defineSpec } from '../core/component.js';
import { RenderingCapability } from '../core/renderer.js';
import { html, nothing } from '../core/types.js';

export const workspaceNodeSchema = z.object({
  id: z.string(),
  label: z.string().optional(),
  parent: z.string().optional(),
  kind: z.enum(['document', 'view', 'panel', 'fragment']).default('document'),
  x: z.number().default(0),
  y: z.number().default(0),
  width: z.number().default(0),
  height: z.number().default(0),
  zIndex: z.number().int().default(0),
});

export const fractalWorkspacePropsSchema = z.object({
  workspaceId: z.string().default('default'),
  nodes: z.array(workspaceNodeSchema).default([]),
  projection: z.enum(['2d', '3d', 'fractal']).default('fractal'),
  depth: z.number().int().min(1).max(8).default(4),
  autosave: z.boolean().default(true),
  autosaveDelay: z.number().int().min(0).default(500),
  room: z.string().default(''),
  collaborative: z.boolean().default(false),
  ariaLabel: z.string().optional(),
  ariaDescribedBy: z.string().optional(),
});

export const fractalWorkspaceStateSchema = z.object({
  ready: z.boolean().default(false),
  dirty: z.boolean().default(false),
  lastSaved: z.number().default(0),
  collaborators: z.number().int().default(0),
  errors: z.array(z.string()).default([]),
  viewport: z
    .object({ x: z.number(), y: z.number(), scale: z.number() })
    .default({ x: 0, y: 0, scale: 1 }),
});

export const fractalWorkspaceEventsSchema = z.object({
  ready: z.boolean(),
  save: z.object({ workspaceId: z.string(), at: z.number() }),
  restore: z.object({ workspaceId: z.string(), at: z.number() }),
  moveNode: z.object({ id: z.string(), x: z.number(), y: z.number() }),
  viewportChange: z.object({ x: z.number(), y: z.number(), scale: z.number() }),
  join: z.string(),
  leave: z.string(),
  error: z.string(),
});

const workspaceNodeCount = (props: FractalWorkspaceProps): number => props.nodes.length;

const workspaceRootNodes = (props: FractalWorkspaceProps): WorkspaceNode[] =>
  props.nodes.filter((node) => !node.parent);

const canRestoreWorkspace = (props: FractalWorkspaceProps, state: FractalWorkspaceState): boolean =>
  props.autosave && state.lastSaved > 0;

const maySaveWorkspace = (props: FractalWorkspaceProps, state: FractalWorkspaceState): boolean =>
  props.autosave && state.dirty && !state.errors.length;

export const fractalWorkspaceSpec = defineSpec({
  props: fractalWorkspacePropsSchema,
  state: fractalWorkspaceStateSchema,
  events: fractalWorkspaceEventsSchema,
  derived: {
    isReady: (state: any) => state.ready && state.errors.length === 0,
    isDirty: (state: any) => !!state.dirty,
    hasNodes: (props: any) => props.nodes.length > 0,
    nodeCount: (props: any) => workspaceNodeCount(props as FractalWorkspaceProps),
    rootNodes: (props: any) => workspaceRootNodes(props as FractalWorkspaceProps),
    canRestore: (props: any, state: any) =>
      canRestoreWorkspace(props as FractalWorkspaceProps, state as FractalWorkspaceState),
    isCollaborative: (props: any) => !!props.collaborative,
    hasCollaborators: (state: any) => state.collaborators > 0,
    maySave: (props: any, state: any) =>
      maySaveWorkspace(props as FractalWorkspaceProps, state as FractalWorkspaceState),
  },
});

export type WorkspaceNode = z.infer<typeof workspaceNodeSchema>;
export type FractalWorkspaceProps = z.infer<typeof fractalWorkspacePropsSchema>;
export type FractalWorkspaceState = z.infer<typeof fractalWorkspaceStateSchema>;
export type FractalWorkspaceEvents = z.infer<typeof fractalWorkspaceEventsSchema>;

export const FractalWorkspaceComponent = composeComponent({
  name: 'fractal-workspace',
  version: '1.0.0',
  spec: fractalWorkspaceSpec,
  capabilities: {
    theming: ThemingCapability,
    layouting: LayoutingCapability,
    interactive: InteractiveCapability,
    internationalizing: InternationalizingCapability,
    accessibilizing: AccessibilizingCapability,
    rendering: RenderingCapability,
    persisting: PersistingCapability,
    collaborating: CollaboratingCapability,
    'data-driven': DataDrivenCapability,
    schema: SchemaCapability,
    'ai-enabling': AIEnablingCapability,
  },
  defaults: {
    theming: { variant: 'fractal-workspace' },
    layouting: { inline: false },
    interactive: { keyboard: true, drag: true, hover: true },
    rendering: { backend: 'spacegraphjs', projection: 'fractal', lod: true, physics: false },
    persisting: { snapshot: true, restore: true, sync: true, undo: true, storage: 'indexedDB' },
    collaborating: { presence: true, cursors: true, locks: true, crdt: true },
    'ai-enabling': { copilot: true, hints: true, explain: true },
  },
  ai: {
    purpose:
      'Host a persistent, collaborative fractal workspace of document, view, and panel nodes',
    variants: ['2d', '3d', 'fractal', 'collaborative'],
    patterns: [
      'Autosave the workspace after edits settle',
      'Restore the last viewport from persistence',
      'Merge concurrent node moves through CRDT',
    ],
    antiPatterns: [
      'Do not autosave while the workspace has errors',
      'Do not overwrite a remote change before merging',
      'Do not drop the last snapshot on unload',
    ],
    related: ['canvas', 'canvas3d', 'notebook', 'hud'],
    complexity: 'complex',
    performance: { memoize: true, virtualize: true, lazyLoad: true, bundleSize: 'large' },
    accessibility: {
      roles: ['application', 'tree', 'group'],
      ariaAttributes: ['label', 'describedby', 'live'],
      keyboardSupport: true,
      screenReaderSupport: true,
    },
  },
  render: ({ props, state, emit, theme, t }) => {
    const p = props as FractalWorkspaceProps;
    const s = state as FractalWorkspaceState;
    return html`
      <div
        class=${theme.classes({ variant: 'fractal-workspace', projection: p.projection })}
        role="application"
        aria-label=${p.ariaLabel ?? t('fractalWorkspace.label', { id: p.workspaceId })}
        aria-describedby=${p.ariaDescribedBy ?? ''}
        aria-busy=${!s.ready}
        data-dirty=${s.dirty || undefined}
        data-collaborative=${p.collaborative || undefined}
      >
        <header class=${theme.classes({ variant: 'fractal-workspace-toolbar' })} role="toolbar">
          <span class=${theme.classes({ variant: 'fractal-workspace-title' })}>${p.workspaceId}</span>
          <span class=${theme.classes({ variant: 'fractal-workspace-depth' })}>
            ${t('fractalWorkspace.depth', { depth: p.depth, nodes: s.ready ? workspaceNodeCount(p) : 0 })}
          </span>
          <sg-action variant="ghost" size="sm" icon="save" ?disabled=${!maySaveWorkspace(p, s)}
            @click=${() => emit('save', { workspaceId: p.workspaceId, at: Date.now() })}
            aria-label=${t('fractalWorkspace.save')}></sg-action>
          <sg-action variant="ghost" size="sm" icon="rotate-ccw" ?disabled=${!canRestoreWorkspace(p, s)}
            @click=${() => emit('restore', { workspaceId: p.workspaceId, at: Date.now() })}
            aria-label=${t('fractalWorkspace.restore')}></sg-action>
          ${
            p.collaborative
              ? html`<span class=${theme.classes({ variant: 'fractal-workspace-presence' })}>
                ${s.collaborators} ${t('fractalWorkspace.collaborators')}
              </span>`
              : nothing
          }
        </header>
        <div
          class=${theme.classes({ variant: 'fractal-workspace-canvas' })}
          ref=${(el: HTMLElement) => {
            if (el) emit('ready', true);
          }}
          @wheel=${(e: WheelEvent) =>
            emit('viewportChange', {
              x: s.viewport.x,
              y: s.viewport.y,
              scale: Math.max(0.1, s.viewport.scale * (e.deltaY < 0 ? 1.1 : 0.9)),
            })}
        >
          ${workspaceRootNodes(p).map(
            (node: WorkspaceNode) => html`
            <article
              class=${theme.classes({ variant: 'fractal-workspace-node', kind: node.kind })}
              style=${`left: ${node.x}px; top: ${node.y}px; width: ${node.width}px; height: ${node.height}px; z-index: ${node.zIndex};`}
              data-node-id=${node.id}
              aria-label=${node.label ?? node.id}
            >
              <span>${node.label ?? node.id}</span>
            </article>
          `
          )}
          ${
            p.nodes.length === 0
              ? html`<sg-placeholder variant="empty" message=${t('fractalWorkspace.empty')}></sg-placeholder>`
              : nothing
          }
        </div>
        ${s.errors.map(
          (error: string) => html`
          <div class=${theme.classes({ variant: 'fractal-workspace-error' })} role="alert">${error}</div>
        `
        )}
        <footer class=${theme.classes({ variant: 'fractal-workspace-footer' })}>
          <span>${s.dirty ? t('fractalWorkspace.unsaved') : t('fractalWorkspace.saved')}</span>
          <span>${s.lastSaved > 0 ? new Date(s.lastSaved).toLocaleTimeString() : t('fractalWorkspace.never')}</span>
        </footer>
      </div>
    `;
  },
});
