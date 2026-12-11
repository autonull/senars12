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
      html: escapeHtml(node.label),
      width: WORKSPACE_RECT.width,
      height: WORKSPACE_RECT.height,
      workspace: true,
      kind: node.kind,
      pinned: true,
      color: theme.colors.accentCyan,
      label: node.label,
    },
  };
}

function getSupport3D(): ReadonlySet<Channel> {
  return getRendererCapability('graph-3d')?.node ?? new Set();
}

function getSupport3DEdges(): ReadonlySet<Channel> {
  return getRendererCapability('graph-3d')?.edge ?? new Set();
}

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
    width?: number;
  },
  channels: Partial<Record<Channel, ChannelValue>>
): void {
  for (const [ch, value] of Object.entries(channels)) {
    switch (ch as Channel) {
      case 'edge-color':
      case 'color':
        if (edge.object?.material) {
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
      node.object.material.color.set(theme.colors.accentCyan);
      node.object.material.opacity = 0.15;
      node.object.material.needsUpdate = true;
    }
    node.object.scale.setScalar(1);
  }
}
