import { WORKSPACE_RECT } from '../core/conversation-layout';
import type { WorkspaceNodeData } from '../core/graph-projection';
import type { Channel, ChannelValue, Delta } from '../modulation/types';
import { getRendererCapability, unsupportedChannels } from '../utils/renderer-capabilities';
import { theme } from '../utils/theme';

const escapeHtml = (text: string): string =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

/**
 * Kind coding (Batch 21, grayscale-first): the card base stays neutral gray;
 * the kind speaks through a colourful emoji glyph plus a muted left-border
 * accent. Prompt/derived families keep their hues so blocks scan by kind at
 * a glance without the whole surface shouting cyan.
 */
const KIND_CODING: Readonly<Record<string, { emoji: string; accent: string }>> = {
  turn: { emoji: '💬', accent: '#8a8a8a' },
  section: { emoji: '📑', accent: '#8a8a8a' },
  heading: { emoji: '🏷️', accent: '#8a8a8a' },
  paragraph: { emoji: '📄', accent: '#8a8a8a' },
  claim: { emoji: '📌', accent: '#7aa2f7' },
  goal: { emoji: '🎯', accent: '#bb9af7' },
  question: { emoji: '❓', accent: '#7dcfff' },
  answer: { emoji: '💡', accent: '#9ece6a' },
  list: { emoji: '📋', accent: '#8a8a8a' },
  table: { emoji: '📊', accent: '#7aa2f7' },
  code: { emoji: '💻', accent: '#9ece6a' },
  math: { emoji: '🧮', accent: '#e0af68' },
  image: { emoji: '🖼️', accent: '#bb9af7' },
  diagram: { emoji: '📐', accent: '#bb9af7' },
  chart: { emoji: '📈', accent: '#7dcfff' },
  citation: { emoji: '📚', accent: '#8a8a8a' },
  'tool-call': { emoji: '🛠️', accent: '#e0af68' },
  'tool-result': { emoji: '🧰', accent: '#e0af68' },
  derivation: { emoji: '🔗', accent: '#e0af68' },
  'derivation-record': { emoji: '🧭', accent: '#ff9e64' },
  'gate-decision': { emoji: '⚖️', accent: '#f7768e' },
  budget: { emoji: '⏰', accent: '#e0af68' },
  command: { emoji: '⌨️', accent: '#8a8a8a' },
  'config-change': { emoji: '⚙️', accent: '#8a8a8a' },
  error: { emoji: '⛔', accent: '#db4b4b' },
  raw: { emoji: '🧾', accent: '#8a8a8a' },
};

export const kindCoding = (kind: string): { emoji: string; accent: string } =>
  KIND_CODING[kind] ?? { emoji: '•', accent: '#8a8a8a' };

/** Neutral dark card chrome: light text on panel gray, kind accent at the left edge. */
export const workspaceCardStyle = (kind: string): Record<string, string> => ({
  backgroundColor: theme.colors.panelHover,
  color: theme.colors.textPrimary,
  fontSize: '13px',
  lineHeight: '1.4',
  padding: '6px 8px',
  border: `1px solid ${theme.colors.borderDefault}`,
  borderLeft: `3px solid ${kindCoding(kind).accent}`,
});

/**
 * Grayscale-first SpaceGraph theme (Batch 21): neutral fill/edges/labels from
 * the token grays; colour survives only as coding — lens truth hues on nodes,
 * the cyan focus ring. Applied at every `SpaceGraph.create` site.
 */
export function spaceGraphTheme(): {
  background: string;
  node: { fill: string; stroke: string };
  edge: { color: string; labelColor: string };
  label: { color: string; fontSize: number };
  selection: string;
  hover: string;
  focus: string;
} {
  return {
    background: theme.colors.void,
    node: { fill: theme.colors.textSecondary, stroke: theme.colors.borderDefault },
    edge: { color: theme.colors.borderDefault, labelColor: theme.colors.textSecondary },
    label: { color: theme.colors.textPrimary, fontSize: 26 },
    selection: theme.colors.textPrimary,
    hover: theme.colors.textPrimary,
    focus: theme.colors.accentCyan,
  };
}

/**
 * SpaceGraph node spec for one workspace block (N3): an HtmlNode card sized to
 * the shared workspace rect, pinned at its grid position. `data.width/height`
 * are the layout bounds SpaceGraph's size-aware layouts collide against, and
 * `pinned` keeps force layouts from moving the grid (glyphs still repel off it).
 */
export function workspaceNodeSpec(
  node: WorkspaceNodeData,
  position: [number, number, number]
): {
  id: string;
  type: string;
  label: string;
  position: [number, number, number];
  data: Record<string, unknown>;
} {
  return {
    id: node.id,
    type: 'HtmlNode',
    label: node.label,
    position,
    data: {
      html: `${kindCoding(node.kind).emoji} ${escapeHtml(node.label)}`,
      width: WORKSPACE_RECT.width,
      height: WORKSPACE_RECT.height,
      workspace: true,
      kind: node.kind,
      pinned: true,
      color: theme.colors.panelHover,
      label: node.label,
      style: workspaceCardStyle(node.kind),
    },
  };
}

function getSupport3D(): ReadonlySet<Channel> {
  return getRendererCapability('graph-3d')?.node ?? new Set();
}

function getSupport3DEdges(): ReadonlySet<Channel> {
  return getRendererCapability('graph-3d')?.edge ?? new Set();
}

/**
 * Grayscale edge base (Batch 21): SG edges default to bright cyan
 * (`EdgeColors.DEFAULT`) at thickness 3; every surface edge starts neutral
 * gray and thin here, and lens channels repaint coding hues over it.
 */
export const grayEdgeData = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  ...extra,
  color: theme.colors.borderDefault,
  thickness: 1.5,
});

export const checkUnsupportedChannels = (
  delta: Delta,
  isEdge: (id: string) => boolean
): Channel[] => unsupportedChannels(delta, 'graph-3d', isEdge);

function applyNodeVisuals(
  node: {
    object?: {
      material?: { color: { set: (c: string) => void }; opacity: number; needsUpdate: boolean };
      scale: { setScalar: (s: number) => void };
    };
    data?: Record<string, unknown>;
  },
  channels: Partial<Record<Channel, ChannelValue>>
): void {
  if (!node.object) return;

  for (const [ch, value] of Object.entries(channels)) {
    switch (ch as Channel) {
      case 'color':
        node.object.material?.color.set(value as string);
        break;
      case 'opacity':
        if (node.object.material) {
          node.object.material.opacity = value as number;
          node.object.material.needsUpdate = true;
        }
        break;
      case 'size': {
        const scale = (value as number) / 40;
        node.object.scale.setScalar(scale);
        break;
      }
      case 'z':
        // z-position handled by layout — skip per-node
        break;
    }
  }
}

function applyEdgeVisuals(
  edge: {
    object?: { material?: { color: { set: (c: string) => void }; opacity: number } };
    setColor?: (color: string) => void;
    width?: number;
  },
  channels: Partial<Record<Channel, ChannelValue>>
): void {
  for (const [ch, value] of Object.entries(channels)) {
    switch (ch as Channel) {
      case 'edge-color':
      case 'color':
        // SG edges are compound objects (line + arrowheads…): their own
        // setColor is the only repaint that reaches every part. Without it
        // edges keep SG's bright-cyan default no matter what the lens says.
        if (edge.setColor) edge.setColor(value as string);
        else if (edge.object?.material) {
          edge.object.material.color.set(value as string);
        }
        break;
      case 'width':
        edge.width = value as number;
        break;
      case 'opacity':
        if (edge.object?.material) {
          edge.object.material.opacity = value as number;
        }
        break;
    }
  }
}

export function applyDelta(
  sg: {
    getNode?: (id: string) => any;
    getEdge?: (id: string) => any;
    updatePosition?: (id: string, position: [number, number, number]) => void;
  },
  delta: Delta
): void {
  for (const [id, channels] of delta) {
    const edge = sg.getEdge ? sg.getEdge(id) : undefined;
    if (edge) {
      applyEdgeVisuals(edge, channels);
      continue;
    }
    const node = sg.getNode ? sg.getNode(id) : undefined;
    if (node) {
      applyNodeVisuals(node, channels);
      // Apply z-position for 3D temporal mapping
      if (channels.z !== undefined && sg.updatePosition) {
        const z = channels.z as number;
        const pos = node.position ?? [0, 0, 0];
        sg.updatePosition(id, [pos[0], pos[1], z]);
      }
    }
  }
}

export function clearNodeStyles(sg: { graph: { nodes: Map<string, any> } }): void {
  for (const node of sg.graph.nodes.values()) {
    if (!node.object) continue;
    if (node.object.material) {
      node.object.material.color.set(theme.colors.textSecondary);
      node.object.material.opacity = 0.15;
      node.object.material.needsUpdate = true;
    }
    node.object.scale.setScalar(1);
  }
}
