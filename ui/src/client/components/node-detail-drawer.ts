import type { GraphNodeData } from '@senars/core';
import { debounce } from '@senars/util/async';
import { html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { artifactViewSpec } from '../core/artifacts';
import { dispatchCommand } from '../core/commands';
import { type ExplainLink, explainModel } from '../core/explain';
import {
  $focusTerm,
  $graphEdges,
  $graphNodes,
  $nodeHistory,
  $selectedEdgeId,
  $selectedNodeId,
  $selectedNodeIds,
  $view,
  $workspaceGraph,
  applyWorkspaceOp,
  BaseComponent,
  derivationsFor,
  eventBus,
  generateId,
  linkRefFor,
  narsBackend,
  type RevisionEntry,
  resolveBlockRef,
  revealBlock,
  type SemanticBlock,
  send,
  setWorkspaceSelection,
  updateEdgeData,
  updateNodeData,
  type WorkspaceOp,
} from '../core/index';
import { nodeDetailStyles } from './node-detail-styles';
import {
  renderNodeActions,
  renderNodeEdge,
  renderNodeHistory,
  renderNodeLinks,
  renderNodeOverview,
} from './node-detail-views';

type TabId = 'overview' | 'links' | 'actions' | 'edge' | 'history';

@customElement('node-detail-drawer')
export class NodeDetailDrawer extends BaseComponent {
  static override styles = nodeDetailStyles;
  @state() private activeTab: TabId = 'overview';
  @state() private node: GraphNodeData | null = null;
  @state() private edgeData: Record<string, unknown> | null = null;
  @state() private history: RevisionEntry[] = [];
  @state() private linkFilter = '';
  @state() private truthFrequency = 0.5;
  @state() private truthConfidence = 0.9;
  @state() private edgeTruthFrequency = 0.5;
  @state() private edgeType = 'inheritance';
  /**
   * One coalesced writer per kind of edit. The target id travels as an argument
   * rather than closing over it, so dragging a slider sends the *current* node's
   * id and frequency together instead of a stale pair captured at arm time — the
   * per-id map that avoided the capture reintroduced the drift this removes, and
   * grew with every node the user ever touched.
   */
  private readonly commitNodeTruth = debounce(
    (nodeId: string, frequency: number, confidence: number) => {
      const node = $graphNodes.get().get(nodeId);
      const ctrl = narsBackend.control;
      const isNarConcept = node?.nodeType === 'nar:concept' && ctrl?.revise;
      if (isNarConcept) {
        ctrl!.revise(nodeId, frequency, confidence);
      } else {
        send({
          type: 'object.set',
          kind: 'node',
          id: nodeId,
          patch: { truth: { frequency, confidence } },
        });
      }
    },
    120
  );

  private readonly commitEdgeTruth = debounce(
    (edgeId: string, frequency: number, confidence: number) => {
      send({
        type: 'object.set',
        kind: 'edge',
        id: edgeId,
        patch: { truth: { frequency, confidence } },
      });
    },
    120
  );

  override disconnectedCallback(): void {
    this.commitNodeTruth.cancel();
    this.commitEdgeTruth.cancel();
    super.disconnectedCallback();
  }

  override connectedCallback() {
    super.connectedCallback();
    this.watchWith($selectedNodeId, (id) => {
      this.edgeData = null;
      if (id) {
        this.node = $graphNodes.get().get(id) ?? null;
        this.syncTruth();
        this.activeTab = 'overview';
        this.fetchHistory();
      } else {
        this.node = null;
      }
    });
    this.watchWith($selectedEdgeId, (id) => {
      this.node = null;
      if (id) {
        this.edgeData = $graphEdges.get().get(id) ?? null;
        this.syncEdgeTruth();
        this.activeTab = 'edge';
      } else {
        this.edgeData = null;
      }
    });
    this.watchWith($graphNodes, () => {
      const id = $selectedNodeId.get();
      if (id) {
        this.node = $graphNodes.get().get(id) ?? null;
        this.syncTruth();
      }
    });
    this.watchWith($graphEdges, () => {
      const id = $selectedEdgeId.get();
      if (id) {
        this.edgeData = $graphEdges.get().get(id) ?? null;
        this.syncEdgeTruth();
      }
    });
    this.watchWith($nodeHistory, (history) => {
      this.history = history;
    });
    // The proof can arrive after the selection (a derivation record streams in);
    // re-render so the "Why?" affordance appears when its prerequisite exists.
    this.watch($workspaceGraph);
  }

  override render() {
    if (!this.node && !this.edgeData) return html``;

    if (this.edgeData && !this.node) {
      return html`
        <div class="tabs">
          <button class="tab active">Edge</button>
        </div>
        <div class="content">
          ${this.renderEdge()}
        </div>
      `;
    }

    return html`
      <div class="tabs">
        ${(['overview', 'links', 'actions', 'history'] as const).map(
          (tab) => html`
          <button class="tab ${this.activeTab === tab ? 'active' : ''}" @click=${() => {
            this.activeTab = tab;
          }}>
            ${tab === 'overview' ? 'Overview' : tab === 'links' ? 'Links' : tab === 'history' ? 'History' : 'Actions'}
          </button>
        `
        )}
      </div>
      <div class="content">
        ${this.activeTab === 'overview' ? this.renderOverview() : ''}
        ${this.activeTab === 'links' ? this.renderLinks() : ''}
        ${this.activeTab === 'actions' ? this.renderActions() : ''}
        ${this.activeTab === 'history' ? this.renderHistory() : ''}
      </div>
    `;
  }

  private syncEdgeTruth() {
    const ed = this.edgeData;
    if (ed) {
      this.edgeTruthFrequency = (ed.weight as number) ?? 0.5;
      this.edgeType = (ed.type as string) ?? 'inheritance';
    } else {
      this.edgeTruthFrequency = 0.5;
      this.edgeType = 'inheritance';
    }
  }

  private onEdgeTruthInput(value: number) {
    this.edgeTruthFrequency = value;
    const ed = this.edgeData;
    if (!ed) return;
    const key = `${ed.source}->${ed.target}`;
    updateEdgeData(key, { weight: value });
    this.commitEdgeTruth(key, value, (ed.confidence as number) ?? 0.9);
  }

  private onEdgeTypeChange(value: string) {
    this.edgeType = value;
    const ed = this.edgeData;
    if (!ed) return;
    const key = `${ed.source}->${ed.target}`;
    updateEdgeData(key, { type: value });
    send({ type: 'object.set', kind: 'edge', id: key, patch: { type: value } });
  }

  private syncTruth() {
    const n = this.node;
    if (n?.truth) {
      this.truthFrequency = n.truth.frequency;
      this.truthConfidence = n.truth.confidence;
    } else {
      this.truthFrequency = 0.5;
      this.truthConfidence = 0.9;
    }
  }

  private onTruthInput(value: number) {
    this.truthFrequency = value;
    const node = this.node;
    if (!node) return;
    const nodeId = node.id ?? '';
    updateNodeData(nodeId, {
      truth: { frequency: value, confidence: this.truthConfidence },
    });
    this.commitNodeTruth(nodeId, value, this.truthConfidence);
  }

  private fetchHistory() {
    if (!this.node?.term) return;
    send({ type: 'node.history.request', term: this.node.term });
  }

  /** The links touching the node's block, as the explanation model reports them. */
  private get explainedLinks(): ExplainLink[] {
    const ref = this.blockRef;
    const model = ref ? explainModel($workspaceGraph.get(), ref) : undefined;
    const filter = this.linkFilter.toLowerCase();
    return (model?.links ?? []).filter(
      (link) =>
        !filter ||
        link.otherLabel.toLowerCase().includes(filter) ||
        link.label.toLowerCase().includes(filter)
    );
  }

  private copyTerm() {
    if (this.node?.term) {
      navigator.clipboard.writeText(this.node.term).catch(() => {});
    }
  }

  private pinNode() {
    if (this.node) {
      const ids = new Set($selectedNodeIds.get());
      ids.add(this.node.id ?? '');
      setWorkspaceSelection(ids);
    }
  }

  private hideNode() {
    if (this.node) {
      const nodes = new Map($graphNodes.get());
      nodes.delete(this.node.id ?? '');
      $graphNodes.set(nodes);
      $selectedNodeId.set(null);
    }
  }

  private renderOverview() {
    const node = this.node;
    if (!node) return html``;
    return renderNodeOverview({
      node,
      nodeId: node.id ?? '',
      truthFrequency: this.truthFrequency,
      truthConfidence: this.truthConfidence,
      hasDerivations: this.derivations.length > 0,
      onTruthInput: (value) => this.onTruthInput(value),
      onWhy: this.openWhy,
    });
  }
  private renderEdge() {
    const edge = this.edgeData;
    if (!edge) return html``;
    const nodes = $graphNodes.get();
    const source = String(edge.source);
    const target = String(edge.target);
    const graph = $workspaceGraph.get();
    const targetRef = resolveBlockRef(graph, narsBackend, target);
    const targetBlock = targetRef ? graph.blocks.get(targetRef) : undefined;
    return renderNodeEdge({
      sourceLabel: nodes.get(source)?.label ?? source,
      targetLabel: nodes.get(target)?.label ?? target,
      edgeType: this.edgeType,
      edgeTruthFrequency: this.edgeTruthFrequency,
      linkRef: linkRefFor(narsBackend, `${edge.source}->${edge.target}`),
      targetRef,
      hasLinkView: Boolean(targetBlock && artifactViewSpec(targetBlock)),
      onEdgeTypeChange: (value) => this.onEdgeTypeChange(value),
      onEdgeTruthInput: (value) => this.onEdgeTruthInput(value),
      onRevealBlock: (ref) => revealBlock(ref),
      onOpenView: (ref) => eventBus.emit('overlay:open', { id: 'artifact', ref }),
    });
  }
  private renderLinks() {
    const hasBlock = Boolean(this.blockRef);
    return renderNodeLinks({
      hasBlock,
      linkFilter: this.linkFilter,
      links: hasBlock ? this.explainedLinks : [],
      onFilterChange: (value) => {
        this.linkFilter = value;
        this.requestUpdate();
      },
      onRevealBlock: (ref) => revealBlock(ref),
    });
  }

  /**
   * The block this node projects to (§2.4's node→block mapping). The substrate is
   * the authority: an id the graph already carries is a ref, an engine id resolves
   * through the attached backend, and a node the backend does not carry has no
   * block — so the affordances that need one stay hidden.
   */
  private get blockRef(): string | undefined {
    const id = this.node?.id;
    return id ? resolveBlockRef($workspaceGraph.get(), narsBackend, id) : undefined;
  }

  /** The recorded proofs behind the selected block — the answer's "why". */
  private get derivations(): string[] {
    const ref = this.blockRef;
    return ref ? derivationsFor($workspaceGraph.get(), ref) : [];
  }

  private openWhy = (): void => {
    const [derivation] = this.derivations;
    if (derivation) eventBus.emit('overlay:open', { id: 'explain', ref: derivation });
  };

  /** The projected block's artifact spec, when it has one (`4.3` affordances). */
  private get blockViewSpec() {
    const ref = this.blockRef;
    const block = ref ? $workspaceGraph.get().blocks.get(ref) : undefined;
    return block ? artifactViewSpec(block) : undefined;
  }

  private openInNotebook = () => {
    revealBlock(this.blockRef);
  };

  private openBlockView = () => {
    const ref = this.blockRef;
    if (!ref) return;
    eventBus.emit('overlay:open', { id: 'artifact', ref });
  };

  private retractNode = (): void => {
    const node = this.node;
    if (node) dispatchCommand('reasoning.retract', { nodeId: node.id ?? '' });
  };

  private renderActions() {
    const node = this.node;
    return renderNodeActions({
      hasBlock: Boolean(this.blockRef),
      hasBlockView: Boolean(this.blockViewSpec),
      canRetract: narsBackend.caps.canRetract,
      isConcept: node?.nodeType === 'nar:concept',
      hasNode: Boolean(node),
      onFocus: () => this.focusOnNode(),
      onOpenBlock: () => this.openInNotebook(),
      onOpenView: () => this.openBlockView(),
      onPin: () => this.pinNode(),
      onCopy: () => this.copyTerm(),
      onHide: () => this.hideNode(),
      onExport: () => this.exportSubgraph(),
      onRetract: () => this.retractNode(),
      onAsk: () => this.createBlockFromNode('question'),
      onAssert: () => this.createBlockFromNode('claim'),
    });
  }
  private createBlockFromNode(kind: 'question' | 'claim') {
    const node = this.node;
    if (!node) return;
    const term = node.term ?? node.label ?? '';
    if (!term) return;

    const block: SemanticBlock = {
      id: generateId(kind),
      kind,
      role: 'user',
      title: kind === 'question' ? `Question: ${term}` : `Claim: ${term}`,
      text: term,
      sourceRefs: [node.id ?? ''],
      status: 'complete',
      createdAt: Date.now(),
      createdBy: 'user',
    };

    const op: WorkspaceOp = { op: 'block.add', block };
    const graph = $workspaceGraph.get();
    $workspaceGraph.set(applyWorkspaceOp(graph, op));
    revealBlock(block.id);
  }

  private renderHistory() {
    return renderNodeHistory({
      history: this.history,
      onSeek: (timestamp) => this.seekToTime(timestamp),
    });
  }

  private seekToTime(t: number) {
    $view.set({ ...$view.get(), timeline: { t } });
  }

  private focusOnNode() {
    if (this.node?.term) {
      $focusTerm.set(this.node.term);
      send({ type: 'focus.set', term: this.node.term });
    }
  }

  private exportSubgraph() {
    const start = this.node?.id;
    if (!start) return;
    const nodes = $graphNodes.get();
    const edges = $graphEdges.get();
    const ids = new Set<string>([start]);
    for (const ed of edges.values()) {
      if (ed.source === start) ids.add(ed.target);
      else if (ed.target === start) ids.add(ed.source);
    }
    const data = {
      nodes: [...ids].map((id) => nodes.get(id)).filter(Boolean),
      edges: [...edges.values()].filter((ed) => ids.has(ed.source) && ids.has(ed.target)),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `subgraph-${start}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'node-detail-drawer': NodeDetailDrawer;
  }
}
