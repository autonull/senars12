/**
 * Workspace — the unified, modeless IDE/notebook.
 *
 * One persistent grid, no modes and no pages to navigate between. Every pane
 * renders the same workspace substrate, so a keystroke in the composer is
 * visible in the document, the graph and the inspector at once. Panes are never
 * modal: nothing covers anything else.
 *
 * The shell owns chrome and grid; this module owns arrangement data. Every
 * arrangement is a registered composition (`?preset=<id>` addresses it).
 */

import { css, html, type TemplateResult } from 'lit';
import { customElement } from 'lit/decorators.js';
import { BaseComponent } from '../../core/base-component';
import { registerSurfaceLoader } from '../../core/surface-loaders';
import { type AppDescriptor, defineApp } from '../../framework/app';
import { defineBundle } from '../../framework/bundle';
import { type Composition, type Globals, registerComposition } from '../../framework/composition';
import '../../components/composer';
import '../../components/knowledge';
import '../../components/status-rail';
import '../../components/instrument/lazy-arcade-workbench';
import '../../components/instrument/lazy-logic-workbench';
import '../../components/instrument/lazy-oracle-inspector';
import '../../components/instrument/lazy-systems-panels';
import '../../components/studio/lazy-capability-map';
import '../../core/logic-commands';

registerSurfaceLoader(['config-hud'], () => import('../../components/config-hud'));
registerSurfaceLoader(['config-profiles'], () => import('../../components/config-profiles'));
registerSurfaceLoader(['notebook-surface'], () => import('../../components/notebook-surface'));
registerSurfaceLoader(['console-surface'], () => import('../../components/console-surface'));
registerSurfaceLoader(['lens-designer'], () => import('../../components/lens-designer'));
registerSurfaceLoader(['s-aspect-panel'], () => import('../../components/aspect-panel'));
registerSurfaceLoader(
  ['s-capability-browser'],
  () => import('../../components/studio/capability-browser')
);
registerSurfaceLoader(
  ['s-checkpoint-browser'],
  () => import('../../components/studio/checkpoint-browser')
);
registerSurfaceLoader(['s-config-editor'], () => import('../../components/studio/config-editor'));
registerSurfaceLoader(['s-economy-panel'], () => import('../../components/studio/economy-panel'));
registerSurfaceLoader(['s-focus-bags'], () => import('../../components/studio/focus-bags'));
registerSurfaceLoader(['s-kernel-panel'], () => import('../../components/studio/kernel-panel'));
registerSurfaceLoader(['s-trace-replay'], () => import('../../components/studio/trace-replay'));
registerSurfaceLoader(
  ['s-counterfactual-panel'],
  () => import('../../components/instrument/counterfactual-panel')
);
registerSurfaceLoader(
  ['s-cycle-controls'],
  () => import('../../components/instrument/cycle-controls')
);
registerSurfaceLoader(
  ['s-derivation-hierarchy'],
  () => import('../../components/instrument/derivation-hierarchy')
);
registerSurfaceLoader(
  ['s-drive-inspector'],
  () => import('../../components/instrument/drive-inspector')
);
registerSurfaceLoader(
  ['s-evidence-braid'],
  () => import('../../components/instrument/evidence-braid')
);
registerSurfaceLoader(
  ['s-gate-inspector'],
  () => import('../../components/instrument/gate-inspector')
);
registerSurfaceLoader(['s-trace-viewer'], () => import('../../components/instrument/trace-viewer'));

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
 * Mission-control composer: docked in its cell above the graph (TODO35 P0).
 */
@customElement('mission-composer')
export class MissionComposer extends BaseComponent {
  static override styles = css`
    :host { display: block; height: 100%; min-height: 0; overflow: auto; }
    senars-composer { display: block; min-height: 100%; }
  `;

  protected override render(): TemplateResult {
    return html`<senars-composer placement="docked"></senars-composer>`;
  }
}

const GLOBALS: Globals = {
  lens: 'belief',
  layer: 'concepts',
  shape: 'graph',
  mode: '2d',
  fit: 'legible',
  filter: 'all',
};

/**
 * The sharded Knowledge inspector (TODO36 §4): one tab group whose default
 * active tab is Claims; every sibling is a real, independently dockable
 * surface. Used as a cell (or nested composition) across reading presets.
 */
const KNOWLEDGE_TABS: Composition = {
  id: 'knowledge-tabs',
  name: 'Knowledge',
  layout: 'v',
  columns: 'minmax(0, 1fr)',
  rows: 'minmax(0, 1fr)',
  areas: '"knowledge"',
  cells: [
    { surface: 'knowledge-claims', area: 'knowledge' },
    { surface: 'knowledge-contradictions', area: 'knowledge' },
    { surface: 'knowledge-proofs', area: 'knowledge' },
    { surface: 'knowledge-memory', area: 'knowledge' },
    { surface: 'knowledge-context', area: 'knowledge' },
    { surface: 'knowledge-metta', area: 'knowledge' },
    { surface: 'knowledge-notebook', area: 'knowledge' },
    { surface: 'knowledge-audit', area: 'knowledge' },
  ],
  globals: GLOBALS,
};

const DOCUMENT_COLUMN: Composition = {
  id: 'workspace-document',
  name: 'Document',
  layout: 'v',
  columns: 'minmax(0, 1fr)',
  rows: 'minmax(0, 1fr) 0.35fr',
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
    {
      surface: 'graph-surface',
      area: 'graph',
      viewId: 'rail-graph',
      view: { layer: 'concepts', lens: 'belief', layout: 'cose' },
    },
    { composition: KNOWLEDGE_TABS, area: 'knowledge' },
  ],
  globals: GLOBALS,
};

/** Overview: derivation graph over the docked composer, sharded Knowledge rail. */
const workspaceMissionControl: Composition = {
  id: 'workspace-mission-control',
  name: 'Overview',
  purpose: 'operate',
  glyphId: 'mission',
  layout: 'grid',
  columns: 'minmax(0, 1fr) 340px',
  rows: 'minmax(0, 1fr) auto',
  areas: '"main inspector" "composer inspector"',
  cells: [
    {
      surface: 'graph-surface',
      area: 'main',
      viewId: 'mission-graph',
      view: { layer: 'conversation', lens: 'belief', layout: 'cose' },
    },
    { surface: 'mission-composer', area: 'composer' },
    { composition: KNOWLEDGE_TABS, area: 'inspector' },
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

/** Graph-first: the concept map takes the field, the composer sits beneath it. */
const workspaceGraph: Composition = {
  id: 'workspace-graph',
  name: 'Graph Studio',
  purpose: 'explore',
  glyphId: 'graph',
  layout: 'auto',
  columns: 'minmax(0, 1fr) 380px',
  rows: 'minmax(0, 1fr) 0.35fr',
  areas: '"graph knowledge" "composer knowledge"',
  cells: [
    {
      surface: 'graph-surface',
      area: 'graph',
      viewId: 'studio-graph',
      view: { layer: 'concepts', lens: 'belief', layout: 'cose' },
    },
    { surface: 'composer-surface', area: 'composer' },
    { composition: KNOWLEDGE_TABS, area: 'knowledge' },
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
    { composition: KNOWLEDGE_TABS, area: 'knowledge' },
  ],
  globals: GLOBALS,
};

/** Engine-first: raw Narsese console with the map and inspector beside it. */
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

/** Twin graphs: two scoped graph surfaces over the same substrate. */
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
      view: { layer: 'concepts', lens: 'belief', layout: 'cose' },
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

/** Knowledge Treemap: claims sized/coloured by confidence, inspector beside. */
const workspaceKnowledge: Composition = {
  id: 'workspace-knowledge',
  name: 'Knowledge Treemap',
  purpose: 'explore',
  glyphId: 'knowledge',
  layout: 'auto',
  columns: 'minmax(0, 1fr) 380px',
  rows: 'minmax(0, 1fr)',
  areas: '"graph knowledge"',
  cells: [
    {
      surface: 'graph-surface',
      area: 'graph',
      viewId: 'knowledge-treemap',
      view: {
        source: 'knowledge:claims',
        visualization: 'treemap',
        encoding: {
          size: { metric: 'confidence' },
          color: { metric: 'confidence', scale: 'sequential' },
        },
      },
    },
    { composition: KNOWLEDGE_TABS, area: 'knowledge' },
  ],
  globals: GLOBALS,
};

/** Knowledge Bubble: same claims dataset, bubble packing. */
const knowledgeBubble: Composition = {
  id: 'knowledge-bubble',
  name: 'Knowledge Bubble',
  purpose: 'explore',
  glyphId: 'knowledge',
  layout: 'auto',
  columns: 'minmax(0, 1fr) 380px',
  rows: 'minmax(0, 1fr)',
  areas: '"graph knowledge"',
  cells: [
    {
      surface: 'graph-surface',
      area: 'graph',
      viewId: 'knowledge-bubble',
      view: {
        source: 'knowledge:claims',
        visualization: 'bubble',
        encoding: {
          size: { metric: 'confidence' },
          color: { metric: 'confidence', scale: 'sequential' },
        },
      },
    },
    { composition: KNOWLEDGE_TABS, area: 'knowledge' },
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
    { surface: 's-status-rail', area: 'rail' },
    { surface: 's-cycle-controls', area: 'rail' },
    { surface: 's-trace-viewer', area: 'rail' },
    { surface: 's-trace-replay', area: 'rail' },
    { surface: 's-gate-inspector', area: 'rail' },
    { surface: 's-drive-inspector', area: 'rail' },
    { surface: 's-derivation-hierarchy', area: 'rail' },
    { surface: 's-evidence-braid', area: 'rail' },
    { surface: 's-counterfactual-panel', area: 'rail' },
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
    { surface: 's-status-rail' },
    { surface: 's-trace-replay' },
    { surface: 's-checkpoint-browser' },
    { surface: 's-economy-panel' },
    { surface: 's-kernel-panel' },
    { surface: 's-focus-bags' },
    { surface: 's-drive-inspector' },
    { surface: 's-counterfactual-panel' },
    { surface: 's-evidence-braid' },
    { surface: 's-derivation-hierarchy' },
    { surface: 'lazy-capability-map' },
    { surface: 'lazy-oracle-inspector' },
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

/** Logic bench: deterministic axiomatic proofs, models and conversion. */
const workspaceLogic: Composition = {
  id: 'workspace-logic',
  name: 'Logic',
  purpose: 'operate',
  glyphId: 'instrument',
  layout: 'grid',
  columns: 'minmax(0, 1fr) 380px',
  rows: 'minmax(0, 1fr)',
  areas: '"logic knowledge"',
  cells: [
    { surface: 'lazy-logic-workbench', area: 'logic' },
    { composition: KNOWLEDGE_TABS, area: 'knowledge' },
  ],
  globals: GLOBALS,
};

/** Capability product map + honest oracle engine availability/run surface. */
const workspaceCapabilities: Composition = {
  id: 'workspace-capabilities',
  name: 'Capabilities',
  purpose: 'configure',
  glyphId: 'configure',
  layout: 'grid',
  columns: 'minmax(0, 1.15fr) minmax(0, 1fr)',
  rows: 'minmax(0, 1fr)',
  areas: '"map oracles"',
  cells: [
    { surface: 'lazy-capability-map', area: 'map' },
    { surface: 'lazy-oracle-inspector', area: 'oracles' },
  ],
  globals: GLOBALS,
};

/** Arcade bench: deterministic seeded games, scorecard and cognitive explanations. */
const workspaceArcade: Composition = {
  id: 'workspace-arcade',
  name: 'Arcade',
  purpose: 'explore',
  glyphId: 'mission',
  layout: 'auto',
  cells: [{ surface: 'lazy-arcade-workbench' }],
  globals: GLOBALS,
};

/** Systems bench: read-only autonomy, self, learning, RLFP, loop/decision, analysis and RL inspectors. */
const workspaceSystems: Composition = {
  id: 'workspace-systems',
  name: 'Systems',
  purpose: 'inspect',
  glyphId: 'instrument',
  layout: 'grid',
  cells: [
    { surface: 'lazy-autonomy-panel' },
    { surface: 'lazy-self-panel' },
    { surface: 'lazy-learning-panel' },
    { surface: 'lazy-rlfp-panel' },
    { surface: 'lazy-loop-panel' },
    { surface: 'lazy-analysis-panel' },
    { surface: 'lazy-rl-panel' },
    { surface: 'lazy-focus-panel' },
    { surface: 'lazy-faculty-panel' },
    { surface: 'lazy-nl-panel' },
    { surface: 'lazy-premise-panel' },
    { surface: 'lazy-schema-panel' },
    { surface: 'lazy-transport-panel' },
  ],
  globals: GLOBALS,
};

/** Every Workspace arrangement, in preset-menu order. */
export const WORKSPACE_PRESETS: readonly Composition[] = [
  workspaceMissionControl,
  workspace,
  workspaceGraph,
  workspaceNotebook,
  workspaceConsole,
  workspaceLogic,
  workspaceArcade,
  workspaceCapabilities,
  workspaceSystems,
  workspaceKnowledge,
  knowledgeBubble,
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

export { KNOWLEDGE_TABS, workspace as workspaceComposition, workspaceMissionControl };
