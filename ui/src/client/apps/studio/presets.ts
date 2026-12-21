/**
 * Studio presets — the catalogue of compositions the Studio opens on.
 *
 * Each preset is *data*: an ordered set of cells, a layout and global controls.
 * Adding an app is adding a row here; the shell renders it, the URL addresses it.
 * The nested `study` preset proves recursion — a cell that is itself a
 * composition.
 */

import { type Composition, type Globals, registerComposition } from '../../framework/composition';

/** The global controls every graph-bearing preset starts from. */
const GRAPH_GLOBALS: Required<Globals> = {
  lens: 'belief',
  layer: 'both',
  shape: 'graph',
  mode: '2d',
  fit: 'legible',
  filter: 'all',
};

const chatGraph: Composition = {
  id: 'chat-graph',
  name: 'Chat ⇄ Graph',
  layout: 'h',
  cells: [{ surface: 'ask-surface' }, { surface: 'graph-surface' }],
  globals: GRAPH_GLOBALS,
};

const turnMap: Composition = {
  id: 'turn-map',
  name: 'Turn Map',
  layout: 'grid',
  cells: [{ surface: 'ask-surface' }, { surface: 'graph-surface' }, { surface: 's-turn-map' }],
  globals: GRAPH_GLOBALS,
};

const reasoningDesk: Composition = {
  id: 'reasoning-desk',
  name: 'Reasoning Desk',
  layout: 'grid',
  cells: [
    { surface: 'ask-surface' },
    { surface: 'notebook-surface' },
    { surface: 'node-detail-drawer' },
  ],
  globals: GRAPH_GLOBALS,
};

const graph3d: Composition = {
  id: 'graph-3d',
  name: 'Graph — 3D',
  layout: 'auto',
  cells: [{ surface: 'graph-surface' }],
  globals: { ...GRAPH_GLOBALS, layer: 'concepts', mode: '3d', fit: 'fit' },
};

const dashboard: Composition = {
  id: 'dashboard',
  name: 'Dashboard',
  layout: 'h',
  cells: [
    { surface: 'cognitive-metrics' },
    { surface: 'graph-surface' },
    { surface: 'ask-surface' },
  ],
  globals: GRAPH_GLOBALS,
};

/** Recursion: a cell that is itself a composition. */
const study: Composition = {
  id: 'study',
  name: 'Study',
  layout: 'h',
  cells: [{ composition: chatGraph }, { surface: 'notebook-surface' }],
  globals: GRAPH_GLOBALS,
};

/** Instrument — the vivisection bench (UI.18 Phase 1). */
const instrument: Composition = {
  id: 'instrument',
  name: 'Instrument',
  layout: 'rail',
  cells: [
    { surface: 'graph-surface', area: 'main' },
    { surface: 's-cycle-controls', area: 'rail' },
    { surface: 's-trace-viewer', area: 'rail' },
    { surface: 's-gate-inspector', area: 'rail' },
    { surface: 's-aspect-panel', area: 'rail' },
  ],
  globals: { ...GRAPH_GLOBALS, layer: 'concepts' },
};

/** Debugging desk (I3): trace replay, checkpoints, economy, kernel, focus. */
const debugDesk: Composition = {
  id: 'debug-desk',
  name: 'Debug Desk',
  layout: 'grid',
  cells: [
    { surface: 's-trace-replay' },
    { surface: 's-checkpoint-browser' },
    { surface: 's-economy-panel' },
    { surface: 's-kernel-panel' },
    { surface: 's-focus-bags' },
  ],
  globals: GRAPH_GLOBALS,
};

/** Authoring desk (I4): config editor + schema induction, capability/tool browser. */
const authoringDesk: Composition = {
  id: 'authoring',
  name: 'Authoring',
  layout: 'h',
  cells: [{ surface: 's-config-editor' }, { surface: 's-capability-browser' }],
  globals: GRAPH_GLOBALS,
};

/** Every Studio preset. */
export const STUDIO_PRESETS: readonly Composition[] = [
  chatGraph,
  turnMap,
  reasoningDesk,
  graph3d,
  dashboard,
  study,
  instrument,
  debugDesk,
  authoringDesk,
];

/** The composition the Studio opens on when the URL names none. */
export const DEFAULT_STUDIO_COMPOSITION = chatGraph;

/** Register every preset (idempotent). */
export const registerStudioPresets = (): void => {
  for (const preset of STUDIO_PRESETS) registerComposition(preset);
};
