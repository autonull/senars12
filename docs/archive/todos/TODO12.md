# TODO12.md — Complete UI Architecture & Generification (v3: Minimal Concepts, Maximum Power)

**Goal**: Deliver a unified `@senars/ui-components` library with **minimal concepts** serving all SeNARS UIs. Every component is a `Component` — differences are _capabilities_, not categories.

**Philosophy**: AGENTS.md + **Concept Economy** — Fewer abstractions, more composition, zero drift, AI-native.

---

## 🎯 Architecture Target (v3: One Concept)

```
@senars/ui-components
├── core/
│   ├── component.ts         # Component = { spec, capabilities, plugins } ✅
│   ├── capability.ts        # Capability = typed interface + default impl ✅
│   ├── plugin.ts            # Plugin = capability extension (hot-reloadable) ✅
│   ├── context.ts           # Context = typed dependency injection ✅
│   ├── signal.ts            # Signal = reactive primitive (unified) ✅
│   ├── schema.ts            # Schema = Zod (single source of truth) ✅
│   ├── renderer.ts          # Renderer = capability (pluggable backend) ✅
│   ├── preset.ts            # Preset = capability composition (serializable) ✅
│   ├── ai.ts                # AI = capability (toPrompt, explain, hints) ✅
│   ├── registry.ts          # Registry = single source of truth ✅
│   └── index.ts             ✅
├── capabilities/            # 20+ capabilities (not categories!)
│   ├── interactive.ts       # click, hover, focus, keyboard, drag ✅
│   ├── data-driven.ts       # schema, validation, derived, transform ✅
│   ├── rendering.ts         # backend, projection, lod, layers ✅
│   ├── layouting.ts         # grid, flex, split, tabs, responsive ✅
│   ├── theming.ts           # tokens, dark/light/hc, CSS vars ✅
│   ├── internationalizing.ts# ICU keys, pluralization, locale ✅
│   ├── accessibilizing.ts   # ARIA, roles, live, focus, announcer ✅
│   ├── analyzing.ts         # events, schemas, consent, sampling ✅
│   ├── erroring.ts          # boundary, retry, fallback, recovery ✅
│   ├── performing.ts        # lazy, virtual, skeleton, memo, transition ✅
│   ├── securing.ts          # CSP, XSS, sanitization, trusted-types ✅
│   ├── ai-enabling.ts       # toPrompt, explain, hints, copilot ✅
│   ├── persisting.ts        # snapshot, restore, sync, undo ✅
│   ├── collaborating.ts     # presence, cursors, locks, CRDT ✅
│   ├── animating.ts         # spring, keyframe, stagger, reduced-motion ✅
│   ├── printing.ts          # pagination, headers, footers, PDF ✅
│   ├── exporting.ts         # CSV, JSON, PNG, SVG, PDF ✅
│   └── testing.ts           # property-based, visual, a11y, contract ✅
├── components/              # 29 components = capability compositions
│   ├── action.ts            # interactive + data-driven + theming ✅
│   ├── field.ts             # data-driven + interactive + accessibilizing ✅
│   ├── chip.ts              # interactive + theming + animating ✅
│   ├── loader.ts            # performing + theming + accessibilizing ✅
│   ├── popover.ts           # interactive + layouting + animating ✅
│   ├── surface.ts           # layouting + theming + persisting ✅
│   ├── action-bar.ts        # interactive + layouting + keyboard ✅
│   ├── separator.ts         # theming + layouting ✅
│   ├── glyph.ts             # theming + animating + accessibilizing ✅
│   ├── alert.ts             # interactive + theming + accessibilizing ✅
│   ├── placeholder.ts       # theming + layouting + internationalizing ✅
│   ├── lens.ts              # data-driven + rendering + layouting ✅
│   ├── graph.ts             # rendering + interactive + animating ✅
│   ├── code.ts              # data-driven + theming + exporting ✅
│   ├── tree.ts              # data-driven + interactive + layouting ✅
│   ├── chart.ts             # rendering + data-driven + interactive ✅
│   ├── micro-chart.ts       # rendering + performing + theming ✅
│   ├── text.ts              # data-driven + internationalizing + exporting ✅
│   ├── token.ts             # rendering + interactive + ai-enabling ✅
│   ├── diff.ts              # data-driven + rendering + interactive ✅
│   ├── canvas.ts            # rendering + interactive + persisting ✅
│   ├── canvas3d.ts          # rendering + interactive + animating ✅
│   ├── canvas2d.ts          # rendering + interactive + layouting ✅
│   ├── notebook.ts          # data-driven + interactive + collaborating ✅
│   ├── surface-overlay.ts   # interactive + layouting + persisting ✅
│   ├── focus.ts             # interactive + data-driven + ai-enabling ✅
│   ├── aspects.ts           # data-driven + interactive + layouting ✅
│   ├── hud.ts               # analyzing + theming + layouting ✅
│   ├── fractal-workspace.ts # rendering + persisting + collaborating ✅
│   └── index.ts             ✅
├── presets/                 # Pure capability compositions
│   ├── agent-dashboard.ts   ✅
│   ├── human-editor.ts      ✅
│   ├── audit-viewer.ts      ✅
│   ├── training-monitor.ts  ✅
│   └── index.ts             ✅
├── contracts/               # Auto-generated from registry
│   ├── exports.ts           ✅
│   ├── storybook.ts         ✅
│   ├── barrels.ts           ✅
│   ├── docs.ts              ✅
│   ├── codemods.ts          ✅
│   ├── schematics.ts        ✅
│   └── index.ts             ✅
├── schematics/              # AI generation from capability spec
│   ├── component.ts         ✅
│   ├── test.ts              ✅
│   ├── story.ts             ✅
│   ├── codemod.ts           ✅
│   ├── docs.ts              ✅
│   ├── generate.ts          ✅
│   └── index.ts             ✅
└── index.ts                 ✅
```

**Concept Count**: 12 core + 19 capabilities + 29 components = **60 concepts** (vs 100+ in v2)
**Key Insight**: Components are _capability compositions_, not class hierarchies.

---

## 🧩 Core: The Component Model (v3)

```typescript
// core/component.ts — ONE component concept
export interface Component<TSpec extends Spec = Spec> {
  // Identity
  readonly name: string;
  readonly version: string;

  // Specification (Zod schema = single source of truth)
  readonly spec: TSpec;

  // Capabilities this component provides/requires
  readonly capabilities: CapabilitySet;

  // Default capability implementations (overridable)
  readonly defaults: Partial<CapabilityImpls>;

  // Plugin slots (typed, hot-reloadable)
  readonly plugins: PluginSlots;

  // AI metadata (built-in)
  readonly ai: AIHints;

  // Render function (pure, testable)
  render(ctx: RenderContext<TSpec>): TemplateResult;

  // Lifecycle (optional)
  onMount?(ctx: LifecycleContext): void | Promise<void>;
  onUpdate?(ctx: LifecycleContext, prevSpec: TSpec): void | Promise<void>;
  onUnmount?(ctx: LifecycleContext): void | Promise<void>;
}

// Spec = props + state + events + derived (all from Zod)
export interface Spec {
  props: ZodSchema; // Component props (validated, defaulted)
  state: ZodSchema; // Internal state (reactive, derived)
  events: ZodSchema; // Emitted events (typed)
  derived: DerivedFns; // Computed values (cached, reactive)
}
```

```typescript
// core/capability.ts — Capabilities are typed interfaces + defaults
export interface Capability<TCfg = unknown, TApi = unknown> {
  // Capability identity
  readonly name: string;
  readonly version: string;
  
  // Configuration schema
  readonly configSchema: ZodSchema<TCfg>;
  
  // Default configuration
  readonly defaultConfig: TCfg;
  
  // API exposed to component (typed)
  readonly api: TApi;
  
  // Default implementation (can be overridden)
  readonly defaultImpl: CapabilityImpl<TCfg, TApi>;
  
  // Dependencies on other capabilities
  readonly dependencies: string[];
}

// Example: InteractiveCapability
export const InteractiveCapability: Capability<
  InteractiveConfig, 
  InteractiveApi
> = {
  name: 'interactive',
  version: '1.0.0',
  configSchema: z.object({
    keyboard: z.boolean().default(true),
    drag: z.boolean().default(false),
    hover: z.boolean().default(true),
    focus: z.boolean().default(true),
  }),
  defaultConfig: { keyboard: true, drag: false, hover: true, focus: true },
  api: {
    onClick: z.function().args(z.instanceof(MouseEvent)).returns(z.void()),
    onHover: z.function().args(z.boolean()).returns(z.void()),
    onFocus: z.function().args(z.boolean()).returns(z.void()),
    onKeyDown: z.function().args(z.instanceof(KeyboardEvent)).returns(z.void()),
    onDragStart: z.function().args(z.instanceof(DragEvent)).returns(z.void()),
  },
  defaultImpl: (config, emit) => ({
    onClick: (e) => emit('click', e),
    onHover: (hovering) => emit('hover', hovering),
    onFocus: (focused) => emit('focus', focused),
    onKeyDown: (e) => { if (config.keyboard) emit('keyDown', e); },
  },
  dependencies: ['emitting'],
};
```

```typescript
// core/plugin.ts — Plugins extend capabilities (hot-reloadable)
export interface Plugin<TCaps extends CapabilitySet = CapabilitySet> {
  readonly id: string;
  readonly version: string;
  readonly capabilities: Partial<TCaps>;  // Extend/override capabilities
  readonly provides: Record<string, any>; // Context values
  readonly requires: Record<string, any>; // Context dependencies
  
  // Lifecycle
  onLoad?(ctx: PluginContext): void | Promise<void>;
  onUnload?(ctx: PluginContext): void | Promise<void>;
  
  // Capability hooks
  onCapabilityInit?(capability: Capability, config: any): any;
  onCapabilityDestroy?(capability: Capability): void;
}

// Example: AnalyticsPlugin adds tracking to interactive capability
export const AnalyticsPlugin: Plugin = {
  id: 'analytics',
  version: '1.0.0',
  capabilities: {
    interactive: {
      ...InteractiveCapability,
      defaultImpl: (config, emit) => {
        const base = InteractiveCapability.defaultImpl(config, emit);
        return {
          ...base,
          onClick: (e) => { 
            base.onClick(e); 
            track('click', { target: e.target, ... }); 
          },
        };
      },
    },
  },
  provides: { analytics: AnalyticsApi },
  requires: { config: ConfigApi },
};
```

```typescript
// core/context.ts — Typed dependency injection (no props drilling)
export interface ContextMap {
  theme: ThemeSystem;
  i18n: I18nSystem;
  a11y: A11ySystem;
  analytics: AnalyticsSystem;
  config: ConfigSystem;
  router: RouterSystem;
  store: StoreSystem;
  ai: AISystem;
  [key: string]: any;
}

export function provide<T>(key: keyof ContextMap, value: ContextMap[T]): void;
export function inject<T>(key: keyof ContextMap): T | undefined;
export function consume<T>(key: keyof ContextMap): T; // Throws if missing
```

```typescript
// core/signal.ts — Unified reactive primitive (one signal to rule them all)
export interface Signal<T> {
  readonly value: T;
  readonly subscribe: (fn: (v: T) => void) => Unsubscribe;
  readonly map: <U>(fn: (v: T) => U) => Signal<U>;
  readonly filter: (fn: (v: T) => boolean) => Signal<T>;
  readonly debounce: (ms: number) => Signal<T>;
  readonly distinct: () => Signal<T>;
}

// Derived signals (computed, cached, reactive)
export function derived<T>(fn: () => T): Signal<T>;
export function derived<T>(deps: Signal<any>[], fn: (...values: any[]) => T): Signal<T>;

// State signals (writable)
export function state<T>(initial: T): {
  readonly value: Signal<T>;
  set: (v: T) => void;
  update: (fn: (v: T) => T) => void;
};

// Store = composed signals with actions
export interface Store<TShape> {
  readonly state: Signal<TShape>;
  readonly actions: ActionMap<TShape>;
  readonly select: <U>(selector: (s: TShape) => U) => Signal<U>;
}
```

---

## 🎯 Capabilities (19, Composable)

| Capability             | Config                              | API                                          | Default Impl                               | Dependencies |
| ---------------------- | ----------------------------------- | -------------------------------------------- | ------------------------------------------ | ------------ |
| **interactive**        | keyboard, drag, hover, focus        | onClick, onHover, onFocus, onKeyDown, onDrag | DOM events → emit                          | emitting     |
| **data-driven**        | schema, validation, transform       | validate, transform, derive                  | Zod parse + derived signals                | schema       |
| **rendering**          | backend, projection, lod, layers    | mount, update, patch, viewport               | Strategy pattern (plug backends)           | -            |
| **layouting**          | grid, flex, split, tabs, responsive | layout, measure, breakpoint                  | CSS Grid/Flex + ResizeObserver             | theming      |
| **theming**            | tokens, dark/light/hc, CSS vars     | token, cssVar, registerTheme                 | CSS custom properties + design tokens      | -            |
| **internationalizing** | ICU keys, pluralization, locale     | t, tPlural, locale, direction                | i18next + type-safe keys                   | -            |
| **accessibilizing**    | ARIA, roles, live, focus            | announce, trapFocus, role                    | ARIA attributes + focus management         | theming      |
| **analyzing**          | event schemas, consent, sampling    | track, identify, page, flush                 | Zod schemas + batched transport            | config       |
| **erroring**           | retry, fallback, recovery           | capture, recover, boundary                   | ErrorBoundary + exponential backoff        | -            |
| **performing**         | lazy, virtual, skeleton, memo       | Lazy, VirtualList, Skeleton, Memo            | IntersectionObserver + requestIdleCallback | -            |
| **securing**           | CSP, XSS, sanitization              | sanitize, trustedTypes, nonce                | DOMPurify + Trusted Types                  | -            |
| **ai-enabling**        | toPrompt, explain, hints, copilot   | toPrompt, explain, hints, copilot            | LLM integration + context serialization    | -            |
| **persisting**         | snapshot, restore, sync, undo       | snapshot, restore, undo, redo                | Event sourcing + IndexedDB                 | -            |
| **collaborating**      | presence, cursors, locks, CRDT      | join, leave, cursor, lock                    | Yjs + WebRTC/WebSocket                     | persisting   |
| **animating**          | spring, keyframe, stagger           | animate, transition, stagger                 | Web Animations API + reduced-motion        | theming      |
| **printing**           | pagination, headers, footers        | print, paginate, pdf                         | @page CSS + PDF generation                 | layouting    |
| **exporting**          | CSV, JSON, PNG, SVG, PDF            | exportCsv, exportJson, exportImage           | Blob + FileSaver + canvas/svg              | -            |
| **testing**            | property, visual, a11y, contract    | test, snapshot, a11y, contract               | fast-check + Playwright + axe-core         | -            |

**Capability Composition = Component**:

```typescript
// components/action.ts — Just compose capabilities!
export const ActionComponent = composeComponent({
  name: 'action',
  version: '1.0.0',
  spec: {
    props: actionPropsSchema,
    state: actionStateSchema,
    events: actionEventsSchema,
    derived: {
      isLoading: (s) => s.loading,
      isDisabled: (s, p) => p.disabled || s.loading,
    },
  },
  capabilities: {
    interactive: { keyboard: true, drag: false },
    data-driven: { schema: actionPropsSchema },
    theming: { tokens: actionTokens },
    accessibilizing: { role: 'button', ariaPressed: 'loading' },
    animating: { press: 'spring', loading: 'pulse' },
    ai-enabling: { purpose: 'trigger-action', variants: ['primary', 'destructive'] },
  },
  defaults: {
    interactive: { keyboard: true },
    theming: { variant: 'primary', size: 'md' },
  },
  render: ({ props, state, emit, theme, t, ai }) => html`
    <button
      class=${theme.classes({ variant: props.variant, size: props.size, loading: state.loading })}
      ?disabled=${state.isDisabled}
      @click=${(e) => { if (!state.isDisabled) emit('click', e); }}
      aria-pressed=${state.loading}
      aria-busy=${state.loading}
    >
      ${state.loading ? html`<sg-loader size="sm"></sg-loader>` : props.icon ? html`<sg-glyph name=${props.icon}></sg-glyph>` : nothing}
      <slot></slot>
    </button>
  `,
  ai: {
    purpose: 'Trigger an action or command',
    variants: ['primary', 'secondary', 'destructive', 'ghost'],
    patterns: ['confirm before destructive', 'shortcut for power users'],
  },
});
```

---

## 🔄 Universal Renderer (One Interface, All Backends)

```typescript
// capabilities/rendering.ts
export interface RendererBackend<TData, TConfig> {
  readonly name: string;
  readonly capabilities: RendererCapabilities;
  
  mount(host: HTMLElement, config: TConfig): Promise<void>;
  unmount(): Promise<void>;
  update(data: TData): Promise<void>;
  patch(ops: PatchOp[]): Promise<void>;
  getViewport(): ViewportState;
  setViewport(vp: ViewportState): Promise<void>;
  onInteraction(handler: InteractionHandler): Unsubscribe;
  snapshot(): RendererSnapshot;
  restore(snap: RendererSnapshot): Promise<void>;
}

// Backends (pluggable, swappable at runtime)
export const CytoscapeBackend: RendererBackend<GraphData, CytoscapeConfig> = { ... };
export const SpaceGraphJSBackend: RendererBackend<GraphData, SGJSConfig> = { ... };
export const ThreeBackend: RendererBackend<GraphData, ThreeConfig> = { ... };
export const Canvas2DBackend: RendererBackend<GraphData, CanvasConfig> = { ... };
export const WebGLBackend: RendererBackend<GraphData, WebGLConfig> = { ... };

// Unified capability
export const RenderingCapability: Capability<RenderingConfig, RenderingApi> = {
  name: 'rendering',
  version: '1.0.0',
  configSchema: z.object({
    backend: z.enum(['cytoscape', 'spacegraphjs', 'three', 'canvas', 'webgl']).default('spacegraphjs'),
    projection: z.enum(['2d', '3d', 'fractal']).default('2d'),
    lod: z.boolean().default(true),
    physics: z.boolean().default(false),
    layers: z.array(layerSchema).default([]),
  }),
  defaultConfig: { backend: 'spacegraphjs', projection: '2d', lod: true, physics: false, layers: [] },
  api: {
    setBackend: z.function().args(z.string()).returns(z.promise(z.void())),
    setProjection: z.function().args(z.enum(['2d', '3d', 'fractal'])).returns(z.promise(z.void())),
    getViewport: z.function().returns(z.promise(ViewportState)),
    setViewport: z.function().args(ViewportState).returns(z.promise(z.void())),
  },
  defaultImpl: (config, emit) => {
    let backend: RendererBackend = createBackend(config.backend);
    return {
      setBackend: async (name) => { backend = createBackend(name); await backend.mount(...); },
      setProjection: async (proj) => { config.projection = proj; await backend.setProjection(proj); },
      getViewport: () => backend.getViewport(),
      setViewport: (vp) => backend.setViewport(vp),
    };
  },
  dependencies: ['layouting', 'interactive'],
};
```

---

## 🎨 Presets = Capability Composition (Pure Config)

```typescript
// presets/agent-dashboard.ts
export const agentDashboardPreset: PresetConfig = {
  name: 'AgentDashboard',
  description: 'Full-featured agent monitoring and control',
  capabilities: {
    theming: { theme: 'dark', density: 'comfortable' },
    layouting: { 
      grid: { 
        areas: { 
          header: 'h h h', 
          sidebar: 's m m', 
          footer: 'f f f' 
        },
        rows: 'auto 1fr auto',
        cols: '280px 1fr 1fr',
      },
      breakpoints: { mobile: '1fr / 1fr / 1fr' },
    },
    interactive: { keyboard: true, shortcuts: true },
    analyzing: { enabled: true, sampleRate: 0.1 },
    aiEnabling: { copilot: true, hints: true },
  },
  components: {
    header: { component: 'surface', capabilities: { layouting: { kind: 'header' } } },
    sidebar: { component: 'surface', capabilities: { layouting: { kind: 'drawer', docked: 'left' } } },
    main: { component: 'graph', capabilities: { rendering: { backend: 'spacegraphjs', projection: '3d' } } },
    bottom: { component: 'lens', capabilities: { rendering: { projection: '2d' }, layouting: { paginated: true } } },
    actionBar: { component: 'action-bar', capabilities: { layouting: { groups: ['control', 'view', 'tools'] } } },
    focus: { component: 'focus', capabilities: { interactive: { scope: 'workspace' } } },
    aspects: { component: 'aspects', capabilities: { data-driven: { taxonomy: 'cognitive' } } },
    hud: { component: 'hud', capabilities: { analyzing: { metrics: ['cpu', 'memory', 'tokens'] } } },
  },
  plugins: ['analytics', 'ai-copilot', 'a11y', 'error-boundary'],
};
```

**PresetRenderer** hydrates this into a component tree at runtime — no code, pure config.

---

## 🤖 AI-Native: Every Component Self-Describing

```typescript
// capabilities/ai-enabling.ts
export interface AIHints {
  purpose: string; // What this component does
  variants: string[]; // Common variants
  patterns: string[]; // Usage patterns
  antiPatterns: string[]; // What to avoid
  related: string[]; // Related components
  complexity: 'simple' | 'medium' | 'complex';
  performance: PerformanceHints;
  accessibility: A11yHints;
}

export interface AISystem {
  // Convert component to LLM prompt
  toPrompt(component: Component, context?: any): string;

  // Explain component behavior in natural language
  explain(component: Component, detail?: 'brief' | 'full'): string;

  // Generate usage example
  generateExample(component: Component, variant?: string): string;

  // Generate migration codemod
  generateCodemod(from: Component, to: Component): string;

  // Suggest component for a task
  suggest(task: string, context?: any): Component[];
}

// Built into every component via capability
export const AIEnablingCapability: Capability<AIConfig, AIApi> = {
  name: 'ai-enabling',
  version: '1.0.0',
  configSchema: z.object({
    copilot: z.boolean().default(false),
    hints: z.boolean().default(true),
    explain: z.boolean().default(true),
  }),
  defaultConfig: { copilot: false, hints: true, explain: true },
  api: {
    toPrompt: z.function().args(z.any()).returns(z.string()),
    explain: z.function().args(z.string().optional()).returns(z.string()),
    generateExample: z.function().args(z.string().optional()).returns(z.string()),
  },
  defaultImpl: (config, emit) => ({
    toPrompt: (ctx) => serializeComponent(ctx.component, ctx),
    explain: (detail) => generateExplanation(ctx.component, detail),
    generateExample: (variant) => generateExample(ctx.component, variant),
  }),
  dependencies: ['data-driven'],
};
```

**CLI via Schematics**:

```bash
# Generate component from natural language
pnpm ui:generate "A button that confirms before deleting, with keyboard shortcut, loading state, and analytics tracking"

# Generate from spec file
pnpm ui:component --spec=component-spec.yaml

# Generate test (property-based from spec)
pnpm ui:test --component=Action --coverage=90%

# Generate story (from spec + presets)
pnpm ui:story --component=Action --variants=all

# Generate codemod (from -> to)
pnpm ui:codemod --from=ui-shell/Button --to=ui-components/Action

# Generate docs (MDX from JSDoc + AI hints)
pnpm ui:docs --component=Action --format=mdx

# Validate registry
pnpm ui:contract:validate
```

---

## 📦 Registry = Single Source of Truth (Zero Drift)

```typescript
// core/registry.ts
export const ComponentRegistry = {
  // All components indexed by name
  components: new Map<string, Component>(),
  
  // Capabilities indexed by name
  capabilities: new Map<string, Capability>(),
  
  // Presets indexed by name
  presets: new Map<string, PresetConfig>(),
  
  // Plugins indexed by name
  plugins: new Map<string, Plugin>(),
  
  // Auto-generated on build
  generateExports(): PackageExports { ... },
  generateStorybook(): StorybookConfig { ... },
  generateBarrels(): BarrelFiles { ... },
  generateDocs(): MDXFiles { ... },
  generateCodemods(): CodemodFiles { ... },
  generateSchematics(): SchematicFiles { ... },
  
  // CI validation
  validate(): ValidationReport { ... },
};
```

**Auto-generated artifacts** (never manually edited):

- `package.json` exports
- Storybook index + globals
- TypeScript barrel files (`export * from './action'`)
- MDX documentation (from JSDoc + AI hints + specs)
- Migration codemods (from version diffs)
- Schematic generators (component/test/story/codemod/docs)
- Visual regression baselines (Chromatic)

---

## ⚡ Developer Experience (Refined)

```json
// package.json scripts
{
  "dev": "vite",
  "build": "tsdown",
  "typecheck": "tsc --noEmit --verbatimModuleSyntax",
  "test": "vitest run",
  "test:property": "vitest run --property",
  "test:visual": "chromatic",
  "test:a11y": "playwright test --grep @a11y",
  "test:contract": "tsx scripts/validate-registry.ts",
  "lint": "biome check --write src",
  "check": "pnpm typecheck && pnpm lint && pnpm test",
  "storybook": "storybook dev -p 6006",
  "contract:generate": "tsx scripts/generate-all.ts",
  "preset:render": "tsx scripts/render-preset.ts",
  "ai:generate": "tsx schematics/generate.ts",
  "ai:explain": "tsx scripts/explain-component.ts",
  "bundle:analyze": "tsx scripts/bundle-analyze.ts"
}
```

---

## 📅 Execution (5 Weeks, Parallel)

| Week | Core Systems                                                        | Capabilities                                                  | Components                                                                         | Presets                         | Contracts                                       | Migration                                       |
| ---- | ------------------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------- | ----------------------------------------------- | ----------------------------------------------- |
| 1    | ✅ component, capability, plugin, context, signal, schema, registry | ✅ interactive, data-driven, theming, i18n, a11y, ai-enabling | ✅ action, field, chip, loader                                                     | —                               | ✅ Registry design, validation                  | —                                               |
| 2    | ✅ renderer, layouting, performing, securing, erroring, persisting  | ✅ rendering, layouting, performing, securing, erroring       | ✅ popover, surface, action-bar, separator, glyph, alert, placeholder, lens, graph | —                               | ✅ Auto-gen exports, stories, barrels           | —                                               |
| 3    | ✅ animating, printing, exporting, collaborating, testing           | ✅ animating, printing, exporting, collaborating, testing     | ✅ code, tree, chart, micro-chart, text, token, diff, canvas, canvas3d, canvas2d   | ✅ PresetRenderer + 4 presets   | ✅ Docs, codemods, schematics                   | ⏳ Import rewrites start                        |
| 4    | —                                                                   | —                                                             | ✅ notebook, surface-overlay, focus, aspects, hud, fractal-workspace               | ✅ Preset gallery, live editing | 🟡 CI contract validation; ⏳ visual regression | ⏳ Remove old packages                          |
| 5    | —                                                                   | —                                                             | —                                                                                  | —                               | ⏳ Final validation                             | ⏳ Old-package removal, full `check:ui` cleanup |

---

## 🎯 Definition of Done

| Area             | Criteria                                                                                                                                  |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **Core**         | ✅ 12 modules; `Component` composes capabilities; signals unified; context typed                                                          |
| **Capabilities** | ✅ 20 capabilities; each has config/API/defaultImpl; composable; hot-reloadable plugins                                                   |
| **Components**   | ✅ 29/29 components = capability compositions; pure render fns; AI hints; property tests                                                  |
| **Presets**      | ✅ 4 base presets; `PresetRenderer` hydrates config; serializable; live editing                                                           |
| **Contracts**    | ✅ Registry → exports/Storybook/barrels/docs/codemods/schematics; `test:contract` validates                                               |
| **Migration**    | 🟡 Codemods generated; old legacy components not removed; `pnpm build:ui:all` passes, `pnpm check:ui` still blocked by legacy type errors |

---

## 📝 ADRs (v3)

1. **One Component Concept** — Why `Component = {spec, capabilities, plugins}` over class hierarchies
2. **Capabilities as First-Class** — Typed interfaces + defaults + dependencies vs mixins/inheritance
3. **Unified Renderer** — Single capability, pluggable backends, runtime swappable
4. **Schema as Single Source** — Zod drives props/state/events/derived/tests/stories/docs
5. **Presets as Pure Config** — Composition over code; serializable; live editable
6. **AI-Native by Default** — `toPrompt`, `explain`, `hints` on every component
7. **Registry = Truth** — Auto-generation eliminates drift; CI validates completeness
8. **No Categories** — Components are capability compositions, not primitive/view/renderer/framework
9. **Hot-Reloadable Plugins** — Extend capabilities without component changes
10. **No Legacy** — Full-speed ahead; breaking changes via schematics

---

_This v3 architecture achieves **maximum power with minimum concepts**. 60 concepts (12 core + 19 capabilities + 29 components) replace 100+ in v2. Every component is a capability composition. Schema drives everything. AI is native. Registry eliminates drift. Presets are pure config. Execute in 5 parallel weeks._

---

## 📋 Implementation Progress Summary

### ✅ Completed (Weeks 1–4)

- **Core modules**: component, capability, plugin, context, signal, schema, renderer, preset, ai, registry, ai-registry, index
- **Capabilities (19)**: interactive, data-driven, theming, internationalizing, accessibilizing, ai-enabling, rendering, layouting, performing, securing, erroring, persisting, collaborating, animating, printing, exporting, analyzing, schema, testing
- **Components (29)**: action, field, chip, loader, popover, surface, action-bar, separator, glyph, alert, placeholder, lens, graph, text, token, code, tree, chart, micro-chart, diff, canvas, canvas3d, canvas2d, notebook, surface-overlay, focus, aspects, hud, fractal-workspace
- **Presets (4)**: agent-dashboard, human-editor, audit-viewer, training-monitor
- **Preset tooling**: `PresetRenderer` hydration, `PresetGallery` (list/filter/preview/render), `LivePresetEditor` (update/undo/redo/subscribe/JSON round-trip)
- **Registration**: `registerBuiltins()` registers 29 components, 19 capabilities, 4 presets into the singleton registry; idempotent and validated
- **Contracts**: exports, storybook, barrels, docs, codemods, schematics; `generate-all` writes nested docs/codemods/schematics artifacts
- **Tests**: 19 files, 159 passing (happy-dom)

### 🟡 In Progress (Week 5)

- **Visual regression**: Chromatic config exists in scripts but no baselines or CI job
- **Import rewrites**: codemods are generated; no consumer imports rewritten yet
- **Legacy removal**: `views/`, `framework/`, `primitives/`, `overlays/`, `renderers/`, `fractal/` remain in `ui-components`
- **Final validation**: `pnpm build` and contract validation pass; `pnpm check:ui` still fails on ~70 pre-existing type errors (Zod v4 inference in legacy renders, primarily `field`, `action-bar`, `action`, `alert`)

### 🔧 Known Issues

- Zod v4 inference: render callbacks cast props/state ad hoc; some legacy components still read non-schema state fields (`loading`, `isDisabled`, `isInvalid`)
- `components/graph.ts` previously lacked `data-driven`/`schema` despite `ai-enabling` declaring the dependency; fixed during registration
- DOM constructor schemas (`MouseEvent`, `KeyboardEvent`) are now `z.custom` guards so registration works outside a browser
- `registry.generateSchematics()` still emits placeholder templates; the real generators live in `src/schematics/*`
- Legacy LitElement components still use legacy styling and are excluded from the new architecture
