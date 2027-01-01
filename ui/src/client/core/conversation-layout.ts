/**
 * Conversation layouts (§5.3, Phase 2.2): deterministic projections of the
 * WorkspaceGraph into node positions for the Graph renderer. Each layout is a
 * pure function of the graph, so it is testable without Cytoscape and
 * reproducible for captures; the layout registry runs the result through a
 * `preset` layout. Concept layouts arrange the reasoning graph by topology —
 * these arrange the semantic conversation by sequence, topic, artifact and
 * source, reusing the same substrate.
 *
 * The catalog is the SSOT (D2): `ConversationLayoutId` derives from the keys
 * of `CONVERSATION_LAYOUT_DEFS`, so adding a layout is one entry and no hand
 * tuple to edit.
 */

import { defineCatalog } from '../framework/catalog';
import { blockDescriptor } from './block-descriptors';
import { blockOrder } from './navigation';
import type { CreatedBy, Ref, SemanticBlock, WorkspaceGraph } from './workspace-graph';

export interface ConversationLayoutFacets {
  /** Short description for tooltips. */
  readonly description: string;
  /** Per-layout UI state keys (B3) — future: which blocks are selected, etc. */
  readonly states?: readonly string[];
}

export type ConversationLayoutEntry = {
  readonly label: string;
} & ConversationLayoutFacets;

export const CONVERSATION_LAYOUT_DEFS = defineCatalog({
  'chronological-flow': {
    label: 'Chronological flow',
    description: 'Conversation and events in document order, flowing column by column.',
  },
  'semantic-map': {
    label: 'Semantic map',
    description: 'Claims clustered by same-topic links, remaining blocks grouped by kind.',
  },
  'artifact-map': {
    label: 'Artifact map',
    description: 'Typed outputs at the centre, their conversational context around them.',
  },
  'source-view': {
    label: 'Source view',
    description: 'One lane per source: user, LM, reasoner, tool, system.',
  },
} as const);

/** The semantic id of a conversation layout — the catalog keys are its source (D2). */
export type ConversationLayoutId = keyof typeof CONVERSATION_LAYOUT_DEFS.definition;

/** Every layout id, in catalog order. */
export const CONVERSATION_LAYOUT_IDS = CONVERSATION_LAYOUT_DEFS.ids;

export const conversationLayoutDef = (id: ConversationLayoutId): ConversationLayoutEntry =>
  CONVERSATION_LAYOUT_DEFS.get(id)!;

/** The layout ids a facet selects, in catalog order — the one way a partial set is read. */
export const conversationLayoutIdsWhere = (
  facet: (def: ConversationLayoutEntry) => boolean
): ConversationLayoutId[] => CONVERSATION_LAYOUT_DEFS.where(facet);

/** Back-compat alias. */
export const CONVERSATION_LAYOUT_CATALOG = CONVERSATION_LAYOUT_DEFS.definition;

export interface Point {
  x: number;
  y: number;
}

export type ConversationPositions = Map<Ref, Point>;

const COLUMN = 260;
const ROW = 150;
const FLOW_ROWS = 8;

const isArtifact = (block: SemanticBlock): boolean => blockDescriptor(block.kind).artifact;

const SOURCE_ORDER: readonly CreatedBy[] = ['user', 'lm', 'reasoner', 'tool', 'system'];

/** Every block in document order, then any detached block, so no node is left unplaced. */
export const blocksInOrder = (graph: WorkspaceGraph): SemanticBlock[] => {
  const ordered = blockOrder(graph)
    .map((id) => graph.blocks.get(id))
    .filter((block): block is SemanticBlock => !!block);
  const seen = new Set(ordered.map((block) => block.id));
  for (const block of graph.blocks.values()) if (!seen.has(block.id)) ordered.push(block);
  return ordered;
};

const chronologicalFlow = (blocks: readonly SemanticBlock[]): ConversationPositions => {
  const positions: ConversationPositions = new Map();
  blocks.forEach((block, index) => {
    const column = Math.floor(index / FLOW_ROWS);
    const row = index % FLOW_ROWS;
    const y = column % 2 ? FLOW_ROWS - 1 - row : row;
    positions.set(block.id, { x: column * COLUMN, y: y * ROW });
  });
  return positions;
};

const unionFind = () => {
  const parent = new Map<Ref, Ref>();
  const find = (x: Ref): Ref => {
    const p = parent.get(x);
    if (p === undefined || p === x) {
      parent.set(x, x);
      return x;
    }
    const root = find(p);
    parent.set(x, root);
    return root;
  };
  return { find, union: (a: Ref, b: Ref) => parent.set(find(a), find(b)) };
};

/** Blocks connected by `same-topic` links are one group; the rest group by kind. */
const topicKeyFor = (graph: WorkspaceGraph, blocks: readonly SemanticBlock[]) => {
  const uf = unionFind();
  for (const block of blocks) uf.find(block.id);
  for (const link of graph.links.values()) {
    if (link.kind === 'same-topic') uf.union(link.source, link.target);
  }
  const sizes = new Map<Ref, number>();
  for (const block of blocks) {
    const root = uf.find(block.id);
    sizes.set(root, (sizes.get(root) ?? 0) + 1);
  }
  return (block: SemanticBlock): string => {
    const root = uf.find(block.id);
    return (sizes.get(root) ?? 1) > 1 ? `topic:${root}` : `kind:${block.kind}`;
  };
};

const groupedBy = <T>(items: readonly T[], key: (item: T) => string): T[][] => {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(key(item));
    if (group) group.push(item);
    else groups.set(key(item), [item]);
  }
  return [...groups.values()];
};

const semanticMap = (
  graph: WorkspaceGraph,
  blocks: readonly SemanticBlock[]
): ConversationPositions => {
  const groups = groupedBy(blocks, topicKeyFor(graph, blocks));
  const lanesPerRow = Math.max(1, Math.ceil(Math.sqrt(groups.length)));
  const laneHeight = Math.max(1, ...groups.map((group) => group.length));
  const rowHeight = (laneHeight + 1) * ROW;
  const positions: ConversationPositions = new Map();
  groups.forEach((members, index) => {
    const x = (index % lanesPerRow) * COLUMN;
    const rowY = Math.floor(index / lanesPerRow) * rowHeight;
    members.forEach((block, i) => {
      positions.set(block.id, { x, y: rowY + i * ROW });
    });
  });
  return positions;
};

const artifactMap = (blocks: readonly SemanticBlock[]): ConversationPositions => {
  const artifacts = blocks.filter(isArtifact);
  const others = blocks.filter((block) => !isArtifact(block));
  const positions: ConversationPositions = new Map();
  const columns = Math.max(1, Math.ceil(Math.sqrt(artifacts.length || 1)));
  const rows = Math.max(1, Math.ceil(artifacts.length / columns));
  artifacts.forEach((block, index) => {
    positions.set(block.id, {
      x: ((index % columns) - (columns - 1) / 2) * COLUMN,
      y: (Math.floor(index / columns) - (rows - 1) / 2) * ROW,
    });
  });
  const radius = (Math.max(columns, rows) * Math.max(COLUMN, ROW)) / 2 + COLUMN;
  others.forEach((block, index) => {
    const angle = (index / Math.max(1, others.length)) * Math.PI * 2;
    positions.set(block.id, { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius });
  });
  return positions;
};

const sourceView = (blocks: readonly SemanticBlock[]): ConversationPositions => {
  const lanes = new Map<CreatedBy, SemanticBlock[]>();
  for (const block of blocks) {
    const lane = lanes.get(block.createdBy);
    if (lane) lane.push(block);
    else lanes.set(block.createdBy, [block]);
  }
  const positions: ConversationPositions = new Map();
  for (const [laneIndex, source] of SOURCE_ORDER.entries()) {
    const lane = lanes.get(source);
    if (!lane) continue;
    lane.forEach((block, index) => {
      positions.set(block.id, { x: laneIndex * COLUMN, y: index * ROW });
    });
  }
  return positions;
};

/**
 * Workspace rect size (N3): the one definition both renderers draw, so layout
 * bounds and rendered size cannot drift apart per surface.
 */
export const WORKSPACE_RECT = { width: 192, height: 64 } as const;

/**
 * Workspace cell (Batch 21): larger than the rect by a generous gutter, so
 * the deterministic per-block jitter below can breathe without ever
 * overlapping a neighbour (worst-case centre distance stays ≥ rect size).
 */
export const WORKSPACE_CELL = { width: 240, height: 96 } as const;

export interface WorkspaceGridSize {
  readonly cols: number;
  readonly rows: number;
  readonly width: number;
  readonly height: number;
}

export const workspaceGridSize = (count: number): WorkspaceGridSize => {
  if (count <= 0) return { cols: 0, rows: 0, width: 0, height: 0 };
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  return {
    cols,
    rows,
    width: cols * WORKSPACE_CELL.width - (WORKSPACE_CELL.width - WORKSPACE_RECT.width),
    height: rows * WORKSPACE_CELL.height - (WORKSPACE_CELL.height - WORKSPACE_RECT.height),
  };
};

/** FNV-1a hash of a block id in [0, 1) — the deterministic jitter source (same pattern as graph-minimap). */
const hash01 = (s: string): number => {
  let hash = 2166136261;
  for (let i = 0; i < s.length; i++) {
    hash ^= s.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 2 ** 32;
};

/**
 * Deterministic workspace-block grid (N3, Batch 21 organic jitter): blocks
 * sit on a fixed lattice, each nudged by an id-hashed offset within the
 * cell slack (mean-recentred so the cloud stays centred on `anchor`).
 * Renderer-agnostic — the Cytoscape viewport strips blocks here after
 * glyph-only layouts, SpaceGraph pins them here — so workspace–workspace
 * overlap is zero by construction on either surface, whatever the glyph
 * layout does, while the eye no longer reads a spreadsheet.
 */
export function workspaceGridPositions(
  graph: WorkspaceGraph,
  anchor: Point
): ConversationPositions {
  const blocks = blocksInOrder(graph);
  const { cols, width, height } = workspaceGridSize(blocks.length);
  const slackX = (WORKSPACE_CELL.width - WORKSPACE_RECT.width) / 2;
  const slackY = (WORKSPACE_CELL.height - WORKSPACE_RECT.height) / 2;
  const jitters = blocks.map((block) => ({
    x: (hash01(block.id) - 0.5) * 2 * slackX,
    y: (hash01(`${block.id}:y`) - 0.5) * 2 * slackY,
  }));
  const meanX = jitters.reduce((sum, j) => sum + j.x, 0) / Math.max(1, jitters.length);
  const meanY = jitters.reduce((sum, j) => sum + j.y, 0) / Math.max(1, jitters.length);
  const positions: ConversationPositions = new Map();
  blocks.forEach((block, i) => {
    positions.set(block.id, {
      x:
        anchor.x -
        width / 2 +
        WORKSPACE_RECT.width / 2 +
        (i % cols) * WORKSPACE_CELL.width +
        jitters[i]!.x -
        meanX,
      y:
        anchor.y -
        height / 2 +
        WORKSPACE_RECT.height / 2 +
        Math.floor(i / cols) * WORKSPACE_CELL.height +
        jitters[i]!.y -
        meanY,
    });
  });
  return positions;
}

/**
 * Anchor for a surface-side workspace grid (N3): left of the glyph cloud with
 * clearance for force layouts to settle glyphs in. Cytoscape anchors from the
 * laid-out glyph bounding box instead (it knows the cloud); SpaceGraph
 * surfaces pin at this fixed anchor and let repulsion keep glyphs clear.
 */
export const workspaceGridAnchor = (_count: number): Point => ({
  // workspaceGridPositions treats the anchor as the grid's centre and subtracts
  // half the grid width; passing -(width/2)-300 here double-shifted the grid a
  // full width away from the concept cloud. Centre left of the cloud by gap.
  x: -300,
  y: 0,
});

/** Deterministic positions for every block under one conversation layout. */
export function conversationPositions(
  graph: WorkspaceGraph,
  layout: ConversationLayoutId
): ConversationPositions {
  const blocks = blocksInOrder(graph);
  switch (layout) {
    case 'chronological-flow':
      return chronologicalFlow(blocks);
    case 'semantic-map':
      return semanticMap(graph, blocks);
    case 'artifact-map':
      return artifactMap(blocks);
    case 'source-view':
      return sourceView(blocks);
  }
}
