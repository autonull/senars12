/**
 * Graph widgets (TODO36 §5.4): one registry of controls over the graph view
 * scope (source, visualization, layout, modifiers, encoding). The toolbar and
 * overflow host render registered widgets; no hardcoded control matrix.
 */
import { layoutRegistry } from '../utils/layout-registry';
import {
  $activeLens,
  $aspect,
  $graphFilter,
  $graphLayer,
  $activeRenderer,
  eventBus,
  setActiveRenderer,
  setAspect,
} from '../kernel/index';
import { setActiveLayout } from './store';
import { FILTER_FACETS } from './filter-facets';
import { GRAPH_LAYER_FACETS } from './graph-layer-defs';
import { ASPECT_LABELS, ASPECTS } from '../framework/coordinates';
import { LENS_FACETS } from '../utils/lens-catalog';
import { listGraphModifiers } from './graph-modifiers';
import { listGraphSources } from './graph-source';
import { effectiveEncoding, listGraphVisualizations } from './graph-view-spec';
import type { ViewScope } from './view-scope';

export type GraphWidgetSlot = 'toolbar-primary' | 'toolbar-overflow' | 'settings' | 'overlay';

export interface GraphWidgetOption {
  readonly value: string;
  readonly label?: string;
}

export interface GraphWidgetContext {
  readonly scope: ViewScope;
  readonly source: string;
  readonly visualization: string;
  readonly scoped: boolean;
}

export interface GraphWidgetDescriptor {
  readonly id: string;
  readonly label: string;
  readonly slot: GraphWidgetSlot;
  readonly kind: 'select' | 'toggle' | 'number';
  readonly description?: string;
  readonly className?: string;
  appliesTo?(ctx: GraphWidgetContext): boolean;
  options?(ctx: GraphWidgetContext): readonly GraphWidgetOption[];
  value?(ctx: GraphWidgetContext): string | boolean | number;
  set(ctx: GraphWidgetContext, value: string | boolean | number): void;
}

const widgetContext = (scope: ViewScope, scoped = true): GraphWidgetContext => ({
  scope,
  source: scope.source.get(),
  visualization: scope.visualization.get(),
  scoped,
});

const SIZE_OPTIONS: readonly GraphWidgetOption[] = [
  { value: 'priority', label: 'Priority' },
  { value: 'confidence', label: 'Confidence' },
  { value: 'degree', label: 'Connections' },
  { value: 'goalRelevance', label: 'Goal relevance' },
  { value: 'evidenceCount', label: 'Evidence count' },
  { value: 'derivationCount', label: 'Derivations' },
];

const COLOR_OPTIONS: readonly GraphWidgetOption[] = [
  { value: 'kind', label: 'Kind (categorical)' },
  { value: 'confidence', label: 'Confidence (sequential)' },
  { value: 'frequency', label: 'Frequency (truth hue)' },
  { value: 'priority', label: 'Priority (sequential)' },
  { value: 'evidenceCount', label: 'Evidence count' },
  { value: 'derivationCount', label: 'Derivations' },
];

const OPACITY_OPTIONS: readonly GraphWidgetOption[] = [
  { value: 'confidence', label: 'Confidence' },
  { value: 'priority', label: 'Priority' },
  { value: 'evidenceCount', label: 'Evidence count' },
  { value: 'none', label: 'None' },
];

const EDGE_COLOR_OPTIONS: readonly GraphWidgetOption[] = [
  { value: 'type', label: 'Type (categorical)' },
  { value: 'confidence', label: 'Confidence' },
  { value: 'weight', label: 'Weight' },
  { value: 'frequency', label: 'Frequency (truth hue)' },
];

const EDGE_WIDTH_OPTIONS: readonly GraphWidgetOption[] = [
  { value: 'type', label: 'Type' },
  { value: 'confidence', label: 'Confidence' },
  { value: 'weight', label: 'Weight' },
  { value: 'evidenceCount', label: 'Evidence count' },
  { value: 'none', label: 'Fixed' },
];

const EDGE_OPACITY_OPTIONS: readonly GraphWidgetOption[] = [
  { value: 'confidence', label: 'Confidence' },
  { value: 'weight', label: 'Weight' },
  { value: 'frequency', label: 'Frequency' },
  { value: 'evidenceCount', label: 'Evidence count' },
  { value: 'none', label: 'Full' },
];

const encodingOf = (scope: ViewScope) =>
  effectiveEncoding(scope.visualization.get(), scope.encoding.get());

const thresholdOf = (scope: ViewScope): string => {
  const modifier = scope.modifiers.get().find((item) => item.id === 'confidence');
  return String(modifier?.params?.threshold ?? 0);
};

const setModifier = (
  scope: ViewScope,
  id: string,
  params: Record<string, unknown> | null
): void => {
  const current = scope.modifiers.get().filter((item) => item.id !== id);
  scope.modifiers.set(params ? [...current, { id, params }] : current);
};

const hasModifier = (scope: ViewScope, id: string): boolean =>
  scope.modifiers.get().some((item) => item.id === id);

const LensWidget: GraphWidgetDescriptor = {
  id: 'lens',
  label: 'Lens',
  slot: 'settings',
  kind: 'select',
  options: () => LENS_FACETS.ids.map((id) => ({ value: id, label: LENS_FACETS.get(id)!.label })),
  value: ({ scope, scoped }) => (scoped ? scope.lens.get() : $activeLens.get()),
  set: ({ scope, scoped }, value) => {
    if (scoped) scope.lens.set(String(value));
    else $activeLens.set(String(value) as never);
  },
};

const LayerWidget: GraphWidgetDescriptor = {
  id: 'layer',
  label: 'Layer',
  slot: 'settings',
  kind: 'select',
  options: () => GRAPH_LAYER_FACETS.ids.map((id) => ({ value: id, label: GRAPH_LAYER_FACETS.get(id)!.label })),
  value: ({ scope, scoped }) => (scoped ? scope.layer.get() : $graphLayer.get()),
  set: ({ scope, scoped }, value) => {
    if (scoped) scope.layer.set(String(value));
    else $graphLayer.set(String(value) as never);
  },
};

const ShapeWidget: GraphWidgetDescriptor = {
  id: 'shape',
  label: 'Shape',
  slot: 'settings',
  kind: 'select',
  options: () => [
    { value: 'graph', label: 'Graph' },
    { value: 'table', label: 'Table' },
  ],
  value: ({ scope, scoped }) => (scoped ? scope.shape.get() : $activeRenderer.get() === 'notebook' ? 'table' : 'graph'),
  set: ({ scope, scoped }, value) => {
    const shape = String(value) === 'table' ? 'table' : 'graph';
    if (scoped) scope.shape.set(shape);
    else setActiveRenderer(shape === 'table' ? 'notebook' : scope.mode.get() === '3d' ? 'graph-3d' : 'graph-2d');
  },
};

const ModeWidget: GraphWidgetDescriptor = {
  id: 'mode',
  label: 'Mode',
  slot: 'settings',
  kind: 'select',
  options: () => [
    { value: '2d', label: '2D' },
    { value: '3d', label: '3D' },
  ],
  value: ({ scope, scoped }) => (scoped ? scope.mode.get() : $activeRenderer.get() === 'graph-3d' ? '3d' : '2d'),
  set: ({ scope, scoped }, value) => {
    const mode = String(value) === '3d' ? '3d' : '2d';
    if (scoped) scope.mode.set(mode);
    else setActiveRenderer(mode === '3d' ? 'graph-3d' : 'graph-2d');
  },
};

const FilterWidget: GraphWidgetDescriptor = {
  id: 'filter',
  label: 'Filter',
  slot: 'settings',
  kind: 'select',
  options: () => [
    { value: 'all', label: 'All' },
    ...FILTER_FACETS.ids.map((id) => ({ value: id, label: FILTER_FACETS.get(id)!.label })),
  ],
  value: ({ scope, scoped }) => (scoped ? scope.filter.get() ?? 'all' : $graphFilter.get() ?? 'all'),
  set: ({ scope, scoped }, value) => {
    const raw = String(value);
    const filter = raw === 'all' ? null : raw;
    if (scoped) scope.filter.set(filter);
    else $graphFilter.set(filter);
  },
};

const AspectWidget: GraphWidgetDescriptor = {
  id: 'aspect',
  label: 'Aspect',
  slot: 'settings',
  kind: 'select',
  options: () => ASPECTS.map((aspect) => ({ value: aspect, label: ASPECT_LABELS[aspect] })),
  value: ({ scope, scoped }) => (scoped ? scope.aspect.get() : $aspect.get()),
  set: ({ scope, scoped }, value) => {
    if (scoped) scope.aspect.set(String(value));
    else setAspect(String(value) as never);
  },
};

const SourceWidget: GraphWidgetDescriptor = {
  id: 'source',
  label: 'Source',
  slot: 'toolbar-primary',
  kind: 'select',
  options: () => [
    { value: 'auto', label: 'Auto (layer)' },
    ...listGraphSources().map((source) => ({ value: source.id, label: source.label })),
  ],
  value: ({ scope }) => scope.source.get(),
  set: ({ scope }, value) => {
    scope.source.set(String(value));
    if (String(value) === 'knowledge:claims') {
      const encoding = scope.encoding.get();
      scope.encoding.set({
        ...encoding,
        size: encoding.size ?? { metric: 'confidence', range: [16, 120] },
        color: encoding.color ?? { metric: 'confidence', scale: 'sequential' },
      });
    }
  },
};

const VisualizationWidget: GraphWidgetDescriptor = {
  id: 'visualization',
  label: 'Visualization',
  slot: 'toolbar-primary',
  kind: 'select',
  options: () => {
    const byId = new Map<string, GraphWidgetOption>([
      ['network', { value: 'network', label: 'Network' }],
      ['treemap', { value: 'treemap', label: 'Treemap' }],
      ['bubble', { value: 'bubble', label: 'Bubble' }],
    ]);
    for (const item of listGraphVisualizations()) {
      byId.set(item.id, { value: item.id, label: item.label });
    }
    return [...byId.values()];
  },
  value: ({ scope }) => scope.visualization.get(),
  set: ({ scope }, value) => scope.visualization.set(String(value)),
};

const LayoutWidget: GraphWidgetDescriptor = {
  id: 'layout',
  label: 'Layout',
  slot: 'toolbar-primary',
  kind: 'select',
  className: 'layout-select',
  appliesTo: ({ visualization }) => visualization === 'network',
  options: () =>
    layoutRegistry.layoutsFor('concept').map((layout) => ({
      value: layout.id,
      label: layout.label,
    })),
  value: ({ scope, scoped }) =>
    scoped ? scope.layout.get() : layoutRegistry.getForScope('concept'),
  set: ({ scope, scoped }, value) => {
    const layout = String(value);
    if (scoped) {
      scope.layout.set(layout);
      return;
    }
    setActiveLayout(layout);
    eventBus.emit('graph:layout', layout);
  },
};

const EncodingSizeWidget: GraphWidgetDescriptor = {
  id: 'encoding-size',
  label: 'Size by',
  slot: 'settings',
  kind: 'select',
  options: () => SIZE_OPTIONS,
  value: ({ scope }) => encodingOf(scope).size?.metric ?? 'priority',
  set: ({ scope }, value) => {
    const encoding = scope.encoding.get();
    scope.encoding.set({
      ...encoding,
      size: { ...encoding.size, metric: String(value) },
    });
  },
};

const EncodingColorWidget: GraphWidgetDescriptor = {
  id: 'encoding-color',
  label: 'Color by',
  slot: 'settings',
  kind: 'select',
  options: () => COLOR_OPTIONS,
  value: ({ scope }) => encodingOf(scope).color?.metric ?? 'kind',
  set: ({ scope }, value) => {
    const metric = String(value);
    const encoding = scope.encoding.get();
    scope.encoding.set({
      ...encoding,
      color: {
        ...encoding.color,
        metric,
        scale: metric === 'frequency' ? 'truth' : metric === 'kind' ? 'categorical' : 'sequential',
      },
    });
  },
};

const EncodingOpacityWidget: GraphWidgetDescriptor = {
  id: 'encoding-opacity',
  label: 'Opacity by',
  slot: 'settings',
  kind: 'select',
  options: () => OPACITY_OPTIONS,
  value: ({ scope }) => encodingOf(scope).opacity?.metric ?? 'confidence',
  set: ({ scope }, value) => {
    const encoding = scope.encoding.get();
    scope.encoding.set({
      ...encoding,
      opacity: { ...encoding.opacity, metric: String(value) },
    });
  },
};

const EncodingEdgeColorWidget: GraphWidgetDescriptor = {
  id: 'encoding-edge-color',
  label: 'Edge color',
  slot: 'settings',
  kind: 'select',
  appliesTo: ({ visualization }) => visualization === 'network',
  options: () => EDGE_COLOR_OPTIONS,
  value: ({ scope }) => encodingOf(scope).edgeColor?.metric ?? 'type',
  set: ({ scope }, value) => {
    const metric = String(value);
    const encoding = scope.encoding.get();
    scope.encoding.set({
      ...encoding,
      edgeColor: {
        ...encoding.edgeColor,
        metric,
        scale: metric === 'frequency' ? 'truth' : metric === 'type' ? 'categorical' : 'sequential',
      },
    });
  },
};

const EncodingEdgeWidthWidget: GraphWidgetDescriptor = {
  id: 'encoding-edge-width',
  label: 'Edge width',
  slot: 'settings',
  kind: 'select',
  appliesTo: ({ visualization }) => visualization === 'network',
  options: () => EDGE_WIDTH_OPTIONS,
  value: ({ scope }) => encodingOf(scope).edgeWidth?.metric ?? 'type',
  set: ({ scope }, value) => {
    const metric = String(value);
    const encoding = scope.encoding.get();
    scope.encoding.set({
      ...encoding,
      edgeWidth: { ...encoding.edgeWidth, metric },
    });
  },
};

const EncodingEdgeOpacityWidget: GraphWidgetDescriptor = {
  id: 'encoding-edge-opacity',
  label: 'Edge opacity',
  slot: 'settings',
  kind: 'select',
  appliesTo: ({ visualization }) => visualization === 'network',
  options: () => EDGE_OPACITY_OPTIONS,
  value: ({ scope }) => encodingOf(scope).edgeOpacity?.metric ?? 'confidence',
  set: ({ scope }, value) => {
    const encoding = scope.encoding.get();
    scope.encoding.set({
      ...encoding,
      edgeOpacity: { ...encoding.edgeOpacity, metric: String(value) },
    });
  },
};

const ContradictionNeighborhoodWidget: GraphWidgetDescriptor = {
  id: 'modifier-contradiction-neighborhood',
  label: 'Contradiction neighborhood',
  slot: 'settings',
  kind: 'toggle',
  value: ({ scope }) => hasModifier(scope, 'contradiction-neighborhood'),
  set: ({ scope }, value) =>
    setModifier(scope, 'contradiction-neighborhood', value ? {} : null),
};

const EgoWidget: GraphWidgetDescriptor = {
  id: 'modifier-ego',
  label: 'Focus neighborhood',
  slot: 'settings',
  kind: 'toggle',
  value: ({ scope }) => hasModifier(scope, 'ego'),
  set: ({ scope }, value) => setModifier(scope, 'ego', value ? { depth: 1 } : null),
};

const ConfidenceWidget: GraphWidgetDescriptor = {
  id: 'modifier-confidence',
  label: 'Min confidence',
  slot: 'settings',
  kind: 'select',
  options: () => [
    { value: '0', label: 'Any' },
    { value: '0.3', label: '≥ 0.3' },
    { value: '0.6', label: '≥ 0.6' },
    { value: '0.8', label: '≥ 0.8' },
  ],
  value: ({ scope }) => thresholdOf(scope),
  set: ({ scope }, value) => {
    const threshold = Number(value);
    setModifier(scope, 'confidence', threshold > 0 ? { threshold } : null);
  },
};

export const BUILTIN_GRAPH_WIDGETS: readonly GraphWidgetDescriptor[] = [
  SourceWidget,
  VisualizationWidget,
  LayoutWidget,
  LensWidget,
  LayerWidget,
  ShapeWidget,
  ModeWidget,
  FilterWidget,
  AspectWidget,
  EncodingSizeWidget,
  EncodingColorWidget,
  EncodingOpacityWidget,
  EncodingEdgeColorWidget,
  EncodingEdgeWidthWidget,
  EncodingEdgeOpacityWidget,
  ContradictionNeighborhoodWidget,
  EgoWidget,
  ConfidenceWidget,
];

const widgets = new Map<string, GraphWidgetDescriptor>(
  BUILTIN_GRAPH_WIDGETS.map((widget) => [widget.id, widget])
);

export const registerGraphWidget = (widget: GraphWidgetDescriptor): GraphWidgetDescriptor => {
  widgets.set(widget.id, widget);
  return widget;
};

export const listGraphWidgets = (slot: GraphWidgetSlot): readonly GraphWidgetDescriptor[] =>
  [...widgets.values()].filter((widget) => widget.slot === slot);

export const graphWidgetsFor = (
  slot: GraphWidgetSlot,
  scope: ViewScope,
  scoped = true
): readonly GraphWidgetDescriptor[] => {
  const ctx = widgetContext(scope, scoped);
  return listGraphWidgets(slot).filter((widget) => widget.appliesTo?.(ctx) ?? true);
};

export const graphWidgetValue = (
  widget: GraphWidgetDescriptor,
  scope: ViewScope,
  scoped = true
): unknown => widget.value?.(widgetContext(scope, scoped));

export const setGraphWidgetValue = (
  widget: GraphWidgetDescriptor,
  scope: ViewScope,
  value: string | boolean | number,
  scoped = true
): void => widget.set(widgetContext(scope, scoped), value);

export const listGraphModifierDescriptors = listGraphModifiers;
