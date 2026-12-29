import type { Core } from 'cytoscape';
import type { Channel, ChannelValue, Delta } from '../modulation/types';
import { nodeSize } from './graph-scaling';
import { getRendererCapability } from './renderer-capabilities';
import { numericToken, theme, truthColor } from './theme';

const confidenceOpacityMin = numericToken('colors.confidence.opacity-min', 0.3);
const confidenceOpacityMax = numericToken('colors.confidence.opacity-max', 1);

const confidenceToOpacity = (c: number): number =>
  confidenceOpacityMin + (confidenceOpacityMax - confidenceOpacityMin) * c;

function getSupport2D(): ReadonlySet<Channel> {
  return getRendererCapability('graph-2d')?.node ?? new Set();
}

function getSupport2DEdges(): ReadonlySet<Channel> {
  return getRendererCapability('graph-2d')?.edge ?? new Set();
}

interface StyleChanges {
  'background-color'?: string;
  opacity?: number;
  width?: number;
  height?: number;
  label?: string;
  'border-style'?: string;
  'border-width'?: number;
  'border-color'?: string;
  'z-index'?: number;
  'line-style'?: string;
}

interface EdgeStyleChanges {
  width?: number;
  'line-color'?: string;
  'line-style'?: string;
  opacity?: number;
  'target-arrow-color'?: string;
}

function channelToStyles(channels: Partial<Record<Channel, ChannelValue>>): StyleChanges {
  const styles: StyleChanges = {};
  const support = getSupport2D();
  for (const [ch, value] of Object.entries(channels)) {
    if (!support.has(ch as Channel)) continue;
    switch (ch as Channel) {
      case 'color':
        if (typeof value === 'string') styles['background-color'] = value;
        break;
      case 'opacity':
        if (typeof value === 'number') styles.opacity = value;
        break;
      case 'size': {
        if (typeof value !== 'number') break;
        styles.width = value;
        styles.height = value;
        break;
      }
      case 'label':
        if (typeof value === 'string') styles.label = value;
        break;
      case 'stroke.dash':
        styles['border-style'] = 'dashed';
        break;
      case 'stroke.width':
        if (typeof value !== 'number') break;
        styles['border-width'] = value;
        styles['border-color'] = theme.colors.borderDefault;
        break;
      case 'z':
        if (typeof value === 'number') styles['z-index'] = Math.round(value);
        break;
    }
  }
  return styles;
}

function edgeChannelToStyles(channels: Partial<Record<Channel, ChannelValue>>): EdgeStyleChanges {
  const styles: EdgeStyleChanges = {};
  const support = getSupport2DEdges();
  for (const [ch, value] of Object.entries(channels)) {
    if (!support.has(ch as Channel)) continue;
    switch (ch as Channel) {
      case 'width':
        if (typeof value === 'number') styles.width = value;
        break;
      case 'edge-color':
      case 'color':
        if (typeof value === 'string') {
          styles['line-color'] = value;
          styles['target-arrow-color'] = value;
        }
        break;
      case 'line-style':
        if (typeof value === 'string') styles['line-style'] = value;
        break;
      case 'opacity':
        if (typeof value === 'number') styles.opacity = value;
        break;
    }
  }
  return styles;
}

export function applyDelta(cy: Core, delta: Delta): void {
  cy.batch(() => {
    for (const [id, channels] of delta) {
      const el = cy.getElementById(id);
      if (!el.length) continue;
      const isEdge = el.isEdge();
      const styles = isEdge ? edgeChannelToStyles(channels) : channelToStyles(channels);
      el.style(styles as Record<string, unknown>);
    }
  });
}

export function clearNodeStyles(cy: Core): void {
  const area = cy.width() * cy.height();
  const count = cy.nodes().length;
  cy.batch(() => {
    for (const node of cy.nodes()) {
      if (node.hasClass('workspace')) continue;

      const data = node.data();
      const priority = data.priority ?? 0.5;
      const confidence = data.confidence ?? 0.9;
      const truth = data.truth as { frequency?: number; confidence?: number } | undefined;
      const frequency = truth?.frequency ?? 0.5;
      const isContradiction = data.isContradiction === true;

      // Mnemonic: goal nodes are teleological (magenta), beliefs are truth-hued,
      // contradictions are error-red. Color carries meaning; chrome stays gray.
      const isGoal = data.nodeType === 'goal' || data.kind === 'goal';
      const baseColor = isContradiction
        ? theme.colors.error
        : isGoal
          ? theme.colors.accentMagenta
          : truthColor(frequency);
      const baseSize = nodeSize(priority, count, area);
      const baseOpacity = confidenceToOpacity(confidence);

      node.style({
        'background-color': baseColor,
        opacity: baseOpacity,
        width: baseSize,
        height: baseSize,
        'border-width': isContradiction ? 3 : 0,
        'border-color': isContradiction ? theme.colors.error : 'transparent',
      });
    }
  });
}
