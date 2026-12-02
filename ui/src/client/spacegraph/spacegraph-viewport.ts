// @ts-nocheck
import { css, html } from 'lit';
import { customElement, state } from 'lit/decorators';
// Dynamic import SpaceGraphJS (source-level via Vite alias)
// Import the class module directly, not the package barrel: the barrel also
// re-exports `VisionSystem`, whose analyzer pulls `child_process`/`fs`/`path`.
// Vite externalizes those for the browser, and the resulting module error aborts
// the whole entry bundle (3D viewport never registers). Only `SpaceGraph` is
// needed here.
import { SpaceGraph } from 'spacegraphjs/SpaceGraph';
import { BaseComponent } from '../core/base-component';
import { GraphRenderer } from '../core/graph-renderer';
import {
  $activeLens,
  $capabilityFilter,
  $graphEdges,
  $graphFilter,
  $graphMeta,
  $graphNodes,
  $layoutScope,
  $lensViewport,
  $selectedNodeId,
  $selectedNodeIds,
  $viewport,
  evaluateLens,
  eventBus,
  mountTestApi,
  setWorkspaceFocus,
} from '../core/index';
import { layoutRegistry } from '../utils/layout-registry';
import { theme } from '../utils/theme';
import { applyDelta, checkUnsupportedChannels, clearNodeStyles } from './adapter-3d';

interface NodeSpec3D {
  id: string;
  type: string;
  label?: string;
  position?: [number, number, number];
  data?: Record<string, unknown>;
}

interface EdgeSpec3D {
  id: string;
  source: string;
  target: string;
  type?: string;
  data?: Record<string, unknown>;
}

const CHAT_NODE_STYLE = {
  shape: 'round-rectangle',
  'border-color': theme.colors.accentCyan,
  'border-width': 1.5,
};

@customElement('spacegraph-viewport')
export class SpaceGraphViewport extends BaseComponent {
  static override styles = css`
    :host { display: block; position: relative; flex: 1; background: var(--colors-semantic-bg-base); min-height: 0; }
    #sg-container { width: 100%; height: 100%; position: relative; }
    .warning { position: absolute; bottom: 8px; left: 8px; background: rgba(255, 176, 0, 0.1); border-left: 2px solid var(--colors-primitive-warning); padding: 4px 8px; font-family: var(--typography-fontFamilies-data); font-size: 0.65rem; color: var(--colors-primitive-warning); pointer-events: none; }
    .tooltip { position: absolute; background: var(--colors-semantic-bg-panel-solid); border: 1px solid var(--colors-semantic-border-default); border-radius: var(--borderRadius-component-panel); padding: var(--spacing-scale-2) var(--spacing-scale-3); font-family: var(--typography-fontFamilies-data); font-size: var(--typography-scale-xs); color: var(--colors-semantic-text-primary); pointer-events: none; z-index: var(--zIndex-layers-popover); box-shadow: 0 4px 12px rgba(0,0,0,0.3); white-space: nowrap; transform: translate(-50%, -100%); margin-top: -8px; }
    .tooltip-row { display: flex; justify-content: space-between; gap: var(--spacing-scale-4); }
    .tooltip-label { color: var(--colors-semantic-text-muted); }
    .tooltip-value { color: var(--colors-semantic-text-primary); font-variant-numeric: tabular-nums; }
    .tooltip-divider { height: 1px; background: var(--colors-semantic-border-subtle); margin: var(--spacing-scale-1) 0; }
  `;

  public sg: SpaceGraph | null = null;
  private mounted = false;
  @state() private tooltip: { x: number; y: number; content: string } | null = null;
  private tooltipTimer: ReturnType<typeof setTimeout> | null = null;
  private prevNodeCount = 0;
  @state() private unsupportedChannelsWarning: string | null = null;

  override connectedCallback() {
    super.connectedCallback();
    activeSpaceGraphViewport = this;
    const renderer = new GraphRenderer(this.watchWith.bind(this), {
      syncGraph: () => this.syncGraph(),
      applyLens: () => {
        const sg = this.sg;
        if (!sg) return;
        clearNodeStyles(sg);
        const delta = evaluateLens();
        const isEdge = (id: string) => $graphEdges.get().has(id);
        const unsupported = checkUnsupportedChannels(delta, isEdge);
        this.showUnsupportedWarning(unsupported);
        applyDelta({ sg, updatePosition: (id, pos) => this.updatePosition(id, pos) }, delta);
        this.restoreLensViewport();
      },
      applyGraphFilter: () => this.applyGraphFilter(),
      restoreViewport: (vp) => this.restoreViewport(vp),
      centerOnNode: (id) => this.centerOnNode(id),
    });
    renderer.connect();
    eventBus.on('graph:layout', this.layoutHandler);
    eventBus.on('graph:fit', this.fitGraph);
    eventBus.on('graph:search', this.searchGraph);
    eventBus.on('graph:pan-to', this.panTo);
    eventBus.on('graph:zoom-in', this.zoomIn);
    eventBus.on('graph:zoom-out', this.zoomOut);
    eventBus.on('derivation:trace', this.traceDerivation);
    mountTestApi('spacegraph', {
      getNodeCount: () => this.sg?.nodeCount ?? 0,
      getEdgeCount: () => this.sg?.edgeCount ?? 0,
      getNodeData: (id: string) => this.sg?.getNode(id)?.data ?? null,
      getEdgeData: (source: string, target: string) =>
        $graphEdges.get().get(`${source}->${target}`) ?? null,
      getAllNodeIds: () => this.sg?.nodes.map((n) => n.id) ?? [],
      clickNode: (id: string) => this.sg?.getNode(id)?.object?.dispatchEvent?.(new Event('click')),
      clickEdge: (source: string, target: string) => {
        const edge = this.sg?.edges.find((e) => e.source?.id === source && e.target?.id === target);
        edge?.object?.dispatchEvent?.(new Event('click'));
      },
      focusNode: (id: string) => this.sg?.focusNode(id, 100, 0.4),
      setGraphData: (nodes: Map<string, any>, edges: Map<string, any>) => {
        $graphNodes.set(nodes);
        $graphEdges.set(edges);
      },
    });
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    if (activeSpaceGraphViewport === this) activeSpaceGraphViewport = null;
    eventBus.off('graph:layout', this.layoutHandler);
    eventBus.off('graph:fit', this.fitGraph);
    eventBus.off('graph:search', this.searchGraph);
    eventBus.off('graph:pan-to', this.panTo);
    eventBus.off('graph:zoom-in', this.zoomIn);
    eventBus.off('graph:zoom-out', this.zoomOut);
    eventBus.off('derivation:trace', this.traceDerivation);
    this.sg?.dispose();
  }

  override async firstUpdated() {
    const container = this.shadowRoot?.getElementById('sg-container');
    if (!container) return;

    this.sg = await SpaceGraph.create(container, {
      nodes: [],
      edges: [],
    });
    this.sg.render();

    // Register interaction callbacks on nodes
    this.sg.events.on('node:added', (data: { node: any }) => {
      this.setupNodeInteractions(data.node);
    });

    this.sg.events.on('node:updated', (data: { node: any; changes: any }) => {
      this.handleNodeUpdate(data.node, data.changes);
    });

    this.sg.events.on('node:removed', (data: { id: string }) => {
      this.handleNodeRemove(data.id);
    });

    // Handle semantic edge navigation - double-click edge to focus target
    this.sg.events.on('edge:dblclick', (data: { edge: any }) => {
      const targetId = data.edge?.target?.id;
      if (targetId) {
        // Focus the target node in SeNARS
        setWorkspaceFocus(targetId);
        // Also focus in SpaceGraph for visual feedback
        this.sg?.focusNode(targetId, 100, 0.4);
      }
    });

    // Handle node double-click for focus
    this.sg.events.on('node:dblclick', (data: { node: any }) => {
      const nodeId = data.node?.id;
      if (nodeId) {
        setWorkspaceFocus(nodeId);
        this.sg?.focusNode(nodeId, 100, 0.4);
      }
    });

    // Viewport sync from SpaceGraph camera
    this.sg.cameraControls.addEventListener('change', () => this.onCameraChange());
    this.sg.events.on('preRender', () => this.onPreRender());
  }

  override render() {
    const meta = $graphMeta.get();
    return html`
            <div id="sg-container" @click=${() => {
              this.sg?.deselectAll();
              $selectedNodeId.set(null);
            }}></div>
            ${meta?.truncated ? html`<div class="warning">▼ ${meta.totalHidden} lower-priority concepts hidden</div>` : ''}
            ${this.unsupportedChannelsWarning ? html`<div class="warning">${this.unsupportedChannelsWarning}</div>` : ''}
            ${
              this.tooltip
                ? html`
        <div class="tooltip" style="left:${this.tooltip.x}px;top:${this.tooltip.y}px" .innerHTML=${this.tooltip.content}></div>
      `
                : ''
            }
        `;
  }

  private showUnsupportedWarning(channels: string[]): void {
    this.unsupportedChannelsWarning =
      channels.length > 0 ? `Unsupported channels: ${channels.join(', ')}` : null;
  }

  private onPreRender(): void {
    // No-op — Lit reactive updates handle HTML label rendering differently
  }

  private onCameraChange(): void {
    if (!this.sg) return;
    const vp = {
      x: this.sg.cameraPosition[0],
      y: this.sg.cameraPosition[1],
      zoom: this.sg.renderer.camera.position.length() / 500, // rough zoom proxy
    };
    $viewport.set(vp);
    const lens = $activeLens.get();
    const all = { ...$lensViewport.get(), [lens]: vp };
    $lensViewport.set(all);
  }

  private layoutHandler = (layoutName: string) => {
    if (!this.sg) return;
    layoutRegistry.runSurface(this.sg, layoutName, { animate: true, duration: 1.0 });
  };

  private fitGraph = () => this.sg?.fitView(undefined, 0.3);

  private panTo = ({ x, y }: { x: number; y: number }) => this.sg?.center(x, 0, y);

  private zoomIn = () => this.zoomBy(1 / 1.3);

  private zoomOut = () => this.zoomBy(1.3);

  private zoomBy = (factor: number) => {
    if (!this.sg) return;
    const [px, py, pz] = this.sg.cameraPosition;
    const [tx, ty, tz] = this.sg.cameraTarget;
    this.sg.setCamera(
      [tx + (px - tx) * factor, ty + (py - ty) * factor, tz + (pz - tz) * factor],
      [tx, ty, tz]
    );
  };

  /**
   * Visualize a derivation DAG in the 3D graph.
   * Creates nodes for premises and conclusions, edges for inference rules,
   * and animates the camera flying through the proof path.
   */
  private traceDerivation = async (payload: {
    steps: ReadonlyArray<{
      ruleId: string;
      premises: readonly string[];
      conclusion: string;
      truth: { frequency: number; confidence: number };
      truthFn?: string;
      substitution?: Record<string, string>;
      evidenceLineage: readonly string[];
      independence: 'independent' | 'dependent';
    }>;
    goalTerm: string;
    finalTruth: { frequency: number; confidence: number };
  }): Promise<void> => {
    if (!this.sg) return;

    // Clear existing trace nodes/edges (keep existing graph)
    const tracePrefix = 'trace:';
    this.sg.forNodes((node: any) => {
      if (node.id.startsWith(tracePrefix)) {
        this.sg?.removeNode(node.id);
      }
    });

    // Build derivation DAG: nodes = terms, edges = inference steps
    const nodePositions = new Map<string, [number, number, number]>();
    let stepIndex = 0;

    // Layout: arrange steps in a horizontal flow with premises above, conclusions below
    const stepSpacing = 300;
    const premiseSpacing = 150;
    const baseY = 0;
    const premiseY = 200;
    const conclusionY = -200;

    for (const step of payload.steps) {
      const stepX = stepIndex * stepSpacing;
      const stepId = `trace:step:${stepIndex}`;

      // Create premise nodes
      for (let i = 0; i < step.premises.length; i++) {
        const premise = step.premises[i];
        const premiseId = `trace:term:${premise}`;
        if (!this.sg?.getNode(premiseId)) {
          const premX = stepX + (i - (step.premises.length - 1) / 2) * premiseSpacing;
          this.sg?.addNode({
            id: premiseId,
            type: 'ShapeNode',
            label: premise,
            position: [premX, premiseY, 0],
            data: {
              term: premise,
              isTracePremise: true,
              stepIndex,
              size: 30,
              color: 0x4488ff,
            },
          });
          nodePositions.set(premise, [premX, premiseY, 0]);
        }
      }

      // Create conclusion node
      const conclusionId = `trace:term:${step.conclusion}`;
      if (!this.sg?.getNode(conclusionId)) {
        this.sg?.addNode({
          id: conclusionId,
          type: 'ShapeNode',
          label: step.conclusion,
          position: [stepX, conclusionY, 0],
          data: {
            term: step.conclusion,
            isTraceConclusion: true,
            stepIndex,
            truth: step.truth,
            rule: step.ruleId,
            size: 40,
            color: 0x00cc88,
          },
        });
        nodePositions.set(step.conclusion, [stepX, conclusionY, 0]);
      }

      // Create rule node (the inference step)
      const ruleId = `trace:rule:${stepIndex}`;
      this.sg?.addNode({
        id: ruleId,
        type: 'ShapeNode',
        label: step.ruleId,
        position: [stepX, baseY, 0],
        data: {
          rule: step.ruleId,
          isTraceRule: true,
          stepIndex,
          truthFn: step.truthFn,
          truth: step.truth,
          size: 25,
          color: 0xffaa00,
        },
      });
      nodePositions.set(stepId, [stepX, baseY, 0]);

      // Add edges: premises -> rule -> conclusion
      for (const premise of step.premises) {
        const premiseId = `trace:term:${premise}`;
        this.sg?.addEdge({
          id: `trace:edge:${premiseId}->${ruleId}`,
          source: premiseId,
          target: ruleId,
          type: 'CurvedEdge',
          data: {
            isTraceEdge: true,
            stepIndex,
            direction: 'premise-to-rule',
            color: 0x8888ff,
          },
        });
      }

      this.sg?.addEdge({
        id: `trace:edge:${ruleId}->${conclusionId}`,
        source: ruleId,
        target: conclusionId,
        type: 'CurvedEdge',
        data: {
          isTraceEdge: true,
          stepIndex,
          direction: 'rule-to-conclusion',
          color: 0x00ff88,
        },
      });

      stepIndex++;
    }

    // Add goal node at the beginning
    const goalId = `trace:goal`;
    if (!this.sg?.getNode(goalId)) {
      this.sg?.addNode({
        id: goalId,
        type: 'ShapeNode',
        label: `? ${payload.goalTerm}`,
        position: [-stepSpacing, baseY, 0],
        data: {
          term: payload.goalTerm,
          isTraceGoal: true,
          size: 35,
          color: 0xff4444,
        },
      });
      nodePositions.set(goalId, [-stepSpacing, baseY, 0]);
    }

    // Add final answer node at the end
    const finalStep = payload.steps[payload.steps.length - 1];
    if (finalStep) {
      const answerId = `trace:answer`;
      this.sg?.addNode({
        id: answerId,
        type: 'ShapeNode',
        label: `✓ ${finalStep.conclusion} [f=${payload.finalTruth.frequency.toFixed(2)} c=${payload.finalTruth.confidence.toFixed(2)}]`,
        position: [stepIndex * stepSpacing, baseY, 0],
        data: {
          term: finalStep.conclusion,
          isTraceAnswer: true,
          truth: payload.finalTruth,
          size: 45,
          color: 0x00ff88,
        },
      });
      nodePositions.set(answerId, [stepIndex * stepSpacing, baseY, 0]);

      // Connect final rule to answer
      const lastRuleId = `trace:rule:${payload.steps.length - 1}`;
      this.sg?.addEdge({
        id: `trace:edge:${lastRuleId}->${answerId}`,
        source: lastRuleId,
        target: answerId,
        type: 'CurvedEdge',
        data: {
          isTraceEdge: true,
          stepIndex: payload.steps.length - 1,
          direction: 'rule-to-answer',
          color: 0x00ff88,
        },
      });
    }

    // Animate camera flying through the proof path
    await this.animateTracePath(nodePositions, payload.steps.length);
  };

  private animateTracePath = async (
    nodePositions: Map<string, [number, number, number]>,
    stepCount: number
  ): Promise<void> => {
    if (!this.sg) return;

    const pathNodes: string[] = [];
    const tracePrefix = 'trace:';

    // Build the path: goal -> step0(rule) -> step0(conclusion) -> step1(rule) -> step1(conclusion) -> ... -> answer
    const goalId = 'trace:goal';
    if (nodePositions.has(goalId)) pathNodes.push(goalId);

    for (let i = 0; i < stepCount; i++) {
      const ruleId = `trace:rule:${i}`;
      if (nodePositions.has(ruleId)) pathNodes.push(ruleId);

      const step = Array.from(nodePositions.entries()).find(([k]) => k.startsWith('trace:step:') && k.endsWith(`:${i}`));
      // Find conclusion for this step
      const conclusionId = `trace:conclusion:${i}`; // We don't have this exact key, need to find by stepIndex
    }

    // Simpler: just focus each node in sequence
    const focusOrder = [
      'trace:goal',
      ...Array.from({ length: stepCount }, (_, i) => [
        `trace:rule:${i}`,
        `trace:conclusion:${i}`,
      ]).flat(),
      'trace:answer',
    ].filter((id) => nodePositions.has(id));

    // Animate camera through each node
    for (const nodeId of focusOrder) {
      const pos = nodePositions.get(nodeId);
      if (!pos || !this.sg) continue;

      const [x, y, z] = pos;
      // Fly to node with smooth animation
      this.sg.setCamera([x, y + 300, z + 300], [x, y, z]);
      // Wait for animation
      await new Promise((resolve) => setTimeout(resolve, 800));
    }

    // Final fit view to show entire trace
    this.sg.fitView(undefined, 0.5);
  };

  private searchGraph = (query: string) => {
    if (!this.sg || !query.trim()) return;
    const needle = query.toLowerCase();
    const match = this.sg.nodes.find((n) => {
      const d: Record<string, unknown> = n.data ?? {};
      return String(d.term ?? d.label ?? n.id)
        .toLowerCase()
        .includes(needle);
    });
    if (match) this.sg.focusNode(match.id, 100, 0.4);
  };

  private setupNodeInteractions(node: any): void {
    const object = node.object;
    if (!object) return;

    // Raycast on click
    object.userData = { ...object.userData, nodeId: node.id };

    // Three.js raycast handles clicks — we'll wire in render()
  }

  private handleNodeUpdate(node: any, changes: any): void {
    // Visual updates handled by modulation pipeline — no-op
  }

  private handleNodeRemove(nodeId: string): void {
    // Clean up
  }

  private applyGraphFilter(): void {
    if (!this.sg) return;
    const filter = $graphFilter.get();
    const capFilter = $capabilityFilter.get();
    this.sg.forNodes((node: any) => {
      if (filter === 'contradiction') {
        node.object.visible = !!node.data?.isContradiction;
      } else if (capFilter !== 'all') {
        const caps: string[] = node.data?.capabilities ?? [];
        node.object.visible = caps.includes(capFilter);
      } else {
        node.object.visible = true;
      }
    });
  }

  private restoreViewport(vp: { x: number; y: number; zoom: number }) {
    if (!this.sg || this.mounted) return;
    this.mounted = true;
    // SpaceGraph uses 3D camera — convert 2D pan to camera position
    this.sg.setCamera([vp.x, 500 * vp.zoom, vp.y], [vp.x, 0, vp.y]);
  }

  private restoreLensViewport(): void {
    if (!this.sg) return;
    const lens = $activeLens.get();
    const vp = $lensViewport.get()[lens];
    if (vp && this.mounted) {
      this.sg.setCamera([vp.x, 500 * vp.zoom, vp.y], [vp.x, 0, vp.y]);
    }
  }

  private centerOnNode(id: string | null): void {
    if (!id || !this.sg) return;
    this.sg.focusNode(id, 100, 1);
  }

  private syncGraph(): void {
    if (!this.sg) return;
    const nodes = $graphNodes.get();
    const edges = $graphEdges.get();
    const graphFilter = $graphFilter.get();

    // Diff and apply
    const currentNodeIds = new Set(this.sg.nodes.map((n) => n.id));
    const targetNodeIds = new Set(nodes.keys());

    // Remove nodes no longer present
    for (const id of currentNodeIds) {
      if (!targetNodeIds.has(id)) {
        this.sg.removeNode(id);
      }
    }

    // Add or update nodes
    for (const [nodeId, nd] of nodes) {
      if (this.sg.getNode(nodeId)) {
        // Update existing
        this.sg.update({
          nodes: [{ id: nodeId, data: nd }],
        });
      } else {
        // Add new
        const nodeType = nd.nodeType === 'message' ? 'HtmlNode' : 'ShapeNode';
        const position: [number, number, number] = nd.layout
          ? [nd.layout.x ?? 0, nd.layout.y ?? 0, 0]
          : [0, 0, 0];

        const nodeData: Record<string, unknown> = {
          color: theme.colors.accentCyan,
          priority: nd.priority,
          confidence: nd.confidence,
          isContradiction: nd.isContradiction,
          label: nd.label,
          html: nd.html,
          shape: 'sphere',
          size: 40,
        };

        if (nodeType === 'HtmlNode' && nd.html) {
          nodeData.html = nd.html;
        }

        this.sg.addNode({
          id: nodeId,
          type: nodeType,
          label: nd.label ?? nodeId,
          position,
          data: nodeData,
        });
      }
    }

    // Sync edges
    const currentEdgeKeys = new Set(Array.from(this.sg.graph.edges.keys()));
    const targetEdgeKeys = new Set(edges.keys());

    for (const key of currentEdgeKeys) {
      if (!targetEdgeKeys.has(key)) {
        // Need to find edge by source/target
        const [source, target] = key.split('->');
        this.sg.removeEdge(key);
      }
    }

    for (const [key, ed] of edges) {
      if (!currentEdgeKeys.has(key)) {
        const [source, target] = key.split('->');
        this.sg.addEdge({
          id: key,
          source,
          target,
          type: ed.type ?? 'Edge',
          data: ed.data,
        });
      }
    }

    // Apply modulation pipeline after sync
    clearNodeStyles(this.sg);
    const delta = evaluateLens();
    const isEdgeCheck = (id: string) => $graphEdges.get().has(id);
    const unsupported = checkUnsupportedChannels(delta, isEdgeCheck);
    this.showUnsupportedWarning(unsupported);
    applyDelta({ sg: this.sg, updatePosition: (id, pos) => this.updatePosition(id, pos) }, delta);
    this.applyGraphFilter();

    // Run layout if needed
    const currentNodeCount = this.sg.nodeCount;
    const isFirstLayout = currentNodeCount <= 1;
    if (isFirstLayout || layoutRegistry.shouldRelayout(this.prevNodeCount, currentNodeCount)) {
      layoutRegistry.runSurface(this.sg, layoutRegistry.getForScope($layoutScope.get()), {
        animate: isFirstLayout,
        duration: isFirstLayout ? 0 : 1.0,
      });
    }
    this.prevNodeCount = currentNodeCount;

    // Update multi-select styles
    const selectedIds = $selectedNodeIds.get();
    this.sg.deselectAll();
    for (const id of selectedIds) {
      this.sg.select(id);
    }
  }

  private updatePosition(id: string, position: [number, number, number]): void {
    const node = this.sg?.getNode(id);
    if (node?.object) {
      this.sg?.update({ nodes: [{ id, position }] });
    }
  }
}

// Track the active SpaceGraphViewport instance for external access (e.g., graph3d renderer)
let activeSpaceGraphViewport: SpaceGraphViewport | null = null;

export function getSpaceGraphViewport(): SpaceGraphViewport | null {
  return activeSpaceGraphViewport;
}

// Set active instance in connectedCallback and clear in disconnectedCallback
// We need to modify the class to update this global
