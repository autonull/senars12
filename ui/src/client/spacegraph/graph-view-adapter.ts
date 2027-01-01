import { AccessibilityLayer } from 'spacegraphjs/a11y/AccessibilityLayer';
import { SpaceGraph } from 'spacegraphjs/SpaceGraph';
import { worldToScreen } from 'spacegraphjs/utils/projection';
import {
  type GraphViewAccessibility,
  type GraphViewAdapter,
  type GraphViewCapabilities,
  type GraphViewDimension,
  type GraphViewEvent,
  type GraphViewEventListener,
  type GraphViewMinimapSnapshot,
  type GraphViewScreenNode,
  type GraphViewSpec,
  type GraphViewViewport,
  registerGraphVisualization,
} from '../core/graph-view-spec';
import type { Delta } from '../modulation/types';
import { layoutRegistry } from '../utils/layout-registry';
import { getTheme } from '../utils/theme';
import {
  applyDelta,
  applyFocusOverlay,
  checkUnsupportedChannels,
  clearNodeStyles,
  focusNeighborhood,
  glyphNodeType,
  spaceGraphTheme,
  workspaceNodeSpec,
} from './adapter-3d';
import { edgePairCounts, edgePairKey, edgeRenderSpec } from './edge-bundling';
import { edgeDegrees, edgeVisual, nodeVisual, toColorNumber } from './graph-encoding';
import { recencyScores } from './minimap-model';

const FIT_INSETS = { top: 56, right: 24, bottom: 24, left: 24 };
const GEOMETRY_STYLE = {
  workspace: { width: 192, height: 64 },
  glyph: { width: 28, height: 20 },
} as const;

type SpaceGraphInstance = InstanceType<typeof SpaceGraph>;

const isOverlayId = (id: string): boolean =>
  id.startsWith('trace:') || id.startsWith('telemetry:');

const SPACEGRAPH_EDGE_TYPES = new Set([
  'Edge',
  'CurvedEdge',
  'BundledEdge',
  'DottedEdge',
  'AnimatedEdge',
  'DynamicThicknessEdge',
  'FlowEdge',
  'FluxEdge',
  'InterGraphEdge',
  'LabeledEdge',
  'TaperedEdge',
  'Wire',
]);

const rendererEdgeType = (type: string | undefined): string => {
  if (type === 'derivation') return 'CurvedEdge';
  if (type && SPACEGRAPH_EDGE_TYPES.has(type)) return type;
  return 'Edge';
};

export class SpaceGraphViewAdapter implements GraphViewAdapter {
  readonly capabilities: GraphViewCapabilities;

  private sg: SpaceGraphInstance | null = null;
  private host: HTMLElement | null = null;
  private a11y: AccessibilityLayer | null = null;
  private a11yHost: HTMLElement | null = null;
  private readonly listeners = new Set<GraphViewEventListener>();
  private readonly unsubs: (() => void)[] = [];
  private readonly workspaceSignatures = new Map<string, string>();
  private readonly edgeSignatures = new Map<string, string>();
  private lastSpec: GraphViewSpec | null = null;
  private suspended = false;
  private disposed = false;
  private lastUnsupported: string[] = [];
  private lastTheme = getTheme();
  private hasAppliedSpec = false;
  private readonly motions = new Map<
    string,
    { kind: 'birth' | 'pulse' | 'death'; startedAt: number; duration: number }
  >();
  private readonly dyingTimers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(private readonly dimension: GraphViewDimension) {
    this.capabilities = {
      dimension,
      labels: true,
      htmlOverlays: true,
      minimap: true,
      turnMap: true,
      layouts: true,
      keyboard: true,
      touch: true,
      accessibleFallback: true,
    };
  }

  get instance(): SpaceGraphInstance | null {
    return this.sg;
  }

  get unsupportedChannels(): readonly string[] {
    return this.lastUnsupported;
  }

  async mount(host: HTMLElement): Promise<void> {
    if (this.disposed || this.sg) return;
    this.host = host;
    const sg = await SpaceGraph.create(
      host,
      { nodes: [], edges: [] },
      {
        // Transparent surface: the themed host background (light/dark tokens)
        // shows through instead of a baked-in dark clear color.
        render: { depth: this.dimension === '3d' ? 'orbit' : 'flat', transparent: true },
        theme: spaceGraphTheme(),
        keyboard: 'container',
        reducedMotion: undefined,
      }
    );
    if (this.disposed) {
      sg.dispose();
      return;
    }
    this.sg = sg;
    this.lastTheme = getTheme();
    this.bindAccessibility(sg, host);
    this.bindPlugins(sg);
    this.unsubs.push(sg.watch('preRender', () => this.tickMotions(sg)));
    if (this.lastSpec) this.update(this.lastSpec);
    sg.render();
  }

  private bindPlugins(sg: SpaceGraphInstance): void {
    void import('spacegraphjs/plugins/LODPlugin')
      .then((mod) => {
        if (!this.sg || this.disposed) return;
        const LODPluginClass = mod.LODPlugin;
        const lod = new LODPluginClass({
          maxDistance: 3000,
          transitionRange: 500,
          maxVisibleExtent: 5000,
          extentTransitionRange: 1000,
        });
        return sg.pluginManager.use(lod);
      })
      .catch(() => {});
  }

  private bindAccessibility(sg: SpaceGraphInstance, host: HTMLElement): void {
    const a11yHost = document.createElement('div');
    a11yHost.className = 'graph-a11y';
    host.appendChild(a11yHost);
    this.a11yHost = a11yHost;
    this.a11y = new AccessibilityLayer(a11yHost, {
      label: 'Graph contents',
      edgeLabel: 'Graph connections',
      onSelect: (id) => this.emit({ type: 'node-click', id }),
      onEscape: () => this.emit({ type: 'background-click' }),
    });
    const nodeEvent = (data: { id?: string; node?: { id: string }; originalEvent?: MouseEvent }) => {
      const id = data.id ?? data.node?.id;
      if (!id) return;
      this.emit({ type: 'node-click', id, shiftKey: data.originalEvent?.shiftKey });
    };
    this.unsubs.push(sg.watch('node:click', nodeEvent));
    this.unsubs.push(
      sg.watch('edge:click', (data: { id?: string; edge?: { id: string } }) => {
        const id = data.id ?? data.edge?.id;
        if (!id) return;
        const edge = sg.getEdge(id) as any;
        const source = String(edge?.source?.id ?? edge?.source ?? '');
        const target = String(edge?.target?.id ?? edge?.target ?? '');
        this.emit({ type: 'edge-click', id, source, target });
      })
    );
    this.unsubs.push(sg.watch('background:click', () => this.emit({ type: 'background-click' })));
    this.unsubs.push(
      sg.watch('node:dblclick', (data: { node?: { id: string }; id?: string }) => {
        const id = data.node?.id ?? data.id;
        if (id) this.emit({ type: 'node-dblclick', id });
      })
    );
    this.unsubs.push(
      sg.watch('edge:dblclick', (data: { edge?: { id: string; source?: any; target?: any } }) => {
        const edge = data.edge;
        if (!edge?.id) return;
        this.emit({
          type: 'edge-dblclick',
          id: edge.id,
          source: String(edge.source?.id ?? edge.source ?? ''),
          target: String(edge.target?.id ?? edge.target ?? ''),
        });
      })
    );
    this.unsubs.push(
      sg.watch('node:contextmenu', (data: { node?: { id: string }; event?: MouseEvent }) => {
        const id = data.node?.id;
        if (!id) return;
        const point = this.pointerPoint(data.event);
        this.emit({ type: 'node-contextmenu', id, ...point });
      })
    );
    this.unsubs.push(
      sg.watch(
        'edge:contextmenu',
        (data: { edge?: { id: string; source?: any; target?: any }; event?: MouseEvent }) => {
          const edge = data.edge;
          if (!edge?.id) return;
          const point = this.pointerPoint(data.event);
          this.emit({
            type: 'edge-contextmenu',
            id: edge.id,
            source: String(edge.source?.id ?? edge.source ?? ''),
            target: String(edge.target?.id ?? edge.target ?? ''),
            ...point,
          });
        }
      )
    );
    this.unsubs.push(
      sg.watch('node:pointerenter', (data: { node?: { id: string }; event?: MouseEvent }) => {
        const id = data.node?.id;
        if (id) this.emit({ type: 'node-hover', id, entered: true, ...this.pointerPoint(data.event) });
      })
    );
    this.unsubs.push(
      sg.watch('node:pointerleave', (data: { node?: { id: string } }) => {
        const id = data.node?.id;
        if (id) this.emit({ type: 'node-hover', id, entered: false });
      })
    );
    this.unsubs.push(
      sg.watch(
        'edge:pointerenter',
        (data: { edge?: { id: string; source?: any; target?: any }; event?: MouseEvent }) => {
          const edge = data.edge;
          if (!edge?.id) return;
          this.emit({
            type: 'edge-hover',
            id: edge.id,
            source: String(edge.source?.id ?? edge.source ?? ''),
            target: String(edge.target?.id ?? edge.target ?? ''),
            entered: true,
            ...this.pointerPoint(data.event),
          });
        }
      )
    );
    this.unsubs.push(
      sg.watch('edge:pointerleave', (data: { edge?: { id: string; source?: any; target?: any } }) => {
        const edge = data.edge;
        if (!edge?.id) return;
        this.emit({
          type: 'edge-hover',
          id: edge.id,
          source: String(edge.source?.id ?? edge.source ?? ''),
          target: String(edge.target?.id ?? edge.target ?? ''),
          entered: false,
        });
      })
    );
  }

  private pointerPoint(event?: MouseEvent): { x: number; y: number } {
    if (!event || !this.host) return { x: 0, y: 0 };
    const rect = this.host.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  private emit(event: GraphViewEvent): void {
    for (const listener of this.listeners) listener(event);
  }

  subscribe(listener: GraphViewEventListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  update(spec: GraphViewSpec): void {
    this.lastSpec = spec;
    if (!this.sg || this.suspended || this.disposed) return;
    this.applySpec(this.sg, spec);
  }

  private motionAllowed(): boolean {
    if (typeof document !== 'undefined') {
      if (document.documentElement.getAttribute('data-motion') === 'reduced') return false;
    }
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    }
    return true;
  }

  private startMotion(
    sg: SpaceGraphInstance,
    id: string,
    kind: 'birth' | 'pulse',
    duration: number
  ): void {
    if (!this.motionAllowed()) return;
    const node = sg.getNode(id) as any;
    const scale = node?.object?.scale;
    if (!scale || typeof scale.setScalar !== 'function') return;
    if (kind === 'birth') scale.setScalar(0.01);
    this.motions.set(id, { kind, startedAt: performance.now(), duration });
    sg.requestFrame?.();
  }

  private tickMotions(sg: SpaceGraphInstance): void {
    if (this.motions.size === 0) return;
    const now = performance.now();
    for (const [id, motion] of [...this.motions]) {
      const node = sg.getNode(id) as any;
      const scale = node?.object?.scale;
      if (!scale || typeof scale.setScalar !== 'function') {
        this.motions.delete(id);
        continue;
      }
      if (!this.motionAllowed()) {
        if (motion.kind !== 'death') scale.setScalar(1);
        this.motions.delete(id);
        if (motion.kind === 'death') this.finishDeath(sg, id);
        continue;
      }
      const t = Math.min(1, (now - motion.startedAt) / motion.duration);
      if (motion.kind === 'birth') {
        const eased = 1 - (1 - t) ** 3;
        scale.setScalar(Math.max(0.01, eased));
      } else if (motion.kind === 'pulse') {
        scale.setScalar(1 + 0.16 * Math.sin(Math.PI * t));
      } else {
        scale.setScalar(Math.max(0.01, 1 - t));
      }
      if (t >= 1) {
        this.motions.delete(id);
        if (motion.kind === 'death') {
          this.finishDeath(sg, id);
        } else {
          scale.setScalar(1);
        }
      }
    }
    if (this.motions.size > 0) sg.requestFrame?.();
  }

  private finishDeath(sg: SpaceGraphInstance, id: string): void {
    const timer = this.dyingTimers.get(id);
    if (timer) clearTimeout(timer);
    this.dyingTimers.delete(id);
    if (sg.getNode(id)) sg.removeNode(id);
  }

  private removeNodeWithMotion(sg: SpaceGraphInstance, id: string): void {
    if (this.dyingTimers.has(id) || this.motions.get(id)?.kind === 'death') return;
    const node = sg.getNode(id) as any;
    if (!node || !this.motionAllowed() || !node.object?.scale) {
      sg.removeNode(id);
      return;
    }
    this.motions.set(id, {
      kind: 'death',
      startedAt: performance.now(),
      duration: 160,
    });
    this.dyingTimers.set(
      id,
      setTimeout(() => this.finishDeath(sg, id), 220)
    );
    sg.requestFrame?.();
  }

  private cancelDeath(sg: SpaceGraphInstance, id: string): void {
    const timer = this.dyingTimers.get(id);
    if (timer) clearTimeout(timer);
    this.dyingTimers.delete(id);
    if (this.motions.get(id)?.kind === 'death') this.motions.delete(id);
    const node = sg.getNode(id) as any;
    node?.object?.scale?.setScalar?.(1);
  }

  private applySpec(sg: SpaceGraphInstance, spec: GraphViewSpec): void {
    // Hidden layer/filter nodes leave the graph entirely: keeping them as
    // invisible entries still perturbs layout and fit bounds.
    const maxLabelChars = Math.max(4, spec.labels?.maxChars ?? 30);
    const visualLabel = (label: string): string =>
      label.length > maxLabelChars ? `${label.slice(0, maxLabelChars - 1)}…` : label;
    const visibleNodes = spec.nodes.filter((node) => node.visible !== false);
    const visibleEdges = spec.edges.filter((edge) => edge.visible !== false);
    const desiredNodes = new Map(visibleNodes.map((node) => [node.id, node]));
    const desiredEdges = new Map(visibleEdges.map((edge) => [edge.id, edge]));
    const currentNodeIds = new Set<string>(sg.graph.nodes.keys() as Iterable<string>);
    const currentEdgeIds = new Set<string>(sg.graph.edges.keys() as Iterable<string>);
    const engineNodes = visibleNodes.filter((node) => !node.workspace);
    const degrees = edgeDegrees(visibleEdges);
    const styleNode = (node: (typeof visibleNodes)[number]) =>
      nodeVisual(node, spec.encoding, degrees.get(node.id) ?? 0);

    // Theme switch: nodes/edges bake theme colors at creation (SpaceGraph
    // reads its options.theme once), so rebuild the theme-colored records
    // instead of leaving dark cards/edges on a light canvas.
    const activeTheme = getTheme();
    if (this.lastTheme !== activeTheme) {
      this.lastTheme = activeTheme;
      sg.options.theme = spaceGraphTheme();
      for (const id of [...currentEdgeIds]) {
        if (isOverlayId(id)) continue;
        sg.removeEdge(id);
        this.edgeSignatures.delete(id);
        currentEdgeIds.delete(id);
      }
      for (const [id, node] of [...sg.graph.nodes]) {
        if ((node as any).data?.workspace !== true) continue;
        sg.removeNode(id);
        this.workspaceSignatures.delete(id);
      }
    }

    // Clear previous channel/lens material overrides before re-applying the
    // current spec's base encoding to every live node.
    clearNodeStyles(sg);

    for (const id of currentNodeIds) {
      if (isOverlayId(id)) continue;
      if (!desiredNodes.has(id)) this.removeNodeWithMotion(sg, id);
    }

    const glyphType = glyphNodeType(engineNodes.length);
    for (const node of engineNodes) {
      const existing = sg.getNode(node.id) as any;
      const kind = node.kind ?? 'concept';
      const visual = styleNode(node);
      if (existing) {
        if (this.dyingTimers.has(node.id) || this.motions.get(node.id)?.kind === 'death') {
          this.cancelDeath(sg, node.id);
        }
        sg.update({
          nodes: [
            {
              id: node.id,
              label: visualLabel(node.label),
              data: {
                ...(node.data ?? {}),
                label: node.label,
                color: visual.color,
                size: visual.size,
                opacity: visual.opacity,
                transparent: visual.opacity < 1,
                shape: visual.shape,
                geometryFamily: visual.shape,
                priority: node.priority,
                confidence: node.confidence,
                isContradiction: node.isContradiction,
                kind,
              },
            },
          ],
        });
        continue;
      }
      const data: Record<string, unknown> = {
        ...(node.data ?? {}),
        color: visual.color,
        priority: node.priority,
        confidence: node.confidence,
        isContradiction: node.isContradiction,
        label: node.label,
        html: (node.data as Record<string, unknown> | undefined)?.html,
        kind,
        shape: visual.shape,
        geometryFamily: visual.shape,
        size: visual.size,
        opacity: visual.opacity,
        transparent: visual.opacity < 1,
      };
      sg.addNode({
        id: node.id,
        type: glyphType,
        label: visualLabel(node.label),
        position: node.position ? [...node.position] as [number, number, number] : [0, 0, 0],
        data,
      });
      if (this.hasAppliedSpec) this.startMotion(sg, node.id, 'birth', 180);
    }

    // Hidden workspace cards must leave the graph too: their HTML LOD resets
    // display:flex, so a hidden layer otherwise paints cards over the canvas
    // and inflates layout/fit bounds.
    const visibleWorkspace = new Set(
      visibleNodes.filter((node) => node.workspace).map((node) => node.id)
    );
    for (const [id, node] of [...sg.graph.nodes]) {
      if ((node as any).data?.workspace === true && !visibleWorkspace.has(id)) {
        this.removeNodeWithMotion(sg, id);
        this.workspaceSignatures.delete(id);
      }
    }

    for (const node of visibleNodes) {
      if (!node.workspace) continue;
      const position: [number, number, number] = node.position
        ? [node.position[0], node.position[1], node.position[2]]
        : [0, 0, 0];
      const existing = sg.getNode(node.id) as any;
      const signature = `${node.label}|${node.kind ?? 'raw'}`;
      if (existing && this.workspaceSignatures.get(node.id) === signature) {
        if (existing.object?.position) {
          sg.update({ nodes: [{ id: node.id, position }] });
        }
        continue;
      }
      if (existing) sg.removeNode(node.id);
      const specNode = workspaceNodeSpec(
        {
          id: node.id,
          label: node.label,
          term: node.term ?? node.label,
          nodeType: 'workspace',
          kind: node.kind ?? 'raw',
          role: node.role ?? 'system',
          status: node.status,
        },
        position
      );
      sg.addNode(specNode);
      this.workspaceSignatures.set(node.id, signature);
    }
    for (const id of [...this.workspaceSignatures.keys()]) {
      if (!desiredNodes.has(id)) this.workspaceSignatures.delete(id);
    }

    const desiredEngineEdges = spec.edges.filter((edge) => !edge.workspace);
    const pairCounts = edgePairCounts(
      desiredEngineEdges.map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: edge.type,
      }))
    );
    for (const id of currentEdgeIds) {
      if (isOverlayId(id)) continue;
      if (!desiredEdges.has(id)) {
        sg.removeEdge(id);
        this.edgeSignatures.delete(id);
      }
    }
    for (const [id, edge] of [...sg.graph.edges]) {
      if ((edge as any).data?.workspace === true && !desiredEdges.has(id)) {
        sg.removeEdge(id);
        this.edgeSignatures.delete(id);
      }
    }
    const derivationPulses = new Set<string>();
    for (const edge of visibleEdges) {
      if (currentEdgeIds.has(edge.id)) continue;
      const isDerivation =
        edge.type === 'derivation' ||
        edge.type === 'derived-from' ||
        (edge.data as Record<string, unknown> | undefined)?.kind === 'derived-from';
      if (isDerivation && this.hasAppliedSpec) derivationPulses.add(edge.target);
      const visual = edgeVisual(edge, spec.encoding);
      const signature = `${visual.color}|${visual.width}|${visual.opacity}`;
      if (edge.workspace) {
        sg.addEdge({
          id: edge.id,
          source: edge.source,
          target: edge.target,
          type: 'CurvedEdge',
          data: {
            ...(edge.data ?? {}),
            label: edge.label,
            workspace: true,
            color: toColorNumber(visual.color),
            thickness: visual.width,
            opacity: visual.opacity,
          },
        });
        this.edgeSignatures.set(edge.id, signature);
        continue;
      }
      const specEdge = edgeRenderSpec(
        {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          type: edge.type,
          data: edge.data as Record<string, unknown> | undefined,
        },
        pairCounts.get(edgePairKey(edge.source, edge.target)) ?? 1
      );
      sg.addEdge({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: rendererEdgeType(specEdge.type),
        data: {
          ...(edge.data ?? {}),
          ...specEdge.data,
          color: toColorNumber(visual.color),
          thickness: specEdge.data.thickness ?? visual.width,
          opacity: visual.opacity,
        },
      });
      this.edgeSignatures.set(edge.id, signature);
    }
    for (const edge of visibleEdges) {
      const visual = edgeVisual(edge, spec.encoding);
      const signature = `${visual.color}|${visual.width}|${visual.opacity}`;
      if (this.edgeSignatures.get(edge.id) === signature) continue;
      if (!sg.getEdge(edge.id)) continue;
      sg.update({
        edges: [
          {
            id: edge.id,
            data: {
              color: toColorNumber(visual.color),
              thickness: visual.width,
              opacity: visual.opacity,
            },
          },
        ],
      });
      this.edgeSignatures.set(edge.id, signature);
    }
    for (const target of derivationPulses) this.startMotion(sg, target, 'pulse', 320);

    for (const node of spec.nodes) {
      const live = sg.getNode(node.id) as any;
      if (!live) continue;
      const visible = node.visible !== false;
      if (live.object) live.object.visible = visible;
      if (live.domElement) live.domElement.style.display = visible ? '' : 'none';
    }
    for (const edge of spec.edges) {
      const live = sg.getEdge(edge.id) as any;
      if (!live) continue;
      const visible = edge.visible !== false;
      if (live.object) live.object.visible = visible;
    }

    const isEdge = (id: string) => desiredEdges.has(id);
    this.lastUnsupported = checkUnsupportedChannels(spec.delta ?? new Map(), isEdge);
    if (spec.delta) {
      applyDelta(
        {
          getNode: sg.getNode.bind(sg),
          getEdge: sg.getEdge.bind(sg),
          updatePosition: (id, position) => {
            const node = sg.getNode(id);
            if (node) sg.update({ nodes: [{ id, position }] });
          },
        },
        spec.delta
      );
    }
    const focusId = spec.focusId ?? null;
    if (!focusId) {
      for (const edge of visibleEdges) {
        const live = sg.getEdge(edge.id) as any;
        const material = live?.object?.material;
        if (!material) continue;
        material.opacity = edgeVisual(edge, spec.encoding).opacity;
        material.needsUpdate = true;
      }
    }
    applyFocusOverlay(sg, focusId, focusNeighborhood(focusId ?? '', spec.edges));

    sg.selection.clear();
    for (const id of spec.selection) sg.select(id);
    this.updateAccessibility(spec);
    this.hasAppliedSpec = true;
    sg.requestFrame?.();
  }

  private updateAccessibility(spec: GraphViewSpec): void {
    if (!this.a11y) return;
    this.a11y.setItems(
      spec.nodes.map((node) => ({
        id: node.id,
        label: node.label,
        kind: node.kind ?? node.nodeType ?? '',
        status: node.isContradiction ? 'contradiction' : node.status,
      }))
    );
    this.a11y.setEdges(
      spec.edges.map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        label: `${edge.source} to ${edge.target}`,
      }))
    );
    this.a11y.setSelected([...spec.selection]);
  }

  applyChannels(delta: Delta): void {
    if (!this.sg || this.suspended || this.disposed) return;
    applyDelta(
      {
        getNode: this.sg.getNode.bind(this.sg),
        getEdge: this.sg.getEdge.bind(this.sg),
        updatePosition: (id, position) => {
          const node = this.sg?.getNode(id);
          if (node) this.sg?.update({ nodes: [{ id, position }] });
        },
      },
      delta
    );
    this.sg.requestFrame?.();
  }

  focus(id: string | null): void {
    if (!id || !this.sg) return;
    this.sg.focusNode(id, 100, this.dimension === '3d' ? 0.4 : 0.3);
  }

  centerOn(id: string | null): void {
    this.focus(id);
  }

  fit(_policy: string, ids?: readonly string[]): void {
    if (!this.sg) return;
    // Frame visible nodes only: hidden layers/workspace blocks stay in the
    // graph for state, but must not shrink the view to a corner of emptiness.
    const visibleIds = this.lastSpec?.nodes
      .filter((node) => node.visible !== false)
      .map((node) => node.id);
    const requested = ids && ids.length > 0 ? ids : visibleIds;
    const targets = requested && requested.length > 0 ? requested : undefined;
    this.sg.fitView(
      undefined,
      0.3,
      targets,
      this.dimension === '3d' ? { insets: FIT_INSETS } : undefined
    );
  }

  runLayout(layoutId: string, options?: Record<string, unknown>): void | Promise<void> {
    if (!this.sg) return;
    return layoutRegistry.runSurface(this.sg, layoutId, options);
  }

  getViewport(): GraphViewViewport {
    const viewport = this.sg?.viewport;
    const center = viewport?.center ?? [0, 0, 0];
    return { x: Number(center[0] ?? 0), y: Number(center[1] ?? 0), zoom: Number(viewport?.zoom ?? 1) };
  }

  setViewport(viewport: GraphViewViewport): void {
    if (!this.sg) return;
    this.sg.flyToViewport({ zoom: viewport.zoom, center: [viewport.x, viewport.y, 0] }, 0);
  }

  minimapSnapshot(): GraphViewMinimapSnapshot {
    const sg = this.sg as any;
    if (!sg) return { nodes: [], edges: [], center: { x: 0, y: 0 }, extent: { width: 600, height: 600 } };
    const extent = sg.renderer?.getWorldExtent?.() ?? { width: 600, height: 600 };
    const center = sg.cameraControls?.target ?? { x: 0, y: 0, z: 0 };
    const selected = new Set(this.lastSpec?.selection ?? []);
    const specNodes = new Map((this.lastSpec?.nodes ?? []).map((node) => [node.id, node]));
    const atOf = (id: string): number | undefined => {
      const data = specNodes.get(id)?.data as Record<string, unknown> | undefined;
      const value = data?.occurrenceTime ?? data?.createdAt ?? data?.timestamp;
      return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
    };
    const recency = recencyScores(
      [...(sg.graph.nodes.keys() as Iterable<string>)].map((id) => ({ id, at: atOf(id) }))
    );
    const nodes = [...(sg.graph.nodes.values() as Iterable<any>)].map((node) => {
      const id = String(node.id);
      const p = node.object?.position ?? node.position;
      const workspace = node.data?.workspace === true || Boolean(node.domElement);
      const specNode = specNodes.get(id);
      return {
        id,
        x: Number(p?.x ?? 0),
        y: Number(p?.y ?? 0),
        width: Number(node.data?.width ?? (workspace ? GEOMETRY_STYLE.workspace.width : GEOMETRY_STYLE.glyph.width)),
        height: Number(node.data?.height ?? (workspace ? GEOMETRY_STYLE.workspace.height : GEOMETRY_STYLE.glyph.height)),
        dom: workspace,
        selected: selected.has(id),
        contradiction: Boolean(node.data?.isContradiction ?? node.data?.contradiction),
        confidence: specNode?.confidence ?? node.data?.confidence,
        priority: specNode?.priority ?? node.data?.priority,
        recency: recency.get(id),
      };
    });
    const edges = [...(sg.graph.edges.values() as Iterable<any>)]
      .map((edge) => ({
        source: typeof edge.source === 'string' ? edge.source : String(edge.source?.id ?? ''),
        target: typeof edge.target === 'string' ? edge.target : String(edge.target?.id ?? ''),
      }))
      .filter((edge) => edge.source && edge.target);
    return {
      nodes,
      edges,
      center: { x: Number(center.x ?? 0), y: Number(center.y ?? 0) },
      extent: { width: Math.max(extent.width, 1), height: Math.max(extent.height, 1) },
    };
  }

  screenNodes(): readonly GraphViewScreenNode[] {
    const sg = this.sg as any;
    const host = this.host;
    if (!sg || !host) return [];
    const rect = host.getBoundingClientRect();
    const canvas = { clientWidth: rect.width, clientHeight: rect.height };
    const selected = new Set(this.lastSpec?.selection ?? []);
    const out: GraphViewScreenNode[] = [];
    for (const node of sg.graph.nodes.values() as Iterable<any>) {
      const el = node.domElement as HTMLElement | undefined;
      let x: number;
      let y: number;
      let w: number;
      let h: number;
      if (el) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        x = r.left - rect.left + r.width / 2;
        y = r.top - rect.top + r.height / 2;
        w = r.width;
        h = r.height;
      } else {
        const position = node.object?.position ?? node.position;
        if (!position) continue;
        const screen = worldToScreen(position, sg.camera, canvas);
        x = screen.x;
        y = screen.y;
        if (x < -100 || x > rect.width + 100 || y < -100 || y > rect.height + 100) continue;
        w = GEOMETRY_STYLE.glyph.width;
        h = GEOMETRY_STYLE.glyph.height;
      }
      out.push({
        id: String(node.id),
        label: String(node.data?.label ?? node.label ?? node.id),
        x,
        y,
        w,
        h,
        selected: selected.has(String(node.id)),
        contradiction: Boolean(node.data?.isContradiction ?? node.data?.contradiction),
      });
    }
    return out;
  }

  accessibility(): GraphViewAccessibility {
    const spec = this.lastSpec;
    return {
      label: 'Graph contents',
      edgeLabel: 'Graph connections',
      items: (spec?.nodes ?? []).map((node) => ({
        id: node.id,
        label: node.label,
        kind: node.kind ?? node.nodeType,
        status: node.isContradiction ? 'contradiction' : node.status,
      })),
      edges: (spec?.edges ?? []).map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        label: `${edge.source} to ${edge.target}`,
      })),
      selected: spec?.selection ?? [],
    };
  }

  suspend(): void {
    if (this.suspended || this.disposed) return;
    this.suspended = true;
    this.sg?.pause();
  }

  resume(): void {
    if (!this.suspended || this.disposed) return;
    this.suspended = false;
    this.sg?.resume();
    if (this.sg && this.lastSpec) this.applySpec(this.sg, this.lastSpec);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const unsub of this.unsubs.splice(0)) unsub();
    this.listeners.clear();
    this.a11y?.dispose();
    this.a11y = null;
    this.a11yHost?.remove();
    this.a11yHost = null;
    this.sg?.dispose();
    this.sg = null;
    this.host = null;
    this.workspaceSignatures.clear();
    this.edgeSignatures.clear();
    this.motions.clear();
    for (const timer of this.dyingTimers.values()) clearTimeout(timer);
    this.dyingTimers.clear();
  }
}

registerGraphVisualization({
  id: 'network',
  label: 'Network',
  dimension: 'any',
  capabilities: ['labels', 'htmlOverlays', 'minimap', 'turnMap', 'layouts', 'keyboard', 'touch', 'accessibleFallback'],
  defaultEncodings: {
    size: { metric: 'priority', range: [16, 52] },
    color: { metric: 'kind', scale: 'categorical' },
    opacity: { metric: 'confidence' },
    edgeWidth: { metric: 'type' },
    edgeColor: { metric: 'type', scale: 'categorical' },
    edgeOpacity: { metric: 'confidence' },
  },
  createAdapter: (dimension) => new SpaceGraphViewAdapter(dimension),
});
