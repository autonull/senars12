import type { GraphNodeData } from '@senars/core';
import { html, type TemplateResult } from 'lit';
import { EDGE_TYPES } from '../../shared/constants';
import type { ExplainLink } from '../core/explain';
import type { RevisionEntry } from '../core/index';
import { fieldMeta, formatField } from '../utils/field-catalog';
import { renderField } from '../utils/render-field';
import { theme, truthColor } from '../utils/theme';

/** Convert engine-prefixed nodeType (e.g. "nar:concept", "metta:atom") to a user-friendly label. */
export function formatNodeType(nodeType: string): string {
  const labels: Record<string, string> = {
    'nar:concept': 'Concept',
    'metta:atom': 'Atom',
    'metta:skill': 'Skill',
  };
  return labels[nodeType] ?? nodeType;
}

export interface NodeOverviewView {
  readonly node: GraphNodeData;
  readonly nodeId: string;
  readonly truthFrequency: number;
  readonly truthConfidence: number;
  readonly hasDerivations: boolean;
  readonly onTruthInput: (value: number) => void;
  readonly onWhy: () => void;
}

export function renderNodeOverview(view: NodeOverviewView): TemplateResult {
  const { node: n, nodeId, truthFrequency, truthConfidence } = view;
  const truthFill = truthColor(truthFrequency);
  return html`
    <div class="section-title">Node Details</div>
    <div class="field">
      <span class="field-label">Term</span>
      <span class="field-value">${n.term ?? n.label ?? nodeId}</span>
    </div>
    <div class="field">
      <span class="field-label">Type</span>
      <span class="field-value">${formatNodeType(n.nodeType)}</span>
    </div>
    <div class="field">
      <span class="field-label">${fieldMeta('node.priority').label}</span>
      <span class="field-value">${formatField('node.priority', n.priority)}</span>
    </div>
    <div class="field">
      <span class="field-label">${fieldMeta('node.confidence').label}</span>
      <span class="field-value">${formatField('node.confidence', n.confidence)}</span>
    </div>
    ${
      n.isContradiction
        ? html`
          <div class="field">
            <span class="field-label">Contradiction</span>
            <span
              class="field-value"
              style="color:${theme.colors.accentAmber};display:flex;align-items:center;gap:4px"
            >
              <s-icon name="warning" size="12"></s-icon>
              Detected
            </span>
          </div>
        `
        : ''
    }
    <div class="section-title">Truth Value</div>
    <div class="field">
      <span class="field-label">${fieldMeta('truth.frequency').label}</span>
      <span class="field-value" style="display:flex;align-items:center;gap:6px">
        ${renderField(
          {
            type: 'slider',
            min: 0,
            max: 1,
            step: 0.01,
            style: `width:80px;accent-color:${truthFill}`,
          },
          truthFrequency,
          (v) => view.onTruthInput(Number(v))
        )}
        <span style="color:${truthFill};font-weight:bold">
          ${formatField('truth.frequency', truthFrequency)}
        </span>
        <span
          style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${truthFill}"
        ></span>
      </span>
    </div>
    <div class="field">
      <span class="field-label">${fieldMeta('truth.confidence').label}</span>
      <span class="field-value">${formatField('truth.confidence', truthConfidence)}</span>
    </div>
    ${
      view.hasDerivations
        ? html`
          <div class="section-title">Explanation</div>
          <button class="action-btn" data-action="why" @click=${view.onWhy}>
            Why? — see the proof
          </button>
        `
        : ''
    }
    ${
      n.punctuation
        ? html`
          <div class="field">
            <span class="field-label">Punctuation</span>
            <span class="field-value">${n.punctuation}</span>
          </div>
        `
        : ''
    }
  `;
}

export interface NodeEdgeView {
  readonly sourceLabel: string;
  readonly targetLabel: string;
  readonly edgeType: string;
  readonly edgeTruthFrequency: number;
  readonly linkRef?: string;
  readonly targetRef?: string;
  readonly hasLinkView: boolean;
  readonly onEdgeTypeChange: (value: string) => void;
  readonly onEdgeTruthInput: (value: number) => void;
  readonly onRevealBlock: (ref: string) => void;
  readonly onOpenView: (ref: string) => void;
}

export function renderNodeEdge(view: NodeEdgeView): TemplateResult {
  return html`
    <div class="section-title">Edge Details</div>
    <div class="field"><span class="field-label">Source</span><span class="field-value">${view.sourceLabel}</span></div>
    <div class="field"><span class="field-label">Target</span><span class="field-value">${view.targetLabel}</span></div>
    <div class="field">
      <span class="field-label">Type</span>
      <span class="field-value">
        ${renderField(
          {
            type: 'dropdown',
            style: `
              background:var(--colors-semantic-bg-base);
              color:var(--colors-semantic-text-primary);
              border:1px solid var(--colors-semantic-border-subtle);
              border-radius:var(--borderRadius-component-input);
              font-family:var(--typography-fontFamilies-data);
              font-size:var(--typography-scale-xs);
              padding:var(--spacing-scale-1);
            `,
            options: Object.entries(EDGE_TYPES).map(([value, label]) => ({ value, label })),
          },
          view.edgeType,
          (v) => view.onEdgeTypeChange(String(v))
        )}
      </span>
    </div>
    <div class="section-title">Weight</div>
    <div class="field">
      <span class="field-label">Strength</span>
      <span class="field-value" style="display:flex;align-items:center;gap:6px">
        ${renderField(
          {
            type: 'slider',
            min: 0,
            max: 1,
            step: 0.01,
            style: 'width:80px;accent-color:var(--colors-semantic-accent-primary)',
          },
          view.edgeTruthFrequency,
          (v) => view.onEdgeTruthInput(Number(v))
        )}
        <span style="font-weight:bold">${view.edgeTruthFrequency.toFixed(2)}</span>
      </span>
    </div>
    <div class="section-title">Edge Actions</div>
    ${
      view.linkRef
        ? html`<button class="action-btn" data-action="open-block" @click=${() => view.onRevealBlock(view.linkRef!)}>
          Open in Notebook
        </button>`
        : ''
    }
    ${
      view.hasLinkView && view.targetRef
        ? html`
            <button
              class="action-btn"
              data-action="open-view"
              @click=${() => view.onOpenView(view.targetRef!)}
            >
              Open View
            </button>
          `
        : ''
    }
  `;
}

export function renderLinkRow(
  link: ExplainLink,
  onRevealBlock: (ref: string) => void
): TemplateResult {
  const { confidence, eventRefs } = link;
  return html`
    <button
      class="link-item"
      data-other=${link.other}
      title=${`${link.label} · ${link.otherLabel}`}
      @click=${() => onRevealBlock(link.other)}
    >
      <span class="link-type">${link.direction === 'out' ? '→' : '←'} ${link.label}</span>
      <span class="link-label">${link.otherLabel}</span>
      ${confidence === undefined ? '' : html`<span class="chip">c${confidence.toFixed(2)}</span>`}
      ${
        eventRefs.length > 0
          ? html`<span class="chip" title=${eventRefs.join(', ')}>${eventRefs.length} events</span>`
          : ''
      }
    </button>
  `;
}

export interface NodeLinksView {
  readonly hasBlock: boolean;
  readonly linkFilter: string;
  readonly links: readonly ExplainLink[];
  readonly onFilterChange: (value: string) => void;
  readonly onRevealBlock: (ref: string) => void;
}

export function renderNodeLinks(view: NodeLinksView): TemplateResult | string {
  if (!view.hasBlock) {
    return html`<div class="empty">No projected block to explain</div>`;
  }
  const direction = (way: ExplainLink['direction']) =>
    view.links.filter((link) => link.direction === way);
  const section = (title: string, rows: readonly ExplainLink[], empty: string) => html`
    <div class="section-title">${title} (${rows.length})</div>
    ${
      rows.length === 0
        ? html`<div class="empty">${empty}</div>`
        : rows.map((link) => renderLinkRow(link, view.onRevealBlock))
    }
  `;
  return html`
    ${renderField(
      { type: 'text', className: 'link-filter', placeholder: 'Filter links…', on: 'input' },
      view.linkFilter,
      (v) => view.onFilterChange(String(v))
    )}
    ${section('Outgoing', direction('out'), 'No outgoing links')}
    ${section('Incoming', direction('in'), 'No incoming links')}
  `;
}

export interface NodeActionsView {
  readonly hasBlock: boolean;
  readonly hasBlockView: boolean;
  readonly canRetract: boolean;
  readonly isConcept: boolean;
  readonly hasNode: boolean;
  readonly onFocus: () => void;
  readonly onOpenBlock: () => void;
  readonly onOpenView: () => void;
  readonly onPin: () => void;
  readonly onCopy: () => void;
  readonly onHide: () => void;
  readonly onExport: () => void;
  readonly onRetract: () => void;
  readonly onAsk: () => void;
  readonly onAssert: () => void;
}

export function renderNodeActions(view: NodeActionsView): TemplateResult {
  return html`
    <div class="section-title">Node Actions</div>
    <button class="action-btn" @click=${view.onFocus}>Focus Term</button>
    ${
      view.hasBlock
        ? html`<button class="action-btn" data-action="open-block" @click=${view.onOpenBlock}>
          Open in Notebook
        </button>`
        : ''
    }
    ${
      view.hasBlockView
        ? html`<button class="action-btn" data-action="open-view" @click=${view.onOpenView}>
          Open View
        </button>`
        : ''
    }
    <button class="action-btn" @click=${view.onPin}>Pin to Selection</button>
    <button class="action-btn" @click=${view.onCopy}>Copy Term</button>
    <button class="action-btn" @click=${view.onHide}>Hide from Graph</button>
    <button class="action-btn" @click=${view.onExport}>Export Subgraph</button>
    ${
      view.canRetract && view.isConcept
        ? html`
          <div class="section-title">Resolve</div>
          <button class="action-btn" data-action="retract" @click=${view.onRetract}>
            Retract belief
          </button>
        `
        : ''
    }
    ${
      view.hasNode
        ? html`
      <div class="section-title">Formalize</div>
      <button class="action-btn" @click=${view.onAsk}>
        Ask as question
      </button>
      <button class="action-btn" @click=${view.onAssert}>
        Assert as claim
      </button>
    `
        : ''
    }
  `;
}

export interface NodeHistoryView {
  readonly history: readonly RevisionEntry[];
  readonly onSeek: (timestamp: number) => void;
}

export function renderNodeHistory(view: NodeHistoryView): TemplateResult {
  if (view.history.length === 0) {
    return html`<div class="empty">No history available</div>`;
  }
  return html`
    <div class="section-title">Revision History</div>
    ${view.history.map(
      (entry) => html`
      <div class="field">
        <span class="field-label">${new Date(entry.timestamp).toLocaleTimeString()}</span>
        <span class="field-value">
          f=${entry.truth.frequency.toFixed(2)} c=${entry.truth.confidence.toFixed(2)}
          <button @click=${() => view.onSeek(entry.timestamp)}>Seek</button>
        </span>
      </div>
    `
    )}
  `;
}
