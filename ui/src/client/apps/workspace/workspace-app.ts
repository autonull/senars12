/**
 * Workspace — the unified, modeless IDE/notebook.
 *
 * One persistent grid, no modes and no pages to navigate between. Every pane
 * renders the same workspace substrate, so a keystroke in the composer is
 * visible in the document, the graph and the inspector at once. Panes are never
 * modal: nothing covers anything else.
 *
 * Like the Studio this is a registration, not a component: the shell owns
 * chrome and grid, this module owns the arrangement data. Every arrangement is
 * a registered composition (`?preset=<id>` addresses it), so the layout itself
 * is user-customisable through the same registry as the Studio and the Lab:
 *
 *   workspace-mission-control  the default screen (TODO34 P1): status rail,
 *                              full-bleed graph, floating composer, inspector,
 *                              glyph rail and timeline scrubber
 *   workspace           the document IDE (document + composer + console + rail)
 *   workspace-graph     graph-first, composer below
 *   workspace-notebook  document + inspector, no spatial view
 *   workspace-console   the raw engine console with the map beside it
 *   workspace-customize config editor + capability browser (every knob)
 *   workspace-multi-graph two independent scoped graph views side by side
 */

import { css, html, type TemplateResult } from 'lit';
import { customElement } from 'lit/decorators.js';
import { BaseComponent } from '../../core/base-component';
import { type AppDescriptor, defineApp } from '../../framework/app';
import { defineBundle } from '../../framework/bundle';
import { type Composition, type Globals, registerComposition } from '../../framework/composition';
import '../../components/composer';
import '../../components/config-hud';
import '../../components/config-profiles';
import '../../components/knowledge-panel';
import '../../components/lens-designer';
import '../../components/aspect-panel';
import '../../components/studio/capability-browser';
import '../../components/studio/checkpoint-browser';
import '../../components/studio/config-editor';
import '../../components/studio/economy-panel';
import '../../components/studio/focus-bags';
import '../../components/studio/kernel-panel';
import '../../components/studio/trace-replay';
import '../../components/glyph-rail';
import '../../components/status-rail';
import '../../components/instrument/cycle-controls';
import '../../components/instrument/gate-inspector';
import '../../components/instrument/trace-viewer';

/** The Knowledge inspector, docked: always open, filling its cell, no Close. */
@customElement('knowledge-dock')
export class KnowledgeDock extends BaseComponent {
  static override styles = css`
    :host { display: block; height: 100%; min-height: 0; }
  `;

  protected override render(): TemplateResult {
    return html`<s-knowledge-panel docked></s-knowledge-panel>`;
  }
}

/**
 * The one composer (modes, decomposition, slash commands, LM status), docked.
 * The Workspace's Notebook is the document; this is the single input that
 * writes to it — no second transcript, no second input box.
 */
@customElement('composer-surface')
export class ComposerSurface extends BaseComponent {
  static override styles = css`
    :host { display: block; height: 100%; min-height: 0; overflow: auto; }
    senars-composer { display: block; min-height: 100%; }
  `;

  protected override render(): TemplateResult {
    return html`<senars-composer placement="docked"></senars-composer>`;
  }
}

/**
 * Mission-control composer: the one composer in floating placement,
 * bottom-center over the graph. Opened on mount at the viewport bottom;
 * drag to move (the composer's own positioning). No docked instance exists
 * in this preset, so the floating instance is the live one.
 */
@customElement('mission-composer')
export class MissionComposer extends BaseComponent {
  static override styles = css`
    :host { display: block; height: 100%; min-height: 0; }
  `;

  override connectedCallback(): void {
    super.connectedCallback();
    void this.updateComplete.then(() => {
      const composer = this.shadowRoot?.querySelector('senars-composer') as unknown as
        | { open?: (position: { x: number; y: number }) => void }
        | null;
      composer?.open?.({
        x: Math.max(8, (window.innerWidth - 900) / 2),
        y: Math.max(8, window.innerHeight - 360),
      });
    });
  }

  protected override render(): TemplateResult {
    return html`<senars-composer placement="floating"></senars-composer>`;
  }
}

// Graph pane is the concept map; the document pane is the Notebook. Layer
// 'concepts' keeps turn/paragraph conversation chrome out of the map.
const GLOBALS: Globals = {
  lens: 'belief',
  layer: 'concepts',
  shape: 'graph',
  mode: '2d',
  fit: 'legible',
  filter: 'all',
};

const DOCUMENT_COLUMN: Composition = {
  id: 'workspace-document',
  name: 'Document',
  layout: 'v',
  columns: 'minmax(0, 1fr)',
  rows: 'minmax(0, 1fr) 168px',
  areas: '"doc" "ask"',
  cells: [
    { surface: 'notebook-surface', area: 'doc' },
    { surface: 'composer-surface', area: 'ask' },
  ],
  globals: GLOBALS,
};

const RIGHT_RAIL: Composition = {
  id: 'workspace-rail',
  name: 'Graph and Knowledge',
  layout: 'v',
  columns: 'minmax(0, 1fr)',
  rows: 'minmax(0, 1fr) 320px',
  areas: '"graph" "knowledge"',
  cells: [
    { surface: 'graph-surface', area: 'graph' },
    { surface: 'knowledge-dock', area: 'knowledge' },
  ],
  globals: GLOBALS,
};

/** The default IDE: document | rail, console under the document. */
/** Mission Control (TODO34 P1): the new default screen at `/` — status rail
 * over a full-bleed graph, floating composer, glyph rail, inspector drawer
 * (knowledge dock) and the trace-replay timeline scrubber along the bottom. */
const workspaceMissionControl: Composition = {
  id: 'workspace-mission-control',
  name: 'Mission Control',
  purpose: 'operate',
  glyphId: 'mission',
  layout: 'auto',
  columns: '64px minmax(0, 1fr) 340px',
  rows: '40px minmax(0, 1fr) 132px 128px',
  // Pinwheel (non-guillotine) arrangement: no full cut exists, so the layout
  // compiler emits a grid AST and the grid host renders these exact tracks —
  // the separable version compiled to dock splits whose pane minimums
  // distorted the 40px status strip and the graph area.
  areas: '"status status inspector" "rail main inspector" "rail composer inspector" "rail timeline timeline"',
  cells: [
    { surface: 's-status-rail', area: 'status' },
    { surface: 's-glyph-rail', area: 'rail' },
    {
      surface: 'graph-surface',
      area: 'main',
      viewId: 'mission-graph',
      view: { layer: 'concepts', lens: 'belief', layout: 'breadthfirst' },
    },
    // Floating composer: fixed-positioned by the composer itself; the row is
    // its reserved dock so the layout compiler keeps the cell (overlapping
    // areas are deduped by the compiler).
    { surface: 'mission-composer', area: 'composer' },
    { surface: 'knowledge-dock', area: 'inspector' },
    { surface: 's-trace-replay', area: 'timeline' },
  ],
  globals: GLOBALS,
};

const workspace: Composition = {
  id: 'workspace',
  name: 'Workspace',
  purpose: 'read-write',
  glyphId: 'notebook',
  layout: 'auto',
  columns: 'minmax(0, 1fr) 420px',
  rows: 'minmax(0, 1fr) 190px',
  areas: '"main side" "console side"',
  cells: [
    { composition: DOCUMENT_COLUMN, area: 'main' },
    { surface: 'console-surface', area: 'console' },
    { composition: RIGHT_RAIL, area: 'side' },
  ],
  globals: GLOBALS,
};

/** Graph-first: the map takes the field, the composer sits beneath it. */
const workspaceGraph: Composition = {
  id: 'workspace-graph',
  name: 'Graph Studio',
  purpose: 'explore',
  glyphId: 'graph',
  layout: 'auto',
  columns: 'minmax(0, 1fr) 380px',
  rows: 'minmax(0, 1fr) 168px',
  areas: '"graph knowledge" "composer knowledge"',
  cells: [
    { surface: 'graph-surface', area: 'graph' },
    { surface: 'composer-surface', area: 'composer' },
    { surface: 'knowledge-dock', area: 'knowledge' },
  ],
  globals: GLOBALS,
};

/** Reading-first: the document and the inspector, no spatial view. */
const workspaceNotebook: Composition = {
  id: 'workspace-notebook',
  name: 'Notebook',
  purpose: 'read-write',
  glyphId: 'notebook',
  layout: 'auto',
  columns: 'minmax(0, 1fr) 360px',
  rows: 'minmax(0, 1fr)',
  areas: '"doc knowledge"',
  cells: [
    { composition: DOCUMENT_COLUMN, area: 'doc' },
    { surface: 'knowledge-dock', area: 'knowledge' },
  ],
  globals: GLOBALS,
};

/** Engine-first: raw Narsese console with the map beside it. */
const workspaceConsole: Composition = {
  id: 'workspace-console',
  name: 'Console',
  purpose: 'operate',
  glyphId: 'console',
  layout: 'auto',
  columns: 'minmax(0, 1fr) 440px',
  rows: 'minmax(0, 1fr)',
  areas: '"console side"',
  cells: [
    { surface: 'console-surface', area: 'console' },
    { composition: RIGHT_RAIL, area: 'side' },
  ],
  globals: GLOBALS,
};

/** The customisation desk: every UI knob, profiles, and the lens designer. */
const workspaceCustomize: Composition = {
  id: 'workspace-customize',
  name: 'Customize',
  purpose: 'configure',
  glyphId: 'configure',
  layout: 'auto',
  columns: 'minmax(0, 1.2fr) minmax(0, 1fr)',
  rows: 'minmax(0, 1fr) minmax(0, 1fr)',
  areas: '"hud profiles" "hud lenses"',
  cells: [
    { surface: 'config-hud', area: 'hud' },
    { surface: 'config-profiles', area: 'profiles' },
    { surface: 'lens-designer', area: 'lenses' },
  ],
  globals: GLOBALS,
};

/** 3D spatial preset: the same projection through the 3D viewport. */
const workspaceGraph3d: Composition = {
  id: 'workspace-graph-3d',
  name: 'Graph 3D',
  purpose: 'explore',
  glyphId: 'graph',
  layout: 'auto',
  cells: [{ surface: 'graph-surface' }],
  globals: { ...GLOBALS, layer: 'concepts', mode: '3d', fit: 'fit' },
};

/** Twin graphs: two scoped graph surfaces over the same substrate — each pane owns its viewport, lens, layout and selection. */
const workspaceMultiGraph: Composition = {
  id: 'workspace-multi-graph',
  name: 'Twin Graph',
  purpose: 'explore',
  glyphId: 'graph',
  layout: 'auto',
  columns: 'minmax(0, 1fr) minmax(0, 1fr)',
  rows: 'minmax(0, 1fr)',
  areas: '"graph-a graph-b"',
  cells: [
    {
      surface: 'graph-surface',
      area: 'graph-a',
      viewId: 'graph-view-1',
      view: { layer: 'both', lens: 'belief', layout: 'breadthfirst' },
    },
    {
      surface: 'graph-surface',
      area: 'graph-b',
      viewId: 'graph-view-2',
      view: { layer: 'concepts', lens: 'belief', layout: 'grid' },
    },
  ],
  globals: GLOBALS,
};

/** Reasoning instrument bench: graph plus cycle, trace and gate inspectors. */
const workspaceInstrument: Composition = {
  id: 'workspace-instrument',
  name: 'Instrument',
  purpose: 'inspect',
  glyphId: 'instrument',
  layout: 'rail',
  cells: [
    { surface: 'graph-surface', area: 'main' },
    { surface: 's-cycle-controls', area: 'rail' },
    { surface: 's-trace-viewer', area: 'rail' },
    { surface: 's-gate-inspector', area: 'rail' },
    { surface: 's-aspect-panel', area: 'rail' },
  ],
  globals: { ...GLOBALS, layer: 'concepts' },
};

/** Debugging desk: replay, checkpoints, economy, kernel and focus views. */
const workspaceDebug: Composition = {
  id: 'workspace-debug',
  name: 'Debug',
  purpose: 'inspect',
  glyphId: 'instrument',
  layout: 'grid',
  cells: [
    { surface: 's-trace-replay' },
    { surface: 's-checkpoint-browser' },
    { surface: 's-economy-panel' },
    { surface: 's-kernel-panel' },
    { surface: 's-focus-bags' },
  ],
  globals: GLOBALS,
};

/** Authoring desk: config editor plus capability browser. */
const workspaceAuthoring: Composition = {
  id: 'workspace-authoring',
  name: 'Authoring',
  purpose: 'configure',
  glyphId: 'configure',
  layout: 'h',
  cells: [{ surface: 's-config-editor' }, { surface: 's-capability-browser' }],
  globals: GLOBALS,
};

/** Every Workspace arrangement, in preset-menu order. */
export const WORKSPACE_PRESETS: readonly Composition[] = [
  workspaceMissionControl,
  workspace,
  workspaceGraph,
  workspaceNotebook,
  workspaceConsole,
  workspaceCustomize,
  workspaceGraph3d,
  workspaceMultiGraph,
  workspaceInstrument,
  workspaceDebug,
  workspaceAuthoring,
];

for (const preset of WORKSPACE_PRESETS) registerComposition(preset);

/** Workspace app descriptor — one bundle of contributions plus the shell contract. */
export const WORKSPACE_APP: AppDescriptor<'workspace'> = defineApp({
  bundle: defineBundle({
    id: 'workspace',
    name: 'Workspace',
    description: 'Notebook, composer, graph, knowledge and console in one modeless workspace.',
    surfaces: {},
  }),
  icon: 'dashboard',
  composition: workspaceMissionControl,
  connection: {
    url: '/ws',
    reconnect: true,
  },
  capability: 'language',
});

export { workspace as workspaceComposition, workspaceMissionControl };
