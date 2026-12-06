import { ZodObject, ZodRawShape, ZodSchema, ZodTypeAny, z, z as z$1 } from "zod";
export type Unsubscribe = () => void;
export interface TemplateResult {
  readonly strings: TemplateStringsArray;
  readonly values: readonly unknown[];
}
export declare const html: (strings: TemplateStringsArray, ...values: unknown[]) => TemplateResult;
export declare const nothing: unique symbol;
export interface Signal<T> {
  value: T;
  readonly subscribe: (fn: (v: T) => void) => Unsubscribe;
  readonly map: <U>(fn: (v: T) => U) => Signal<U>;
  readonly filter: (fn: (v: T) => boolean) => Signal<T>;
  readonly debounce: (ms: number) => Signal<T>;
  readonly distinct: () => Signal<T>;
}
export type Store<TShape> = {
  readonly state: Signal<TShape>;
  readonly actions: Record<string, (...args: unknown[]) => void>;
  readonly select: <U>(selector: (s: TShape) => U) => Signal<U>;
};
export type DerivedFns = Record<string, (...args: unknown[]) => unknown>;
export interface Spec {
  props: ZodSchema;
  state: ZodSchema;
  events: ZodSchema;
  derived: DerivedFns;
}
export interface Component<TSpec extends Spec = Spec> {
  readonly name: string;
  readonly version: string;
  readonly spec: TSpec;
  readonly capabilities: CapabilitySet;
  readonly defaults: CapabilityImpls;
  readonly plugins: PluginSlots;
  readonly ai: AIHints;
  render(ctx: RenderContext<TSpec>): TemplateResult;
  onMount?(ctx: LifecycleContext): void | Promise<void>;
  onUpdate?(ctx: LifecycleContext, prevSpec: TSpec): void | Promise<void>;
  onUnmount?(ctx: LifecycleContext): void | Promise<void>;
}
export interface Capability<TCfg = unknown, TApi = unknown> {
  readonly name: string;
  readonly version: string;
  readonly configSchema: ZodSchema<TCfg>;
  readonly defaultConfig: TCfg;
  readonly api: TApi;
  readonly defaultImpl: (config: TCfg, emit: <K extends string>(event: K, payload: unknown) => void) => TApi;
  readonly dependencies: string[];
}
export type CapabilitySet = Record<string, Capability<any, any>>;
export type CapabilityImpls = Record<string, unknown>;
export type PluginSlots = Record<string, {
  id: string;
  version: string;
  capabilities: unknown;
  provides: unknown;
  requires: unknown;
}>;
export interface AIHints {
  purpose: string;
  variants: string[];
  patterns: string[];
  antiPatterns: string[];
  related: string[];
  complexity: 'simple' | 'medium' | 'complex';
  performance: PerformanceHints;
  accessibility: A11yHints;
}
export interface PerformanceHints {
  memoize: boolean;
  virtualize: boolean;
  lazyLoad: boolean;
  bundleSize: 'small' | 'medium' | 'large';
}
export interface A11yHints {
  roles: string[];
  ariaAttributes: string[];
  keyboardSupport: boolean;
  screenReaderSupport: boolean;
}
export interface RenderContext<TSpec extends Spec = Spec> {
  readonly props: TSpec['props'] extends ZodSchema<infer T> ? T : unknown;
  readonly state: TSpec['state'] extends ZodSchema<infer T> ? T : unknown;
  readonly emit: <K extends string>(event: K, payload: unknown) => void;
  readonly theme: ThemeSystem;
  readonly t: I18nSystem['t'];
  readonly ai: AISystem;
  readonly context: ContextMap;
}
export interface LifecycleContext {
  readonly element: HTMLElement;
  readonly context: ContextMap;
}
export interface ThemeSystem {
  readonly tokens: DesignTokens;
  readonly cssVar: (name: string) => string;
  readonly registerTheme: (theme: ThemeConfig) => void;
  readonly classes: (config: ClassConfig) => string;
}
export interface DesignTokens {
  readonly colors: ColorTokens;
  readonly spacing: SpacingTokens;
  readonly typography: TypographyTokens;
  readonly borderRadius: BorderRadiusTokens;
  readonly shadows: ShadowTokens;
  readonly transitions: TransitionTokens;
  readonly zIndex: ZIndexTokens;
}
export interface ColorTokens {
  readonly primary: ColorScale;
  readonly secondary: ColorScale;
  readonly destructive: ColorScale;
  readonly muted: ColorScale;
  readonly accent: ColorScale;
  readonly background: string;
  readonly foreground: string;
  readonly border: string;
  readonly ring: string;
}
export interface ColorScale {
  readonly 50: string;
  readonly 100: string;
  readonly 200: string;
  readonly 300: string;
  readonly 400: string;
  readonly 500: string;
  readonly 600: string;
  readonly 700: string;
  readonly 800: string;
  readonly 900: string;
  readonly 950: string;
}
export interface SpacingTokens {
  readonly 0: string;
  readonly 1: string;
  readonly 2: string;
  readonly 3: string;
  readonly 4: string;
  readonly 5: string;
  readonly 6: string;
  readonly 8: string;
  readonly 10: string;
  readonly 12: string;
  readonly 16: string;
  readonly 20: string;
  readonly 24: string;
  readonly 32: string;
}
export interface TypographyTokens {
  readonly fontFamily: {
    readonly sans: string;
    readonly mono: string;
    readonly display: string;
  };
  readonly fontSize: {
    readonly xs: string;
    readonly sm: string;
    readonly base: string;
    readonly lg: string;
    readonly xl: string;
    readonly '2xl': string;
    readonly '3xl': string;
    readonly '4xl': string;
  };
  readonly fontWeight: {
    readonly normal: number;
    readonly medium: number;
    readonly semibold: number;
    readonly bold: number;
  };
  readonly lineHeight: {
    readonly tight: number;
    readonly normal: number;
    readonly relaxed: number;
  };
}
export interface BorderRadiusTokens {
  readonly none: string;
  readonly sm: string;
  readonly md: string;
  readonly lg: string;
  readonly xl: string;
  readonly full: string;
}
export interface ShadowTokens {
  readonly sm: string;
  readonly md: string;
  readonly lg: string;
  readonly xl: string;
}
export interface TransitionTokens {
  readonly fast: string;
  readonly normal: string;
  readonly slow: string;
}
export interface ZIndexTokens {
  readonly dropdown: number;
  readonly modal: number;
  readonly popover: number;
  readonly tooltip: number;
  readonly toast: number;
}
export interface ThemeConfig {
  readonly name: string;
  readonly extends?: string;
  readonly tokens: Partial<DesignTokens>;
  readonly dark?: Partial<DesignTokens>;
  readonly highContrast?: Partial<DesignTokens>;
}
export interface ClassConfig {
  readonly variant?: string;
  readonly size?: string;
  readonly loading?: boolean;
  readonly disabled?: boolean;
  readonly [key: string]: unknown;
}
export interface I18nSystem {
  readonly t: (key: string, options?: Record<string, unknown>) => string;
  readonly tPlural: (key: string, count: number, options?: Record<string, unknown>) => string;
  readonly locale: string;
  readonly direction: 'ltr' | 'rtl';
  readonly setLocale: (locale: string) => Promise<void>;
}
export interface AIConfig {
  readonly copilot: boolean;
  readonly hints: boolean;
  readonly explain: boolean;
}
export interface AIApi {
  readonly toPrompt: (context: unknown) => string;
  readonly explain: (detail?: 'brief' | 'full') => string;
  readonly generateExample: (variant?: string) => string;
  readonly generateCodemod: (from: {
    name: string;
    version: string;
    spec: Spec;
    capabilities: CapabilitySet;
    ai: AIHints;
  }, to: {
    name: string;
    version: string;
    spec: Spec;
    capabilities: CapabilitySet;
    ai: AIHints;
  }) => string;
  readonly suggest: (task: string, context?: unknown) => {
    name: string;
    version: string;
    spec: Spec;
    capabilities: CapabilitySet;
    ai: AIHints;
  }[];
}
export interface AISystem {
  toPrompt(component: {
    name: string;
    version: string;
    spec: Spec;
    capabilities: CapabilitySet;
    ai: AIHints;
  }, context?: unknown): string;
  explain(component: {
    name: string;
    version: string;
    spec: Spec;
    capabilities: CapabilitySet;
    ai: AIHints;
  }, detail?: 'brief' | 'full'): string;
  generateExample(component: {
    name: string;
    version: string;
    spec: Spec;
    capabilities: CapabilitySet;
    ai: AIHints;
  }, variant?: string): string;
  generateCodemod(from: {
    name: string;
    version: string;
    spec: Spec;
    capabilities: CapabilitySet;
    ai: AIHints;
  }, to: {
    name: string;
    version: string;
    spec: Spec;
    capabilities: CapabilitySet;
    ai: AIHints;
  }): string;
  suggest(task: string, context?: unknown): {
    name: string;
    version: string;
    spec: Spec;
    capabilities: CapabilitySet;
    ai: AIHints;
  }[];
}
export interface AnalyticsSystem {
  track(event: string, properties?: Record<string, unknown>): void;
  identify(userId: string, traits?: Record<string, unknown>): void;
  page(name: string, properties?: Record<string, unknown>): void;
  flush(): Promise<void>;
}
export interface ConfigSystem {
  get<T>(key: string): T | undefined;
  set<T>(key: string, value: T): void;
  subscribe<T>(key: string, callback: (value: T) => void): Unsubscribe;
}
export interface RouterSystem {
  navigate(path: string, options?: {
    replace?: boolean;
  }): void;
  back(): void;
  forward(): void;
  subscribe(callback: (path: string) => void): Unsubscribe;
}
export interface StoreSystem<TShape = unknown> {
  readonly state: Signal<TShape>;
  readonly actions: Record<string, (...args: unknown[]) => void>;
  readonly select: <U>(selector: (s: TShape) => U) => Signal<U>;
}
export interface ContextMap {
  theme: ThemeSystem;
  i18n: I18nSystem;
  a11y: A11ySystem;
  analytics: AnalyticsSystem;
  config: ConfigSystem;
  router: RouterSystem;
  store: StoreSystem;
  ai: AISystem;
  [key: string]: unknown;
}
export interface A11ySystem {
  announce(message: string, priority?: 'polite' | 'assertive'): void;
  trapFocus(element: HTMLElement): () => void;
  setRole(element: HTMLElement, role: string): void;
  setAriaAttribute(element: HTMLElement, attribute: string, value: string): void;
  removeAriaAttribute(element: HTMLElement, attribute: string): void;
}
interface Capability$1<TCfg = unknown, TApi = unknown> {
  readonly name: string;
  readonly version: string;
  readonly configSchema: ZodSchema<TCfg>;
  readonly defaultConfig: TCfg;
  readonly api: TApi;
  readonly defaultImpl: CapabilityImpl<TCfg, TApi>;
  readonly dependencies: string[];
}
type CapabilityImpl<TCfg, TApi> = (config: TCfg, emit: <K extends string>(event: K, payload: unknown) => void) => TApi;
interface CapabilityConfigMap {
  [key: string]: unknown;
}
interface CapabilityApiMap {
  [key: string]: unknown;
}
export declare function createCapability<TCfg, TApi>(config: {
  name: string;
  version: string;
  configSchema: ZodSchema<TCfg>;
  defaultConfig: TCfg;
  api: TApi;
  defaultImpl: CapabilityImpl<TCfg, TApi>;
  dependencies?: string[];
}): Capability$1<TCfg, TApi>;
export declare function mergeCapabilities<T extends CapabilitySet>(base: T, overrides: Partial<T>): T;
export declare function getCapabilityConfig<T extends CapabilitySet, K extends keyof T>(capabilities: T, name: K): T[K]['defaultConfig'];
export declare function getCapabilityApi<T extends CapabilitySet, K extends keyof T>(capabilities: T, name: K): T[K]['api'];
export declare function hasCapability<T extends CapabilitySet>(capabilities: T, name: string): capabilities is T & Record<string, Capability$1>;
export interface ViewportState {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly scale: number;
  readonly rotation: number;
}
export interface RendererSnapshot {
  readonly data: unknown;
  readonly viewport: ViewportState;
  readonly timestamp: number;
}
export interface PatchOp {
  readonly type: 'add' | 'remove' | 'update' | 'move';
  readonly path: string;
  readonly value?: unknown;
  readonly index?: number;
}
export interface InteractionEvent {
  readonly type: 'click' | 'hover' | 'drag' | 'wheel' | 'key' | 'touch';
  readonly target: unknown;
  readonly position: {
    x: number;
    y: number;
  };
  readonly nativeEvent: Event;
}
export type InteractionHandler = (event: InteractionEvent) => void;
export interface RendererCapabilities {
  readonly interactive: boolean;
  readonly layers: boolean;
  readonly lod: boolean;
  readonly physics: boolean;
  readonly projection: '2d' | '3d' | 'fractal';
}
export interface RendererBackend<TData = unknown, TConfig = unknown> {
  readonly name: string;
  readonly capabilities: RendererCapabilities;
  mount(host: HTMLElement, config: TConfig): Promise<void>;
  unmount(): Promise<void>;
  update(data: TData): Promise<void>;
  patch(ops: PatchOp[]): Promise<void>;
  getViewport(): ViewportState;
  setViewport(vp: ViewportState): Promise<void>;
  onInteraction(handler: InteractionHandler): () => void;
  snapshot(): RendererSnapshot;
  restore(snap: RendererSnapshot): Promise<void>;
}
export interface RenderingConfig {
  readonly backend: string;
  readonly projection: '2d' | '3d' | 'fractal';
  readonly lod: boolean;
  readonly physics: boolean;
  readonly layers: LayerConfig[];
}
export interface LayerConfig {
  readonly id: string;
  readonly type: 'nodes' | 'edges' | 'labels' | 'overlays' | 'custom';
  visible: boolean;
  order: number;
  readonly config: Record<string, unknown>;
}
export interface RenderingApi {
  readonly setBackend: (name: string) => Promise<void>;
  readonly setProjection: (projection: '2d' | '3d' | 'fractal') => Promise<void>;
  readonly getViewport: () => Promise<ViewportState>;
  readonly setViewport: (vp: ViewportState) => Promise<void>;
  readonly addLayer: (layer: LayerConfig) => void;
  readonly removeLayer: (layerId: string) => void;
  readonly setLayerVisible: (layerId: string, visible: boolean) => void;
  readonly setLayerOrder: (layerId: string, order: number) => void;
}
export declare function registerBackend<TData, TConfig>(name: string, backend: RendererBackend<TData, TConfig>): void;
export declare function getBackend<TData = unknown, TConfig = unknown>(name: string): RendererBackend<TData, TConfig> | undefined;
export declare function createBackend<TData = unknown, TConfig = unknown>(name: string, config?: TConfig): RendererBackend<TData, TConfig>;
export declare const RenderingCapability: Capability$1<RenderingConfig, RenderingApi>;
export interface RendererFactory<TData = unknown, TConfig = unknown> {
  (config: TConfig): RendererBackend<TData, TConfig>;
}
export declare const rendererFactories: Map<string, RendererFactory<unknown, unknown>>;
export declare function registerRendererFactory<TData, TConfig>(name: string, factory: RendererFactory<TData, TConfig>): void;
export declare function createRendererFromFactory<TData = unknown, TConfig = unknown>(name: string, config: TConfig): RendererBackend<TData, TConfig>;
export declare function createSignal<T>(initialValue: T): Signal<T>;
export declare function state<T>(initial: T): {
  readonly value: Signal<T>;
  set: (v: T) => void;
  update: (fn: (v: T) => T) => void;
};
export declare function derived<T>(fn: () => T): Signal<T>;
export declare function derived<T, D extends unknown[]>(deps: Signal<D[number]>[], fn: (...values: D) => T): Signal<T>;
export declare function createStore<TShape extends Record<string, unknown>>(initial: TShape): Store<TShape>;
export declare function addAction<TShape>(store: Store<TShape>, name: string, action: (state: TShape, ...args: unknown[]) => TShape): void;
export declare function batch<T>(fn: () => T): T;
export declare function untracked<T>(fn: () => T): T;
export interface A11yConfig {
  readonly announceByDefault: boolean;
  readonly trapFocus: boolean;
  readonly focusVisible: boolean;
  readonly reducedMotion: boolean;
}
export interface A11yApi {
  readonly announce: (message: string, priority?: 'polite' | 'assertive') => void;
  readonly trapFocus: (element: HTMLElement) => () => void;
  readonly setRole: (element: HTMLElement, role: string) => void;
  readonly setAriaAttribute: (element: HTMLElement, attribute: string, value: string) => void;
  readonly removeAriaAttribute: (element: HTMLElement, attribute: string) => void;
  readonly getFocusableElements: (container: HTMLElement) => HTMLElement[];
  readonly focusFirst: (container: HTMLElement) => boolean;
  readonly focusLast: (container: HTMLElement) => boolean;
  readonly onFocusVisible: (callback: (visible: boolean) => void) => () => void;
  readonly reducedMotion: Signal<boolean>;
}
export declare const AccessibilizingCapability: Capability$1<A11yConfig, A11yApi>;
export declare function createA11yConfig(overrides?: Partial<A11yConfig>): A11yConfig;
export declare const commonAriaRoles: {
  readonly button: 'button';
  readonly link: 'link';
  readonly menu: 'menu';
  readonly menuitem: 'menuitem';
  readonly tab: 'tab';
  readonly tabpanel: 'tabpanel';
  readonly dialog: 'dialog';
  readonly alertdialog: 'alertdialog';
  readonly tooltip: 'tooltip';
  readonly status: 'status';
  readonly alert: 'alert';
  readonly progressbar: 'progressbar';
  readonly slider: 'slider';
  readonly spinbutton: 'spinbutton';
  readonly combobox: 'combobox';
  readonly listbox: 'listbox';
  readonly option: 'option';
  readonly tree: 'tree';
  readonly treeitem: 'treeitem';
  readonly grid: 'grid';
  readonly row: 'row';
  readonly cell: 'cell';
  readonly columnheader: 'columnheader';
  readonly rowheader: 'rowheader';
};
export declare function registerComponentForAI(component: Component): void;
export declare function getRegisteredComponents(): Component[];
export declare const AIEnablingCapability: Capability$1<AIConfig, AIApi>;
export declare function createAISystem(components: Component[]): AISystem;
export interface AnalyzingConfig {
  events: EventSchema[];
  consent: boolean;
  sampling: number;
}
export interface EventSchema {
  readonly name: string;
  readonly schema: z$1.ZodSchema;
  readonly required?: boolean;
}
export interface AnalyzingApi {
  readonly track: (event: string, properties: Record<string, unknown>) => void;
  readonly identify: (userId: string, traits: Record<string, unknown>) => void;
  readonly page: (name: string, properties: Record<string, unknown>) => void;
  readonly flush: () => Promise<void>;
  readonly consent: (given: boolean) => void;
  readonly sampling: (rate: number) => void;
}
export declare const AnalyzingCapability: Capability$1<AnalyzingConfig, AnalyzingApi>;
export interface AnimatingConfig {
  readonly spring: SpringConfig;
  readonly keyframe: KeyframeConfig;
  readonly stagger: StaggerConfig;
  readonly reducedMotion: boolean;
}
export interface SpringConfig {
  readonly stiffness: number;
  readonly damping: number;
  readonly mass: number;
  readonly velocity: number;
}
export interface KeyframeConfig {
  readonly duration: number;
  readonly easing: string;
  readonly iterations: number;
  readonly direction: 'normal' | 'reverse' | 'alternate' | 'alternate-reverse';
  readonly fill: 'none' | 'forwards' | 'backwards' | 'both' | 'auto';
}
export interface StaggerConfig {
  readonly delay: number;
  readonly maxDelay: number;
}
export interface AnimatingApi {
  readonly animate: (element: HTMLElement, keyframes: Keyframe[], options?: KeyframeAnimationOptions) => Animation;
  readonly transition: (element: HTMLElement, property: string, from: string, to: string, options?: TransitionOptions) => Animation;
  readonly stagger: (elements: HTMLElement[], keyframes: Keyframe[], options?: StaggerOptions) => Animation[];
  readonly spring: (element: HTMLElement, property: string, to: number, config?: SpringConfig) => Animation;
  readonly reducedMotion: Signal<boolean>;
}
export interface TransitionOptions {
  readonly duration?: number;
  readonly easing?: string;
  readonly delay?: number;
}
export interface StaggerOptions {
  readonly delay?: number;
  readonly maxDelay?: number;
  readonly start?: number;
}
export declare const AnimatingCapability: Capability$1<AnimatingConfig, AnimatingApi>;
export declare function createAnimatingConfig(overrides?: Partial<AnimatingConfig>): AnimatingConfig;
export declare const presetAnimations: {
  readonly press: {
    readonly scale: readonly [1, 0.95, 1];
  };
  readonly loading: {
    readonly opacity: readonly [1, 0.5, 1];
  };
  readonly pulse: {
    readonly transform: readonly ['scale(1)', 'scale(1.05)', 'scale(1)'];
  };
  readonly shake: {
    readonly transform: readonly ['translateX(0)', 'translateX(-4px)', 'translateX(4px)', 'translateX(-4px)', 'translateX(0)'];
  };
  readonly fadeIn: {
    readonly opacity: readonly [0, 1];
  };
  readonly fadeOut: {
    readonly opacity: readonly [1, 0];
  };
  readonly slideUp: {
    readonly transform: readonly ['translateY(10px)', 'translateY(0)'];
    readonly opacity: readonly [0, 1];
  };
  readonly slideDown: {
    readonly transform: readonly ['translateY(-10px)', 'translateY(0)'];
    readonly opacity: readonly [0, 1];
  };
  readonly zoomIn: {
    readonly transform: readonly ['scale(0.9)', 'scale(1)'];
    readonly opacity: readonly [0, 1];
  };
  readonly zoomOut: {
    readonly transform: readonly ['scale(1)', 'scale(0.9)'];
    readonly opacity: readonly [1, 0];
  };
};
export interface CollaboratingConfig {
  readonly presence: boolean;
  readonly cursors: boolean;
  readonly locks: boolean;
  readonly crdt: boolean;
}
export interface CollaboratingApi {
  readonly join: (room: string, user: User) => Promise<void>;
  readonly leave: (room: string) => Promise<void>;
  readonly cursor: (room: string, position: CursorPosition) => void;
  readonly lock: (resource: string, user: string) => Promise<boolean>;
  readonly unlock: (resource: string, user: string) => Promise<void>;
  readonly onPresence: (callback: (users: User[]) => void) => () => void;
  readonly onCursor: (callback: (cursors: Cursor[]) => void) => () => void;
}
export interface User {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly avatar?: string;
}
export interface CursorPosition {
  readonly x: number;
  readonly y: number;
  readonly element?: string;
}
export interface Cursor {
  readonly user: User;
  readonly position: CursorPosition;
  readonly timestamp: number;
}
export declare const CollaboratingCapability: Capability$1<CollaboratingConfig, CollaboratingApi>;
export interface DataDrivenConfig {
  readonly schema: ZodSchema;
  readonly validateOnChange: boolean;
  readonly transform?: (data: unknown) => unknown;
  readonly defaults?: Record<string, unknown>;
}
export interface DataDrivenApi<TData = unknown> {
  readonly validate: (data: unknown) => {
    success: boolean;
    data?: TData;
    errors?: z$1.ZodError;
  };
  readonly transform: (data: unknown) => TData;
  readonly derive: <U>(fn: (data: TData) => U) => Signal<U>;
  readonly getData: () => TData;
  readonly setData: (data: TData) => void;
  readonly reset: () => void;
}
export declare const DataDrivenCapability: Capability$1<DataDrivenConfig, DataDrivenApi<unknown>>;
export declare function createDataDrivenConfig<T>(schema: ZodSchema<T>, overrides?: Partial<DataDrivenConfig>): DataDrivenConfig;
export interface ErroringConfig {
  readonly retry: RetryConfig;
  readonly fallback: FallbackConfig;
  readonly boundary: boolean;
  readonly recovery: RecoveryConfig;
}
export interface RetryConfig {
  readonly attempts: number;
  readonly delay: number;
  readonly backoff: 'exponential' | 'linear' | 'constant';
  readonly retryable: (error: Error) => boolean;
}
export interface FallbackConfig {
  readonly component?: string;
  readonly render?: (error: Error) => HTMLElement;
}
export interface RecoveryConfig {
  readonly onError: (error: Error) => void;
  readonly onRecover: () => void;
}
export interface ErroringApi {
  readonly capture: (error: Error, context?: Record<string, unknown>) => void;
  readonly recover: (error: Error) => Promise<void>;
  readonly boundary: (component: HTMLElement, fallback: HTMLElement) => HTMLElement;
  readonly retry: <T>(fn: () => Promise<T>, config?: Partial<RetryConfig>) => Promise<T>;
}
export declare const ErroringCapability: Capability$1<ErroringConfig, ErroringApi>;
export interface ExportingConfig {
  readonly csv: boolean;
  readonly json: boolean;
  readonly png: boolean;
  readonly svg: boolean;
  readonly pdf: boolean;
}
export interface ExportingApi {
  readonly exportCsv: (data: unknown[][], options?: CSVOptions) => Blob;
  readonly exportJson: (data: unknown, options?: JSONOptions) => Blob;
  readonly exportImage: (element: HTMLElement, format: 'png' | 'svg', options?: ImageOptions) => Promise<Blob>;
  readonly exportPdf: (element: HTMLElement, options?: PDFOptions) => Promise<Blob>;
}
export interface CSVOptions {
  readonly headers?: string[];
  readonly delimiter?: string;
  readonly bom?: boolean;
}
export interface JSONOptions {
  readonly pretty?: boolean;
  readonly replacer?: (key: string, value: unknown) => unknown;
}
export interface ImageOptions {
  readonly scale?: number;
  readonly quality?: number;
  readonly background?: string;
}
export interface PDFOptions {
  readonly format?: 'A4' | 'Letter';
  readonly orientation?: 'portrait' | 'landscape';
  readonly margins?: {
    top: string;
    right: string;
    bottom: string;
    left: string;
  };
}
export declare const ExportingCapability: Capability$1<ExportingConfig, ExportingApi>;
export interface InteractiveConfig {
  readonly keyboard: boolean;
  readonly drag: boolean;
  readonly hover: boolean;
  readonly focus: boolean;
  readonly shortcuts?: Record<string, string>;
}
export interface InteractiveApi {
  readonly onClick: (event: MouseEvent) => void;
  readonly onHover: (hovering: boolean) => void;
  readonly onFocus: (focused: boolean) => void;
  readonly onKeyDown: (event: KeyboardEvent) => void;
  readonly onDragStart: (event: DragEvent) => void;
  readonly onDragOver: (event: DragEvent) => void;
  readonly onDrop: (event: DragEvent) => void;
  readonly onDragEnd: (event: DragEvent) => void;
}
export declare const InteractiveCapability: Capability$1<InteractiveConfig, InteractiveApi>;
export declare function createInteractiveConfig(overrides?: Partial<InteractiveConfig>): InteractiveConfig;
export declare const interactiveCapabilityDependencies: readonly ['emitting'];
export interface I18nConfig {
  readonly locale: string;
  readonly fallbackLocale: string;
  readonly messages: Record<string, Record<string, string>>;
  readonly pluralization?: (locale: string, count: number) => number;
}
export interface I18nApi {
  readonly t: (key: string, options?: Record<string, unknown>) => string;
  readonly tPlural: (key: string, count: number, options?: Record<string, unknown>) => string;
  readonly locale: Signal<string>;
  readonly direction: Signal<'ltr' | 'rtl'>;
  readonly setLocale: (locale: string) => Promise<void>;
  readonly addMessages: (locale: string, messages: Record<string, string>) => void;
  readonly getMessages: (locale: string) => Record<string, string> | undefined;
}
export declare const InternationalizingCapability: Capability$1<I18nConfig, I18nApi>;
export declare function createI18nConfig(overrides?: Partial<I18nConfig>): I18nConfig;
export declare const commonMessages: {
  en: {
    'button.loading': string;
    'button.confirm': string;
    'button.cancel': string;
    'button.save': string;
    'button.delete': string;
    'button.edit': string;
    'button.close': string;
    'input.placeholder': string;
    'input.required': string;
    'input.invalid': string;
    'tooltip.copy': string;
    'tooltip.copied': string;
    'alert.error': string;
    'alert.warning': string;
    'alert.info': string;
    'alert.success': string;
    'dialog.confirm': string;
    'dialog.confirm.delete': string;
  };
  es: {
    'button.loading': string;
    'button.confirm': string;
    'button.cancel': string;
    'button.save': string;
    'button.delete': string;
    'button.edit': string;
    'button.close': string;
    'input.placeholder': string;
    'input.required': string;
    'input.invalid': string;
    'tooltip.copy': string;
    'tooltip.copied': string;
    'alert.error': string;
    'alert.warning': string;
    'alert.info': string;
    'alert.success': string;
    'dialog.confirm': string;
    'dialog.confirm.delete': string;
  };
};
export interface LayoutingConfig {
  readonly grid: GridConfig;
  readonly flex: FlexConfig;
  readonly split: SplitConfig;
  readonly tabs: TabsConfig;
  readonly responsive: ResponsiveConfig;
}
export interface GridConfig {
  readonly areas?: Record<string, string>;
  readonly rows?: string;
  readonly cols?: string;
  readonly gap?: string;
}
export interface FlexConfig {
  readonly direction?: 'row' | 'column' | 'row-reverse' | 'column-reverse';
  readonly wrap?: 'nowrap' | 'wrap' | 'wrap-reverse';
  readonly justify?: 'start' | 'center' | 'end' | 'between' | 'around' | 'evenly';
  readonly align?: 'start' | 'center' | 'end' | 'stretch' | 'baseline';
  readonly gap?: string;
}
export interface SplitConfig {
  readonly orientation?: 'horizontal' | 'vertical';
  readonly sizes?: number[];
  readonly minSizes?: number[];
  readonly maxSizes?: number[];
}
export interface TabsConfig {
  readonly variant?: 'line' | 'enclosed' | 'soft';
  readonly activation?: 'auto' | 'manual';
  readonly orientation?: 'horizontal' | 'vertical';
}
export interface ResponsiveConfig {
  readonly breakpoints?: Record<string, string>;
  readonly containerQueries?: boolean;
}
export interface LayoutingApi {
  readonly layout: (container: HTMLElement, config: LayoutingConfig) => void;
  readonly measure: (element: HTMLElement) => DOMRect;
  readonly breakpoint: Signal<string>;
  readonly onResize: (callback: (size: {
    width: number;
    height: number;
  }) => void) => () => void;
}
export declare const LayoutingCapability: Capability$1<LayoutingConfig, LayoutingApi>;
export interface PerformingConfig {
  readonly lazy: boolean;
  readonly virtual: boolean;
  readonly skeleton: boolean;
  readonly memo: boolean;
  readonly transition: boolean;
}
export interface PerformingApi {
  readonly Lazy: <T>(component: () => Promise<T>, fallback?: T) => T;
  readonly VirtualList: <T>(items: T[], render: (item: T, index: number) => HTMLElement, options?: VirtualListOptions) => HTMLElement;
  readonly Skeleton: (variant: 'text' | 'card' | 'table' | 'chart') => HTMLElement;
  readonly Memo: <T extends HTMLElement>(component: T, deps: unknown[]) => T;
  readonly Transition: (element: HTMLElement, from: string, to: string, duration?: number) => void;
}
export interface VirtualListOptions {
  readonly itemHeight: number;
  readonly containerHeight: number;
  readonly overscan?: number;
}
export declare const PerformingCapability: Capability$1<PerformingConfig, PerformingApi>;
export interface PersistingConfig {
  readonly snapshot: boolean;
  readonly restore: boolean;
  readonly sync: boolean;
  readonly undo: boolean;
  readonly storage: 'memory' | 'localStorage' | 'sessionStorage' | 'indexedDB';
}
export interface PersistingApi {
  readonly snapshot: () => PersistedSnapshot;
  readonly restore: (snapshot: PersistedSnapshot) => void;
  readonly undo: () => void;
  readonly redo: () => void;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly history: PersistedSnapshot[];
}
export interface PersistedSnapshot {
  readonly id: string;
  readonly timestamp: number;
  readonly data: unknown;
  readonly metadata: Record<string, unknown>;
}
export declare const PersistingCapability: Capability$1<PersistingConfig, PersistingApi>;
export interface PrintingConfig {
  readonly pagination: boolean;
  readonly headers: boolean;
  readonly footers: boolean;
  readonly pdf: boolean;
}
export interface PrintingApi {
  readonly print: (element: HTMLElement, options?: PrintOptions) => Promise<void>;
  readonly paginate: (element: HTMLElement, options: PaginationOptions) => HTMLElement[];
  readonly pdf: (element: HTMLElement, options?: PDFOptions$1) => Promise<Blob>;
}
export interface PrintOptions {
  readonly landscape?: boolean;
  readonly margins?: {
    top: string;
    right: string;
    bottom: string;
    left: string;
  };
}
export interface PaginationOptions {
  readonly pageSize: 'A4' | 'Letter' | 'Legal';
  readonly orientation: 'portrait' | 'landscape';
  readonly margins: {
    top: string;
    right: string;
    bottom: string;
    left: string;
  };
}
interface PDFOptions$1 {
  readonly filename: string;
  readonly format: 'A4' | 'Letter';
  readonly orientation: 'portrait' | 'landscape';
}
export declare const PrintingCapability: Capability$1<PrintingConfig, PrintingApi>;
export declare function createPropsSchema<T extends ZodRawShape>(shape: T): ZodObject<T>;
export declare function createStateSchema<T extends ZodRawShape>(shape: T): ZodObject<T>;
export declare function createEventsSchema<T extends ZodRawShape>(shape: T): ZodObject<T>;
export declare function createDerivedFns<T extends DerivedFns>(fns: T): T;
export declare function mergeSchemas<T extends ZodRawShape, U extends ZodRawShape>(base: ZodObject<T>, override: ZodObject<U>): ZodObject<T & U>;
export declare function extendSchema<T extends ZodRawShape, U extends ZodRawShape>(base: ZodObject<T>, extension: U): ZodObject<T & U>;
export declare function createEnumSchema<T extends string>(values: readonly T[]): ZodSchema<T>;
export declare function createUnionSchema<T extends readonly ZodTypeAny[]>(schemas: T): ZodSchema<unknown>;
export declare function createArraySchema<T extends ZodTypeAny>(itemSchema: T): ZodSchema<unknown>;
export declare function createRecordSchema<T extends ZodTypeAny>(valueSchema: T): ZodSchema<Record<string, T['_output']>>;
export declare function createNullableSchema<T extends ZodTypeAny>(schema: T): ZodSchema<unknown>;
export declare function createDefaultSchema<T extends ZodTypeAny>(schema: T, defaultValue: T['_output']): ZodSchema<unknown>;
export declare function createTransformSchema<T extends ZodTypeAny, U>(schema: T, transform: (value: T['_output']) => U): ZodSchema<U>;
export declare function createRefineSchema<T extends ZodTypeAny>(schema: T, refinement: (value: T['_output']) => boolean, message: string): ZodSchema<unknown>;
export type InferProps<T extends Spec> = T['props'] extends ZodSchema<infer P> ? P : never;
export type InferState<T extends Spec> = T['state'] extends ZodSchema<infer S> ? S : never;
export type InferEvents<T extends Spec> = T['events'] extends ZodSchema<infer E> ? E : never;
export type InferDerived<T extends Spec> = T['derived'];
export declare function validateProps<T extends Spec>(spec: T, props: unknown): InferProps<T>;
export declare function validateState<T extends Spec>(spec: T, state: unknown): InferState<T>;
export declare function validateEvents<T extends Spec>(spec: T, events: unknown): InferEvents<T>;
export declare function createComponentSchema<TProps, TState, TEvents, TDerived extends DerivedFns>({ props, state, events, derived }: {
  props: ZodSchema<TProps>;
  state: ZodSchema<TState>;
  events: ZodSchema<TEvents>;
  derived: TDerived;
}): Spec;
export interface SchemaConfig {
  readonly props: z$1.ZodSchema;
  readonly state: z$1.ZodSchema;
  readonly events: z$1.ZodSchema;
  readonly derived: Record<string, (...args: unknown[]) => unknown>;
}
export interface SchemaApi {
  readonly validate: <T>(schema: z$1.ZodSchema<T>, data: unknown) => {
    success: boolean;
    data?: T;
    errors?: z$1.ZodError;
  };
  readonly parse: <T>(schema: z$1.ZodSchema<T>, data: unknown) => T;
  readonly safeParse: <T>(schema: z$1.ZodSchema<T>, data: unknown) => {
    success: boolean;
    data?: T;
    errors?: z$1.ZodError;
  };
  readonly createSpec: (config: SchemaConfig) => Spec;
}
export declare const SchemaCapability: Capability$1<SchemaConfig, SchemaApi>;
export interface SecuringConfig {
  readonly csp: boolean;
  readonly xss: boolean;
  readonly sanitization: boolean;
  readonly trustedTypes: boolean;
}
interface TrustedTypePolicy {
  readonly name: string;
  createHTML: (input: string) => TrustedHTML;
  createScript: (input: string) => TrustedScript;
  createScriptURL: (input: string) => TrustedScriptURL;
}
interface TrustedHTML {}
interface TrustedScript {}
interface TrustedScriptURL {}
export interface SecuringApi {
  readonly sanitize: (html: string) => string;
  readonly trustedTypes: (policyName: string) => TrustedTypePolicy | null;
  readonly nonce: () => string;
  readonly csp: (directives: Record<string, string[]>) => string;
}
export declare const SecuringCapability: Capability$1<SecuringConfig, SecuringApi>;
export interface TestingConfig {
  readonly property: boolean;
  readonly visual: boolean;
  readonly a11y: boolean;
  readonly contract: boolean;
  readonly runs: number;
  readonly seed: number;
}
export interface PropertyOptions {
  readonly runs?: number;
  readonly seed?: number;
}
export interface PropertyResult {
  readonly name: string;
  readonly passed: boolean;
  readonly runs: number;
  readonly seed: number;
  readonly failures: PropertyFailure[];
}
export interface PropertyFailure {
  readonly run: number;
  readonly value: unknown;
  readonly message: string;
}
export interface A11yCheck {
  readonly passed: boolean;
  readonly violations: A11yViolation[];
}
export interface A11yViolation {
  readonly rule: string;
  readonly target: string;
  readonly message: string;
}
export interface ContractCheck {
  readonly name: string;
  readonly passed: boolean;
  readonly missing: string[];
}
export interface TestingApi {
  readonly property: <T>(name: string, generate: (random: () => number) => T, predicate: (value: T) => boolean, options?: PropertyOptions) => PropertyResult;
  readonly snapshot: (name: string, value: unknown) => string;
  readonly a11y: (element: HTMLElement) => A11yCheck;
  readonly contract: (component: Component) => ContractCheck;
}
export declare const TestingCapability: Capability$1<TestingConfig, TestingApi>;
export interface ThemingConfig {
  readonly tokens: Partial<DesignTokens>;
  readonly theme: 'light' | 'dark' | 'high-contrast' | string;
  readonly density: 'compact' | 'comfortable' | 'spacious';
  readonly cssVars: boolean;
}
export interface ThemingApi {
  readonly token: (path: string) => string;
  readonly cssVar: (name: string) => string;
  readonly registerTheme: (theme: ThemeConfig) => void;
  readonly setTheme: (theme: string) => void;
  readonly setDensity: (density: 'compact' | 'comfortable' | 'spacious') => void;
  readonly classes: (config: ClassConfig) => string;
  readonly getTokens: () => DesignTokens;
}
export declare const ThemingCapability: Capability$1<ThemingConfig, ThemingApi>;
export declare function createThemingConfig(overrides?: Partial<ThemingConfig>): ThemingConfig;
interface Component$1<TSpec extends Spec = Spec> {
  readonly name: string;
  readonly version: string;
  readonly spec: TSpec;
  readonly capabilities: CapabilitySet;
  readonly defaults: Partial<CapabilityImpls>;
  readonly plugins: PluginSlots;
  readonly ai: AIHints;
  render(ctx: RenderContext<TSpec>): TemplateResult;
  onMount?(ctx: LifecycleContext): void | Promise<void>;
  onUpdate?(ctx: LifecycleContext, prevSpec: TSpec): void | Promise<void>;
  onUnmount?(ctx: LifecycleContext): void | Promise<void>;
}
interface ComponentFactory<TSpec extends Spec = Spec> {
  (config: ComponentConfig<TSpec>): Component$1<TSpec>;
}
interface ComponentConfig<TSpec extends Spec = Spec> {
  name: string;
  version: string;
  spec: TSpec;
  capabilities: CapabilitySet;
  defaults?: Partial<CapabilityImpls>;
  plugins?: PluginSlots;
  ai: AIHints;
  render(ctx: RenderContext<TSpec>): TemplateResult;
  onMount?(ctx: LifecycleContext): void | Promise<void>;
  onUpdate?(ctx: LifecycleContext, prevSpec: TSpec): void | Promise<void>;
  onUnmount?(ctx: LifecycleContext): void | Promise<void>;
}
export declare function createComponent<TSpec extends Spec>(config: ComponentConfig<TSpec>): Component$1<TSpec>;
export declare function composeComponent<TSpec extends Spec>(config: ComponentConfig<TSpec>): Component$1<TSpec>;
export declare function defineSpec<TProps, TState, TEvents, TDerived extends DerivedFns$1>({ props, state, events, derived }: {
  props: ZodSchema<TProps>;
  state: ZodSchema<TState>;
  events: ZodSchema<TEvents>;
  derived: TDerived;
}): Spec;
type DerivedFns$1 = Record<string, (...args: unknown[]) => unknown>;
export declare const actionPropsSchema: z$1.ZodObject<{
  variant: z$1.ZodDefault<z$1.ZodEnum<{
    destructive: "destructive";
    ghost: "ghost";
    outline: "outline";
    primary: "primary";
    secondary: "secondary";
  }>>;
  size: z$1.ZodDefault<z$1.ZodEnum<{
    lg: "lg";
    md: "md";
    sm: "sm";
    xl: "xl";
    xs: "xs";
  }>>;
  disabled: z$1.ZodDefault<z$1.ZodBoolean>;
  loading: z$1.ZodDefault<z$1.ZodBoolean>;
  icon: z$1.ZodOptional<z$1.ZodString>;
  iconPosition: z$1.ZodDefault<z$1.ZodEnum<{
    end: "end";
    start: "start";
  }>>;
  fullWidth: z$1.ZodDefault<z$1.ZodBoolean>;
  type: z$1.ZodDefault<z$1.ZodEnum<{
    button: "button";
    reset: "reset";
    submit: "submit";
  }>>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
  ariaPressed: z$1.ZodOptional<z$1.ZodBoolean>;
  ariaExpanded: z$1.ZodOptional<z$1.ZodBoolean>;
  ariaControls: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const actionStateSchema: z$1.ZodObject<{
  pressed: z$1.ZodDefault<z$1.ZodBoolean>;
  focused: z$1.ZodDefault<z$1.ZodBoolean>;
  hovered: z$1.ZodDefault<z$1.ZodBoolean>;
}, z$1.core.$strip>;
export declare const actionEventsSchema: z$1.ZodObject<{
  click: z$1.ZodCustom<MouseEvent, MouseEvent>;
  hover: z$1.ZodBoolean;
  focus: z$1.ZodBoolean;
  keyDown: z$1.ZodCustom<KeyboardEvent, KeyboardEvent>;
}, z$1.core.$strip>;
export declare const actionSpec: Spec;
export type ActionProps = z$1.infer<typeof actionPropsSchema>;
export type ActionState = z$1.infer<typeof actionStateSchema>;
export type ActionEvents = z$1.infer<typeof actionEventsSchema>;
export declare const ActionComponent: Component$1<Spec>;
export declare const actionBarPropsSchema: z$1.ZodObject<{
  variant: z$1.ZodDefault<z$1.ZodEnum<{
    breadcrumb: "breadcrumb";
    header: "header";
    pagination: "pagination";
    tabs: "tabs";
    toolbar: "toolbar";
  }>>;
  groups: z$1.ZodDefault<z$1.ZodArray<z$1.ZodString>>;
  orientation: z$1.ZodDefault<z$1.ZodEnum<{
    horizontal: "horizontal";
    vertical: "vertical";
  }>>;
  overflow: z$1.ZodDefault<z$1.ZodEnum<{
    hidden: "hidden";
    menu: "menu";
    scroll: "scroll";
  }>>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
  ariaOrientation: z$1.ZodOptional<z$1.ZodEnum<{
    horizontal: "horizontal";
    vertical: "vertical";
  }>>;
}, z$1.core.$strip>;
export declare const actionBarStateSchema: z$1.ZodObject<{
  focusedIndex: z$1.ZodDefault<z$1.ZodNumber>;
  overflowOpen: z$1.ZodDefault<z$1.ZodBoolean>;
}, z$1.core.$strip>;
export declare const actionBarEventsSchema: z$1.ZodObject<{
  action: z$1.ZodObject<{
    group: z$1.ZodString;
    action: z$1.ZodString;
  }, z$1.core.$strip>;
  groupChange: z$1.ZodString;
  focus: z$1.ZodBoolean;
  keyDown: z$1.ZodCustom<KeyboardEvent, KeyboardEvent>;
}, z$1.core.$strip>;
export declare const actionBarSpec: Spec;
export type ActionBarProps = z$1.infer<typeof actionBarPropsSchema>;
export type ActionBarState = z$1.infer<typeof actionBarStateSchema>;
export type ActionBarEvents = z$1.infer<typeof actionBarEventsSchema>;
export declare const ActionBarComponent: Component$1<Spec>;
export declare const alertPropsSchema: z$1.ZodObject<{
  variant: z$1.ZodDefault<z$1.ZodEnum<{
    destructive: "destructive";
    info: "info";
    neutral: "neutral";
    success: "success";
    warning: "warning";
  }>>;
  severity: z$1.ZodDefault<z$1.ZodEnum<{
    critical: "critical";
    high: "high";
    low: "low";
    medium: "medium";
  }>>;
  title: z$1.ZodOptional<z$1.ZodString>;
  description: z$1.ZodOptional<z$1.ZodString>;
  dismissible: z$1.ZodDefault<z$1.ZodBoolean>;
  action: z$1.ZodOptional<z$1.ZodObject<{
    label: z$1.ZodString;
    variant: z$1.ZodDefault<z$1.ZodEnum<{
      ghost: "ghost";
      primary: "primary";
      secondary: "secondary";
    }>>;
  }, z$1.core.$strip>>;
  icon: z$1.ZodDefault<z$1.ZodBoolean>;
  iconName: z$1.ZodOptional<z$1.ZodString>;
  role: z$1.ZodDefault<z$1.ZodEnum<{
    alert: "alert";
    log: "log";
    marquee: "marquee";
    status: "status";
  }>>;
  ariaLive: z$1.ZodDefault<z$1.ZodEnum<{
    assertive: "assertive";
    off: "off";
    polite: "polite";
  }>>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
  autoDismiss: z$1.ZodOptional<z$1.ZodNumber>;
}, z$1.core.$strip>;
export declare const alertStateSchema: z$1.ZodObject<{
  visible: z$1.ZodDefault<z$1.ZodBoolean>;
  dismissed: z$1.ZodDefault<z$1.ZodBoolean>;
}, z$1.core.$strip>;
export declare const alertEventsSchema: z$1.ZodObject<{
  dismiss: z$1.ZodVoid;
  action: z$1.ZodVoid;
  focus: z$1.ZodBoolean;
  hover: z$1.ZodBoolean;
}, z$1.core.$strip>;
export declare const alertSpec: Spec;
export type AlertProps = z$1.infer<typeof alertPropsSchema>;
export type AlertState = z$1.infer<typeof alertStateSchema>;
export type AlertEvents = z$1.infer<typeof alertEventsSchema>;
export declare const AlertComponent: Component$1<Spec>;
export declare const aspectSchema: z$1.ZodObject<{
  id: z$1.ZodString;
  name: z$1.ZodString;
  kind: z$1.ZodDefault<z$1.ZodEnum<{
    cognitive: "cognitive";
    perceptual: "perceptual";
    social: "social";
    technical: "technical";
  }>>;
  weight: z$1.ZodDefault<z$1.ZodNumber>;
  enabled: z$1.ZodDefault<z$1.ZodBoolean>;
  description: z$1.ZodOptional<z$1.ZodString>;
  color: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const aspectsPropsSchema: z$1.ZodObject<{
  aspects: z$1.ZodDefault<z$1.ZodArray<z$1.ZodObject<{
    id: z$1.ZodString;
    name: z$1.ZodString;
    kind: z$1.ZodDefault<z$1.ZodEnum<{
      cognitive: "cognitive";
      perceptual: "perceptual";
      social: "social";
      technical: "technical";
    }>>;
    weight: z$1.ZodDefault<z$1.ZodNumber>;
    enabled: z$1.ZodDefault<z$1.ZodBoolean>;
    description: z$1.ZodOptional<z$1.ZodString>;
    color: z$1.ZodOptional<z$1.ZodString>;
  }, z$1.core.$strip>>>;
  taxonomy: z$1.ZodDefault<z$1.ZodEnum<{
    cognitive: "cognitive";
    mixed: "mixed";
    perceptual: "perceptual";
    social: "social";
    technical: "technical";
  }>>;
  groupBy: z$1.ZodDefault<z$1.ZodEnum<{
    enabled: "enabled";
    kind: "kind";
    none: "none";
  }>>;
  sort: z$1.ZodDefault<z$1.ZodEnum<{
    kind: "kind";
    name: "name";
    weight: "weight";
  }>>;
  filter: z$1.ZodDefault<z$1.ZodString>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
  ariaDescribedBy: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const aspectsStateSchema: z$1.ZodObject<{
  active: z$1.ZodOptional<z$1.ZodString>;
  hovered: z$1.ZodOptional<z$1.ZodString>;
  query: z$1.ZodDefault<z$1.ZodString>;
  collapsed: z$1.ZodDefault<z$1.ZodArray<z$1.ZodString>>;
  changed: z$1.ZodDefault<z$1.ZodBoolean>;
}, z$1.core.$strip>;
export declare const aspectsEventsSchema: z$1.ZodObject<{
  select: z$1.ZodObject<{
    id: z$1.ZodString;
    enabled: z$1.ZodBoolean;
  }, z$1.core.$strip>;
  toggle: z$1.ZodObject<{
    id: z$1.ZodString;
    enabled: z$1.ZodBoolean;
  }, z$1.core.$strip>;
  reorder: z$1.ZodObject<{
    id: z$1.ZodString;
    index: z$1.ZodNumber;
  }, z$1.core.$strip>;
  filter: z$1.ZodString;
  hover: z$1.ZodObject<{
    id: z$1.ZodString;
    hovering: z$1.ZodBoolean;
  }, z$1.core.$strip>;
  collapse: z$1.ZodString;
}, z$1.core.$strip>;
export declare const aspectsSpec: Spec;
export type Aspect = z$1.infer<typeof aspectSchema>;
export type AspectsProps = z$1.infer<typeof aspectsPropsSchema>;
export type AspectsState = z$1.infer<typeof aspectsStateSchema>;
export type AspectsEvents = z$1.infer<typeof aspectsEventsSchema>;
export declare const AspectsComponent: Component$1<Spec>;
export declare const canvasPropsSchema: z$1.ZodObject<{
  projection: z$1.ZodDefault<z$1.ZodEnum<{
    "2d": "2d";
    "3d": "3d";
    fractal: "fractal";
  }>>;
  backend: z$1.ZodDefault<z$1.ZodEnum<{
    canvas: "canvas";
    spacegraphjs: "spacegraphjs";
    three: "three";
    webgl: "webgl";
  }>>;
  width: z$1.ZodDefault<z$1.ZodString>;
  height: z$1.ZodDefault<z$1.ZodString>;
  fallback: z$1.ZodDefault<z$1.ZodString>;
  fit: z$1.ZodDefault<z$1.ZodEnum<{
    contain: "contain";
    cover: "cover";
    fill: "fill";
    none: "none";
    "scale-down": "scale-down";
  }>>;
  pixelRatio: z$1.ZodDefault<z$1.ZodNumber>;
  antialias: z$1.ZodDefault<z$1.ZodBoolean>;
  preserveDrawingBuffer: z$1.ZodDefault<z$1.ZodBoolean>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
  ariaDescribedBy: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const canvasStateSchema: z$1.ZodObject<{
  ready: z$1.ZodDefault<z$1.ZodBoolean>;
  failed: z$1.ZodDefault<z$1.ZodBoolean>;
  width: z$1.ZodDefault<z$1.ZodNumber>;
  height: z$1.ZodDefault<z$1.ZodNumber>;
  fps: z$1.ZodDefault<z$1.ZodNumber>;
}, z$1.core.$strip>;
export declare const canvasEventsSchema: z$1.ZodObject<{
  ready: z$1.ZodBoolean;
  resize: z$1.ZodObject<{
    width: z$1.ZodNumber;
    height: z$1.ZodNumber;
  }, z$1.core.$strip>;
  error: z$1.ZodString;
  frame: z$1.ZodNumber;
}, z$1.core.$strip>;
export declare const canvasSpec: Spec;
export type CanvasProps = z$1.infer<typeof canvasPropsSchema>;
export type CanvasState = z$1.infer<typeof canvasStateSchema>;
export type CanvasEvents = z$1.infer<typeof canvasEventsSchema>;
export declare const CanvasComponent: Component$1<Spec>;
export declare const canvas2dPropsSchema: z$1.ZodObject<{
  backend: z$1.ZodDefault<z$1.ZodEnum<{
    canvas: "canvas";
    spacegraphjs: "spacegraphjs";
    webgl: "webgl";
  }>>;
  mode: z$1.ZodDefault<z$1.ZodEnum<{
    annotate: "annotate";
    diagram: "diagram";
    draw: "draw";
    plot: "plot";
  }>>;
  tool: z$1.ZodDefault<z$1.ZodEnum<{
    ellipse: "ellipse";
    eraser: "eraser";
    line: "line";
    pen: "pen";
    rect: "rect";
    select: "select";
    text: "text";
  }>>;
  brush: z$1.ZodDefault<z$1.ZodObject<{
    color: z$1.ZodDefault<z$1.ZodString>;
    size: z$1.ZodDefault<z$1.ZodNumber>;
    opacity: z$1.ZodDefault<z$1.ZodNumber>;
  }, z$1.core.$strip>>;
  grid: z$1.ZodDefault<z$1.ZodBoolean>;
  snap: z$1.ZodDefault<z$1.ZodNumber>;
  width: z$1.ZodDefault<z$1.ZodString>;
  height: z$1.ZodDefault<z$1.ZodString>;
  fallback: z$1.ZodDefault<z$1.ZodString>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
  ariaDescribedBy: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const canvas2dStateSchema: z$1.ZodObject<{
  ready: z$1.ZodDefault<z$1.ZodBoolean>;
  failed: z$1.ZodDefault<z$1.ZodBoolean>;
  drawing: z$1.ZodDefault<z$1.ZodBoolean>;
  strokes: z$1.ZodDefault<z$1.ZodNumber>;
  pointer: z$1.ZodDefault<z$1.ZodObject<{
    x: z$1.ZodNumber;
    y: z$1.ZodNumber;
  }, z$1.core.$strip>>;
  width: z$1.ZodDefault<z$1.ZodNumber>;
  height: z$1.ZodDefault<z$1.ZodNumber>;
}, z$1.core.$strip>;
export declare const canvas2dEventsSchema: z$1.ZodObject<{
  ready: z$1.ZodBoolean;
  stroke: z$1.ZodObject<{
    start: z$1.ZodObject<{
      x: z$1.ZodNumber;
      y: z$1.ZodNumber;
    }, z$1.core.$strip>;
    end: z$1.ZodObject<{
      x: z$1.ZodNumber;
      y: z$1.ZodNumber;
    }, z$1.core.$strip>;
    color: z$1.ZodString;
  }, z$1.core.$strip>;
  pointer: z$1.ZodObject<{
    x: z$1.ZodNumber;
    y: z$1.ZodNumber;
  }, z$1.core.$strip>;
  resize: z$1.ZodObject<{
    width: z$1.ZodNumber;
    height: z$1.ZodNumber;
  }, z$1.core.$strip>;
  error: z$1.ZodString;
}, z$1.core.$strip>;
export declare const canvas2dSpec: Spec;
export type Canvas2DProps = z$1.infer<typeof canvas2dPropsSchema>;
export type Canvas2DState = z$1.infer<typeof canvas2dStateSchema>;
export type Canvas2DEvents = z$1.infer<typeof canvas2dEventsSchema>;
export declare const Canvas2DComponent: Component$1<Spec>;
export declare const canvas3dPropsSchema: z$1.ZodObject<{
  backend: z$1.ZodDefault<z$1.ZodEnum<{
    spacegraphjs: "spacegraphjs";
    three: "three";
    webgl: "webgl";
  }>>;
  camera: z$1.ZodDefault<z$1.ZodEnum<{
    orthographic: "orthographic";
    perspective: "perspective";
  }>>;
  fov: z$1.ZodDefault<z$1.ZodNumber>;
  near: z$1.ZodDefault<z$1.ZodNumber>;
  far: z$1.ZodDefault<z$1.ZodNumber>;
  shadows: z$1.ZodDefault<z$1.ZodBoolean>;
  toneMapping: z$1.ZodDefault<z$1.ZodEnum<{
    aces: "aces";
    linear: "linear";
    none: "none";
    reinhard: "reinhard";
  }>>;
  environment: z$1.ZodDefault<z$1.ZodString>;
  background: z$1.ZodDefault<z$1.ZodString>;
  width: z$1.ZodDefault<z$1.ZodString>;
  height: z$1.ZodDefault<z$1.ZodString>;
  fallback: z$1.ZodDefault<z$1.ZodString>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
  ariaDescribedBy: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const canvas3dStateSchema: z$1.ZodObject<{
  ready: z$1.ZodDefault<z$1.ZodBoolean>;
  failed: z$1.ZodDefault<z$1.ZodBoolean>;
  fps: z$1.ZodDefault<z$1.ZodNumber>;
  drawCalls: z$1.ZodDefault<z$1.ZodNumber>;
  triangles: z$1.ZodDefault<z$1.ZodNumber>;
  width: z$1.ZodDefault<z$1.ZodNumber>;
  height: z$1.ZodDefault<z$1.ZodNumber>;
}, z$1.core.$strip>;
export declare const canvas3dEventsSchema: z$1.ZodObject<{
  ready: z$1.ZodBoolean;
  frame: z$1.ZodObject<{
    fps: z$1.ZodNumber;
    drawCalls: z$1.ZodNumber;
  }, z$1.core.$strip>;
  resize: z$1.ZodObject<{
    width: z$1.ZodNumber;
    height: z$1.ZodNumber;
  }, z$1.core.$strip>;
  cameraChange: z$1.ZodObject<{
    position: z$1.ZodTuple<[z$1.ZodNumber, z$1.ZodNumber, z$1.ZodNumber], null>;
    target: z$1.ZodTuple<[z$1.ZodNumber, z$1.ZodNumber, z$1.ZodNumber], null>;
  }, z$1.core.$strip>;
  error: z$1.ZodString;
  dispose: z$1.ZodBoolean;
}, z$1.core.$strip>;
export declare const canvas3dSpec: Spec;
export type Canvas3DProps = z$1.infer<typeof canvas3dPropsSchema>;
export type Canvas3DState = z$1.infer<typeof canvas3dStateSchema>;
export type Canvas3DEvents = z$1.infer<typeof canvas3dEventsSchema>;
export declare const Canvas3DComponent: Component$1<Spec>;
declare const dataPointSchema: z$1.ZodObject<{
  label: z$1.ZodString;
  value: z$1.ZodNumber;
  color: z$1.ZodOptional<z$1.ZodString>;
  group: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const chartPropsSchema: z$1.ZodObject<{
  type: z$1.ZodDefault<z$1.ZodEnum<{
    area: "area";
    bar: "bar";
    donut: "donut";
    line: "line";
    pie: "pie";
    scatter: "scatter";
  }>>;
  data: z$1.ZodDefault<z$1.ZodArray<z$1.ZodObject<{
    label: z$1.ZodString;
    value: z$1.ZodNumber;
    color: z$1.ZodOptional<z$1.ZodString>;
    group: z$1.ZodOptional<z$1.ZodString>;
  }, z$1.core.$strip>>>;
  series: z$1.ZodDefault<z$1.ZodArray<z$1.ZodObject<{
    name: z$1.ZodString;
    data: z$1.ZodDefault<z$1.ZodArray<z$1.ZodNumber>>;
    color: z$1.ZodOptional<z$1.ZodString>;
  }, z$1.core.$strip>>>;
  xAxisLabel: z$1.ZodOptional<z$1.ZodString>;
  yAxisLabel: z$1.ZodOptional<z$1.ZodString>;
  showLegend: z$1.ZodDefault<z$1.ZodBoolean>;
  showTooltip: z$1.ZodDefault<z$1.ZodBoolean>;
  showGrid: z$1.ZodDefault<z$1.ZodBoolean>;
  stacked: z$1.ZodDefault<z$1.ZodBoolean>;
  animate: z$1.ZodDefault<z$1.ZodBoolean>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const chartStateSchema: z$1.ZodObject<{
  hoveredIndex: z$1.ZodDefault<z$1.ZodNumber>;
  focused: z$1.ZodDefault<z$1.ZodBoolean>;
  ready: z$1.ZodDefault<z$1.ZodBoolean>;
}, z$1.core.$strip>;
export declare const chartEventsSchema: z$1.ZodObject<{
  dataPointClick: z$1.ZodObject<{
    label: z$1.ZodString;
    value: z$1.ZodNumber;
    index: z$1.ZodNumber;
  }, z$1.core.$strip>;
  dataPointHover: z$1.ZodNullable<z$1.ZodNumber>;
  legendToggle: z$1.ZodString;
  ready: z$1.ZodBoolean;
}, z$1.core.$strip>;
export declare const chartSpec: Spec;
export type ChartDataPoint = z$1.infer<typeof dataPointSchema>;
export type ChartProps = z$1.infer<typeof chartPropsSchema>;
export type ChartState = z$1.infer<typeof chartStateSchema>;
export type ChartEvents = z$1.infer<typeof chartEventsSchema>;
export declare const ChartComponent: Component$1<Spec>;
export declare const chipPropsSchema: z$1.ZodObject<{
  variant: z$1.ZodDefault<z$1.ZodEnum<{
    default: "default";
    filled: "filled";
    ghost: "ghost";
    outline: "outline";
  }>>;
  size: z$1.ZodDefault<z$1.ZodEnum<{
    lg: "lg";
    md: "md";
    sm: "sm";
    xs: "xs";
  }>>;
  color: z$1.ZodDefault<z$1.ZodEnum<{
    destructive: "destructive";
    neutral: "neutral";
    primary: "primary";
    secondary: "secondary";
    success: "success";
    warning: "warning";
  }>>;
  disabled: z$1.ZodDefault<z$1.ZodBoolean>;
  dismissible: z$1.ZodDefault<z$1.ZodBoolean>;
  selectable: z$1.ZodDefault<z$1.ZodBoolean>;
  selected: z$1.ZodDefault<z$1.ZodBoolean>;
  icon: z$1.ZodOptional<z$1.ZodString>;
  iconPosition: z$1.ZodDefault<z$1.ZodEnum<{
    end: "end";
    start: "start";
  }>>;
  avatar: z$1.ZodOptional<z$1.ZodString>;
  label: z$1.ZodOptional<z$1.ZodString>;
  count: z$1.ZodOptional<z$1.ZodNumber>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
  ariaPressed: z$1.ZodOptional<z$1.ZodBoolean>;
}, z$1.core.$strip>;
export declare const chipStateSchema: z$1.ZodObject<{
  focused: z$1.ZodDefault<z$1.ZodBoolean>;
  hovered: z$1.ZodDefault<z$1.ZodBoolean>;
  pressed: z$1.ZodDefault<z$1.ZodBoolean>;
}, z$1.core.$strip>;
export declare const chipEventsSchema: z$1.ZodObject<{
  click: z$1.ZodCustom<MouseEvent, MouseEvent>;
  dismiss: z$1.ZodVoid;
  select: z$1.ZodBoolean;
  focus: z$1.ZodBoolean;
  hover: z$1.ZodBoolean;
  keyDown: z$1.ZodCustom<KeyboardEvent, KeyboardEvent>;
}, z$1.core.$strip>;
export declare const chipSpec: Spec;
export type ChipProps = z$1.infer<typeof chipPropsSchema>;
export type ChipState = z$1.infer<typeof chipStateSchema>;
export type ChipEvents = z$1.infer<typeof chipEventsSchema>;
export declare const ChipComponent: Component$1<Spec>;
export declare const codePropsSchema: z$1.ZodObject<{
  code: z$1.ZodDefault<z$1.ZodString>;
  language: z$1.ZodDefault<z$1.ZodString>;
  filename: z$1.ZodOptional<z$1.ZodString>;
  lineNumbers: z$1.ZodDefault<z$1.ZodBoolean>;
  startLine: z$1.ZodDefault<z$1.ZodNumber>;
  highlight: z$1.ZodDefault<z$1.ZodArray<z$1.ZodNumber>>;
  highlightRange: z$1.ZodOptional<z$1.ZodObject<{
    from: z$1.ZodNumber;
    to: z$1.ZodNumber;
  }, z$1.core.$strip>>;
  copyable: z$1.ZodDefault<z$1.ZodBoolean>;
  wrap: z$1.ZodDefault<z$1.ZodBoolean>;
  tabSize: z$1.ZodDefault<z$1.ZodNumber>;
  maxHeight: z$1.ZodOptional<z$1.ZodString>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const codeStateSchema: z$1.ZodObject<{
  copied: z$1.ZodDefault<z$1.ZodBoolean>;
  focused: z$1.ZodDefault<z$1.ZodBoolean>;
  hovered: z$1.ZodDefault<z$1.ZodBoolean>;
}, z$1.core.$strip>;
export declare const codeEventsSchema: z$1.ZodObject<{
  copy: z$1.ZodString;
  focus: z$1.ZodBoolean;
  hover: z$1.ZodBoolean;
  lineClick: z$1.ZodNumber;
}, z$1.core.$strip>;
export declare const codeSpec: Spec;
export type CodeProps = z$1.infer<typeof codePropsSchema>;
export type CodeState = z$1.infer<typeof codeStateSchema>;
export type CodeEvents = z$1.infer<typeof codeEventsSchema>;
export declare const CodeComponent: Component$1<Spec>;
export declare const diffLineSchema: z$1.ZodObject<{
  type: z$1.ZodEnum<{
    add: "add";
    context: "context";
    remove: "remove";
  }>;
  content: z$1.ZodDefault<z$1.ZodString>;
  oldLineNumber: z$1.ZodOptional<z$1.ZodNumber>;
  newLineNumber: z$1.ZodOptional<z$1.ZodNumber>;
}, z$1.core.$strip>;
export declare const diffHunkSchema: z$1.ZodObject<{
  header: z$1.ZodDefault<z$1.ZodString>;
  lines: z$1.ZodDefault<z$1.ZodArray<z$1.ZodObject<{
    type: z$1.ZodEnum<{
      add: "add";
      context: "context";
      remove: "remove";
    }>;
    content: z$1.ZodDefault<z$1.ZodString>;
    oldLineNumber: z$1.ZodOptional<z$1.ZodNumber>;
    newLineNumber: z$1.ZodOptional<z$1.ZodNumber>;
  }, z$1.core.$strip>>>;
}, z$1.core.$strip>;
export declare const diffPropsSchema: z$1.ZodObject<{
  hunks: z$1.ZodDefault<z$1.ZodArray<z$1.ZodObject<{
    header: z$1.ZodDefault<z$1.ZodString>;
    lines: z$1.ZodDefault<z$1.ZodArray<z$1.ZodObject<{
      type: z$1.ZodEnum<{
        add: "add";
        context: "context";
        remove: "remove";
      }>;
      content: z$1.ZodDefault<z$1.ZodString>;
      oldLineNumber: z$1.ZodOptional<z$1.ZodNumber>;
      newLineNumber: z$1.ZodOptional<z$1.ZodNumber>;
    }, z$1.core.$strip>>>;
  }, z$1.core.$strip>>>;
  filename: z$1.ZodOptional<z$1.ZodString>;
  language: z$1.ZodDefault<z$1.ZodString>;
  view: z$1.ZodDefault<z$1.ZodEnum<{
    split: "split";
    unified: "unified";
  }>>;
  showLineNumbers: z$1.ZodDefault<z$1.ZodBoolean>;
  wrap: z$1.ZodDefault<z$1.ZodBoolean>;
  collapsed: z$1.ZodDefault<z$1.ZodBoolean>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const diffStateSchema: z$1.ZodObject<{
  expanded: z$1.ZodDefault<z$1.ZodBoolean>;
  focused: z$1.ZodDefault<z$1.ZodBoolean>;
}, z$1.core.$strip>;
export declare const diffEventsSchema: z$1.ZodObject<{
  toggle: z$1.ZodBoolean;
  lineClick: z$1.ZodObject<{
    type: z$1.ZodEnum<{
      add: "add";
      context: "context";
      remove: "remove";
    }>;
    content: z$1.ZodDefault<z$1.ZodString>;
    oldLineNumber: z$1.ZodOptional<z$1.ZodNumber>;
    newLineNumber: z$1.ZodOptional<z$1.ZodNumber>;
  }, z$1.core.$strip>;
  collapseChange: z$1.ZodBoolean;
}, z$1.core.$strip>;
export declare const diffSpec: Spec;
export type DiffLine = z$1.infer<typeof diffLineSchema>;
export type DiffHunk = z$1.infer<typeof diffHunkSchema>;
export type DiffProps = z$1.infer<typeof diffPropsSchema>;
export type DiffState = z$1.infer<typeof diffStateSchema>;
export type DiffEvents = z$1.infer<typeof diffEventsSchema>;
export declare const DiffComponent: Component$1<Spec>;
export declare const fieldPropsSchema: z$1.ZodObject<{
  type: z$1.ZodDefault<z$1.ZodEnum<{
    email: "email";
    number: "number";
    password: "password";
    search: "search";
    select: "select";
    tel: "tel";
    text: "text";
    textarea: "textarea";
    url: "url";
  }>>;
  label: z$1.ZodOptional<z$1.ZodString>;
  placeholder: z$1.ZodOptional<z$1.ZodString>;
  value: z$1.ZodDefault<z$1.ZodString>;
  defaultValue: z$1.ZodOptional<z$1.ZodString>;
  disabled: z$1.ZodDefault<z$1.ZodBoolean>;
  readonly: z$1.ZodDefault<z$1.ZodBoolean>;
  required: z$1.ZodDefault<z$1.ZodBoolean>;
  error: z$1.ZodOptional<z$1.ZodString>;
  hint: z$1.ZodOptional<z$1.ZodString>;
  icon: z$1.ZodOptional<z$1.ZodString>;
  iconPosition: z$1.ZodDefault<z$1.ZodEnum<{
    end: "end";
    start: "start";
  }>>;
  size: z$1.ZodDefault<z$1.ZodEnum<{
    lg: "lg";
    md: "md";
    sm: "sm";
    xs: "xs";
  }>>;
  autocomplete: z$1.ZodOptional<z$1.ZodString>;
  name: z$1.ZodOptional<z$1.ZodString>;
  id: z$1.ZodOptional<z$1.ZodString>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
  ariaDescribedBy: z$1.ZodOptional<z$1.ZodString>;
  min: z$1.ZodOptional<z$1.ZodString>;
  max: z$1.ZodOptional<z$1.ZodString>;
  step: z$1.ZodOptional<z$1.ZodString>;
  pattern: z$1.ZodOptional<z$1.ZodString>;
  maxLength: z$1.ZodOptional<z$1.ZodNumber>;
  minLength: z$1.ZodOptional<z$1.ZodNumber>;
  rows: z$1.ZodDefault<z$1.ZodNumber>;
  cols: z$1.ZodOptional<z$1.ZodNumber>;
  options: z$1.ZodOptional<z$1.ZodArray<z$1.ZodObject<{
    value: z$1.ZodString;
    label: z$1.ZodString;
    disabled: z$1.ZodOptional<z$1.ZodBoolean>;
  }, z$1.core.$strip>>>;
  multiple: z$1.ZodDefault<z$1.ZodBoolean>;
}, z$1.core.$strip>;
export declare const fieldStateSchema: z$1.ZodObject<{
  value: z$1.ZodDefault<z$1.ZodString>;
  focused: z$1.ZodDefault<z$1.ZodBoolean>;
  hovered: z$1.ZodDefault<z$1.ZodBoolean>;
  dirty: z$1.ZodDefault<z$1.ZodBoolean>;
  valid: z$1.ZodDefault<z$1.ZodBoolean>;
}, z$1.core.$strip>;
export declare const fieldEventsSchema: z$1.ZodObject<{
  change: z$1.ZodString;
  input: z$1.ZodString;
  focus: z$1.ZodBoolean;
  blur: z$1.ZodBoolean;
  hover: z$1.ZodBoolean;
  keyDown: z$1.ZodCustom<KeyboardEvent, KeyboardEvent>;
  invalid: z$1.ZodString;
}, z$1.core.$strip>;
export declare const fieldSpec: Spec;
export type FieldProps = z$1.infer<typeof fieldPropsSchema>;
export type FieldState = z$1.infer<typeof fieldStateSchema>;
export type FieldEvents = z$1.infer<typeof fieldEventsSchema>;
export declare const FieldComponent: Component$1<Spec>;
export declare const focusPropsSchema: z$1.ZodObject<{
  scope: z$1.ZodDefault<z$1.ZodEnum<{
    custom: "custom";
    global: "global";
    self: "self";
    workspace: "workspace";
  }>>;
  trap: z$1.ZodDefault<z$1.ZodBoolean>;
  restore: z$1.ZodDefault<z$1.ZodBoolean>;
  autoFocus: z$1.ZodDefault<z$1.ZodBoolean>;
  initialSelector: z$1.ZodOptional<z$1.ZodString>;
  includeFocusables: z$1.ZodDefault<z$1.ZodArray<z$1.ZodString>>;
  excludeFocusables: z$1.ZodDefault<z$1.ZodArray<z$1.ZodString>>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const focusStateSchema: z$1.ZodObject<{
  active: z$1.ZodDefault<z$1.ZodBoolean>;
  trapped: z$1.ZodDefault<z$1.ZodBoolean>;
  focusedElement: z$1.ZodOptional<z$1.ZodString>;
  focusableCount: z$1.ZodDefault<z$1.ZodNumber>;
}, z$1.core.$strip>;
export declare const focusEventsSchema: z$1.ZodObject<{
  focusEnter: z$1.ZodObject<{
    scope: z$1.ZodString;
  }, z$1.core.$strip>;
  focusExit: z$1.ZodObject<{
    scope: z$1.ZodString;
  }, z$1.core.$strip>;
  trap: z$1.ZodBoolean;
  invalidTab: z$1.ZodCustom<KeyboardEvent, KeyboardEvent>;
}, z$1.core.$strip>;
export declare const focusSpec: Spec;
export type FocusProps = z$1.infer<typeof focusPropsSchema>;
export type FocusState = z$1.infer<typeof focusStateSchema>;
export type FocusEvents = z$1.infer<typeof focusEventsSchema>;
export declare const FocusComponent: Component$1<Spec>;
export declare const workspaceNodeSchema: z$1.ZodObject<{
  id: z$1.ZodString;
  label: z$1.ZodOptional<z$1.ZodString>;
  parent: z$1.ZodOptional<z$1.ZodString>;
  kind: z$1.ZodDefault<z$1.ZodEnum<{
    document: "document";
    fragment: "fragment";
    panel: "panel";
    view: "view";
  }>>;
  x: z$1.ZodDefault<z$1.ZodNumber>;
  y: z$1.ZodDefault<z$1.ZodNumber>;
  width: z$1.ZodDefault<z$1.ZodNumber>;
  height: z$1.ZodDefault<z$1.ZodNumber>;
  zIndex: z$1.ZodDefault<z$1.ZodNumber>;
}, z$1.core.$strip>;
export declare const fractalWorkspacePropsSchema: z$1.ZodObject<{
  workspaceId: z$1.ZodDefault<z$1.ZodString>;
  nodes: z$1.ZodDefault<z$1.ZodArray<z$1.ZodObject<{
    id: z$1.ZodString;
    label: z$1.ZodOptional<z$1.ZodString>;
    parent: z$1.ZodOptional<z$1.ZodString>;
    kind: z$1.ZodDefault<z$1.ZodEnum<{
      document: "document";
      fragment: "fragment";
      panel: "panel";
      view: "view";
    }>>;
    x: z$1.ZodDefault<z$1.ZodNumber>;
    y: z$1.ZodDefault<z$1.ZodNumber>;
    width: z$1.ZodDefault<z$1.ZodNumber>;
    height: z$1.ZodDefault<z$1.ZodNumber>;
    zIndex: z$1.ZodDefault<z$1.ZodNumber>;
  }, z$1.core.$strip>>>;
  projection: z$1.ZodDefault<z$1.ZodEnum<{
    "2d": "2d";
    "3d": "3d";
    fractal: "fractal";
  }>>;
  depth: z$1.ZodDefault<z$1.ZodNumber>;
  autosave: z$1.ZodDefault<z$1.ZodBoolean>;
  autosaveDelay: z$1.ZodDefault<z$1.ZodNumber>;
  room: z$1.ZodDefault<z$1.ZodString>;
  collaborative: z$1.ZodDefault<z$1.ZodBoolean>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
  ariaDescribedBy: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const fractalWorkspaceStateSchema: z$1.ZodObject<{
  ready: z$1.ZodDefault<z$1.ZodBoolean>;
  dirty: z$1.ZodDefault<z$1.ZodBoolean>;
  lastSaved: z$1.ZodDefault<z$1.ZodNumber>;
  collaborators: z$1.ZodDefault<z$1.ZodNumber>;
  errors: z$1.ZodDefault<z$1.ZodArray<z$1.ZodString>>;
  viewport: z$1.ZodDefault<z$1.ZodObject<{
    x: z$1.ZodNumber;
    y: z$1.ZodNumber;
    scale: z$1.ZodNumber;
  }, z$1.core.$strip>>;
}, z$1.core.$strip>;
export declare const fractalWorkspaceEventsSchema: z$1.ZodObject<{
  ready: z$1.ZodBoolean;
  save: z$1.ZodObject<{
    workspaceId: z$1.ZodString;
    at: z$1.ZodNumber;
  }, z$1.core.$strip>;
  restore: z$1.ZodObject<{
    workspaceId: z$1.ZodString;
    at: z$1.ZodNumber;
  }, z$1.core.$strip>;
  moveNode: z$1.ZodObject<{
    id: z$1.ZodString;
    x: z$1.ZodNumber;
    y: z$1.ZodNumber;
  }, z$1.core.$strip>;
  viewportChange: z$1.ZodObject<{
    x: z$1.ZodNumber;
    y: z$1.ZodNumber;
    scale: z$1.ZodNumber;
  }, z$1.core.$strip>;
  join: z$1.ZodString;
  leave: z$1.ZodString;
  error: z$1.ZodString;
}, z$1.core.$strip>;
export declare const fractalWorkspaceSpec: Spec;
export type WorkspaceNode = z$1.infer<typeof workspaceNodeSchema>;
export type FractalWorkspaceProps = z$1.infer<typeof fractalWorkspacePropsSchema>;
export type FractalWorkspaceState = z$1.infer<typeof fractalWorkspaceStateSchema>;
export type FractalWorkspaceEvents = z$1.infer<typeof fractalWorkspaceEventsSchema>;
export declare const FractalWorkspaceComponent: Component$1<Spec>;
export declare const glyphPropsSchema: z$1.ZodObject<{
  name: z$1.ZodString;
  size: z$1.ZodDefault<z$1.ZodEnum<{
    "2xl": "2xl";
    lg: "lg";
    md: "md";
    sm: "sm";
    xl: "xl";
    xs: "xs";
  }>>;
  variant: z$1.ZodDefault<z$1.ZodEnum<{
    default: "default";
    duotone: "duotone";
    filled: "filled";
    outlined: "outlined";
  }>>;
  weight: z$1.ZodDefault<z$1.ZodEnum<{
    bold: "bold";
    light: "light";
    medium: "medium";
    regular: "regular";
    semibold: "semibold";
    thin: "thin";
  }>>;
  animated: z$1.ZodDefault<z$1.ZodBoolean>;
  animation: z$1.ZodOptional<z$1.ZodEnum<{
    bounce: "bounce";
    flip: "flip";
    pulse: "pulse";
    shake: "shake";
    spin: "spin";
  }>>;
  color: z$1.ZodDefault<z$1.ZodEnum<{
    destructive: "destructive";
    inherit: "inherit";
    muted: "muted";
    primary: "primary";
    secondary: "secondary";
    success: "success";
    warning: "warning";
  }>>;
  flip: z$1.ZodDefault<z$1.ZodEnum<{
    both: "both";
    horizontal: "horizontal";
    none: "none";
    vertical: "vertical";
  }>>;
  rotate: z$1.ZodDefault<z$1.ZodNumber>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
  ariaHidden: z$1.ZodDefault<z$1.ZodBoolean>;
}, z$1.core.$strip>;
export declare const glyphStateSchema: z$1.ZodObject<{
  animating: z$1.ZodDefault<z$1.ZodBoolean>;
}, z$1.core.$strip>;
export declare const glyphEventsSchema: z$1.ZodObject<{
  animationEnd: z$1.ZodString;
  click: z$1.ZodCustom<MouseEvent, MouseEvent>;
  focus: z$1.ZodBoolean;
  hover: z$1.ZodBoolean;
}, z$1.core.$strip>;
export declare const glyphSpec: Spec;
export type GlyphProps = z$1.infer<typeof glyphPropsSchema>;
export type GlyphState = z$1.infer<typeof glyphStateSchema>;
export type GlyphEvents = z$1.infer<typeof glyphEventsSchema>;
export declare const GlyphComponent: Component$1<Spec>;
export declare const graphPropsSchema: z$1.ZodObject<{
  nodes: z$1.ZodDefault<z$1.ZodArray<z$1.ZodObject<{
    id: z$1.ZodString;
    label: z$1.ZodOptional<z$1.ZodString>;
    x: z$1.ZodOptional<z$1.ZodNumber>;
    y: z$1.ZodOptional<z$1.ZodNumber>;
    z: z$1.ZodOptional<z$1.ZodNumber>;
    size: z$1.ZodOptional<z$1.ZodNumber>;
    color: z$1.ZodOptional<z$1.ZodString>;
    shape: z$1.ZodOptional<z$1.ZodEnum<{
      circle: "circle";
      diamond: "diamond";
      ellipse: "ellipse";
      rect: "rect";
      triangle: "triangle";
    }>>;
    data: z$1.ZodOptional<z$1.ZodRecord<z$1.core.$ZodRecordKey, z$1.core.SomeType>>;
  }, z$1.core.$strip>>>;
  edges: z$1.ZodDefault<z$1.ZodArray<z$1.ZodObject<{
    source: z$1.ZodString;
    target: z$1.ZodString;
    label: z$1.ZodOptional<z$1.ZodString>;
    weight: z$1.ZodOptional<z$1.ZodNumber>;
    directed: z$1.ZodDefault<z$1.ZodBoolean>;
    color: z$1.ZodOptional<z$1.ZodString>;
    style: z$1.ZodDefault<z$1.ZodEnum<{
      dashed: "dashed";
      dotted: "dotted";
      solid: "solid";
    }>>;
    data: z$1.ZodOptional<z$1.ZodRecord<z$1.core.$ZodRecordKey, z$1.core.SomeType>>;
  }, z$1.core.$strip>>>;
  backend: z$1.ZodDefault<z$1.ZodEnum<{
    canvas: "canvas";
    cytoscape: "cytoscape";
    spacegraphjs: "spacegraphjs";
    three: "three";
    webgl: "webgl";
  }>>;
  projection: z$1.ZodDefault<z$1.ZodEnum<{
    "2d": "2d";
    "3d": "3d";
    fractal: "fractal";
  }>>;
  layout: z$1.ZodDefault<z$1.ZodEnum<{
    circular: "circular";
    force: "force";
    grid: "grid";
    hierarchical: "hierarchical";
    preset: "preset";
  }>>;
  physics: z$1.ZodDefault<z$1.ZodBoolean>;
  lod: z$1.ZodDefault<z$1.ZodBoolean>;
  zoomable: z$1.ZodDefault<z$1.ZodBoolean>;
  panable: z$1.ZodDefault<z$1.ZodBoolean>;
  selectable: z$1.ZodDefault<z$1.ZodBoolean>;
  multiSelect: z$1.ZodDefault<z$1.ZodBoolean>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
  ariaDescribedBy: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const graphStateSchema: z$1.ZodObject<{
  viewport: z$1.ZodObject<{
    x: z$1.ZodDefault<z$1.ZodNumber>;
    y: z$1.ZodDefault<z$1.ZodNumber>;
    scale: z$1.ZodDefault<z$1.ZodNumber>;
  }, z$1.core.$strip>;
  selectedNodes: z$1.ZodDefault<z$1.ZodArray<z$1.ZodString>>;
  selectedEdges: z$1.ZodDefault<z$1.ZodArray<z$1.ZodString>>;
  hoveredNode: z$1.ZodOptional<z$1.ZodString>;
  hoveredEdge: z$1.ZodOptional<z$1.ZodString>;
  layoutRunning: z$1.ZodDefault<z$1.ZodBoolean>;
}, z$1.core.$strip>;
export declare const graphEventsSchema: z$1.ZodObject<{
  nodeClick: z$1.ZodString;
  edgeClick: z$1.ZodString;
  nodeHover: z$1.ZodNullable<z$1.ZodString>;
  edgeHover: z$1.ZodNullable<z$1.ZodString>;
  selectionChange: z$1.ZodObject<{
    nodes: z$1.ZodArray<z$1.ZodString>;
    edges: z$1.ZodArray<z$1.ZodString>;
  }, z$1.core.$strip>;
  viewportChange: z$1.ZodObject<{
    x: z$1.ZodNumber;
    y: z$1.ZodNumber;
    scale: z$1.ZodNumber;
  }, z$1.core.$strip>;
  layoutComplete: z$1.ZodVoid;
  focus: z$1.ZodBoolean;
  keyDown: z$1.ZodCustom<KeyboardEvent, KeyboardEvent>;
}, z$1.core.$strip>;
export declare const graphSpec: Spec;
export type GraphProps = z$1.infer<typeof graphPropsSchema>;
export type GraphState = z$1.infer<typeof graphStateSchema>;
export type GraphEvents = z$1.infer<typeof graphEventsSchema>;
export declare const GraphComponent: Component$1<Spec>;
export declare const hudMetricSchema: z$1.ZodObject<{
  key: z$1.ZodString;
  label: z$1.ZodString;
  value: z$1.ZodDefault<z$1.ZodNumber>;
  unit: z$1.ZodDefault<z$1.ZodString>;
  max: z$1.ZodOptional<z$1.ZodNumber>;
  status: z$1.ZodDefault<z$1.ZodEnum<{
    critical: "critical";
    ok: "ok";
    warn: "warn";
  }>>;
}, z$1.core.$strip>;
export declare const hudPropsSchema: z$1.ZodObject<{
  metrics: z$1.ZodDefault<z$1.ZodArray<z$1.ZodObject<{
    key: z$1.ZodString;
    label: z$1.ZodString;
    value: z$1.ZodDefault<z$1.ZodNumber>;
    unit: z$1.ZodDefault<z$1.ZodString>;
    max: z$1.ZodOptional<z$1.ZodNumber>;
    status: z$1.ZodDefault<z$1.ZodEnum<{
      critical: "critical";
      ok: "ok";
      warn: "warn";
    }>>;
  }, z$1.core.$strip>>>;
  position: z$1.ZodDefault<z$1.ZodEnum<{
    "bottom-left": "bottom-left";
    "bottom-right": "bottom-right";
    "top-left": "top-left";
    "top-right": "top-right";
  }>>;
  refreshInterval: z$1.ZodDefault<z$1.ZodNumber>;
  visible: z$1.ZodDefault<z$1.ZodBoolean>;
  compact: z$1.ZodDefault<z$1.ZodBoolean>;
  opacity: z$1.ZodDefault<z$1.ZodNumber>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
  ariaDescribedBy: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const hudStateSchema: z$1.ZodObject<{
  updatedAt: z$1.ZodDefault<z$1.ZodNumber>;
  sampled: z$1.ZodDefault<z$1.ZodNumber>;
  visible: z$1.ZodDefault<z$1.ZodBoolean>;
  status: z$1.ZodDefault<z$1.ZodEnum<{
    critical: "critical";
    ok: "ok";
    warn: "warn";
  }>>;
  dropped: z$1.ZodDefault<z$1.ZodNumber>;
}, z$1.core.$strip>;
export declare const hudEventsSchema: z$1.ZodObject<{
  sample: z$1.ZodObject<{
    metrics: z$1.ZodArray<z$1.ZodObject<{
      key: z$1.ZodString;
      label: z$1.ZodString;
      value: z$1.ZodDefault<z$1.ZodNumber>;
      unit: z$1.ZodDefault<z$1.ZodString>;
      max: z$1.ZodOptional<z$1.ZodNumber>;
      status: z$1.ZodDefault<z$1.ZodEnum<{
        critical: "critical";
        ok: "ok";
        warn: "warn";
      }>>;
    }, z$1.core.$strip>>;
    at: z$1.ZodNumber;
  }, z$1.core.$strip>;
  refresh: z$1.ZodBoolean;
  visibilityChange: z$1.ZodBoolean;
  threshold: z$1.ZodObject<{
    key: z$1.ZodString;
    status: z$1.ZodEnum<{
      critical: "critical";
      ok: "ok";
      warn: "warn";
    }>;
  }, z$1.core.$strip>;
}, z$1.core.$strip>;
export declare const hudSpec: Spec;
export type HudMetric = z$1.infer<typeof hudMetricSchema>;
export type HudProps = z$1.infer<typeof hudPropsSchema>;
export type HudState = z$1.infer<typeof hudStateSchema>;
export type HudEvents = z$1.infer<typeof hudEventsSchema>;
export declare const HudComponent: Component$1<Spec>;
export declare const lensPropsSchema: z$1.ZodObject<{
  data: z$1.ZodDefault<z$1.ZodUnknown>;
  schema: z$1.ZodOptional<z$1.ZodAny>;
  view: z$1.ZodDefault<z$1.ZodEnum<{
    cards: "cards";
    grid: "grid";
    list: "list";
    masonry: "masonry";
    table: "table";
  }>>;
  paginated: z$1.ZodDefault<z$1.ZodBoolean>;
  pageSize: z$1.ZodDefault<z$1.ZodNumber>;
  sortable: z$1.ZodDefault<z$1.ZodBoolean>;
  filterable: z$1.ZodDefault<z$1.ZodBoolean>;
  selectable: z$1.ZodDefault<z$1.ZodBoolean>;
  multiSelect: z$1.ZodDefault<z$1.ZodBoolean>;
  groupBy: z$1.ZodOptional<z$1.ZodString>;
  layout: z$1.ZodOptional<z$1.ZodObject<{
    columns: z$1.ZodDefault<z$1.ZodNumber>;
    gap: z$1.ZodDefault<z$1.ZodString>;
    responsive: z$1.ZodDefault<z$1.ZodBoolean>;
  }, z$1.core.$strip>>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
  ariaDescribedBy: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const lensStateSchema: z$1.ZodObject<{
  filteredData: z$1.ZodDefault<z$1.ZodUnknown>;
  sortedData: z$1.ZodDefault<z$1.ZodUnknown>;
  paginatedData: z$1.ZodDefault<z$1.ZodUnknown>;
  currentPage: z$1.ZodDefault<z$1.ZodNumber>;
  sortKey: z$1.ZodOptional<z$1.ZodString>;
  sortDirection: z$1.ZodDefault<z$1.ZodEnum<{
    asc: "asc";
    desc: "desc";
  }>>;
  filters: z$1.ZodDefault<z$1.ZodRecord<z$1.core.$ZodRecordKey, z$1.core.SomeType>>;
  selectedItems: z$1.ZodDefault<z$1.ZodArray<z$1.ZodUnknown>>;
  focusedIndex: z$1.ZodDefault<z$1.ZodNumber>;
}, z$1.core.$strip>;
export declare const lensEventsSchema: z$1.ZodObject<{
  dataChange: z$1.ZodUnknown;
  pageChange: z$1.ZodNumber;
  sortChange: z$1.ZodObject<{
    key: z$1.ZodString;
    direction: z$1.ZodEnum<{
      asc: "asc";
      desc: "desc";
    }>;
  }, z$1.core.$strip>;
  filterChange: z$1.ZodRecord<z$1.core.$ZodRecordKey, z$1.core.SomeType>;
  selectionChange: z$1.ZodArray<z$1.ZodUnknown>;
  itemClick: z$1.ZodUnknown;
  focus: z$1.ZodBoolean;
  keyDown: z$1.ZodCustom<KeyboardEvent, KeyboardEvent>;
}, z$1.core.$strip>;
export declare const lensSpec: Spec;
export type LensProps = z$1.infer<typeof lensPropsSchema>;
export type LensState = z$1.infer<typeof lensStateSchema>;
export type LensEvents = z$1.infer<typeof lensEventsSchema>;
export declare const LensComponent: Component$1<Spec>;
export declare const loaderPropsSchema: z$1.ZodObject<{
  variant: z$1.ZodDefault<z$1.ZodEnum<{
    bar: "bar";
    dots: "dots";
    pulse: "pulse";
    skeleton: "skeleton";
    spinner: "spinner";
  }>>;
  size: z$1.ZodDefault<z$1.ZodEnum<{
    lg: "lg";
    md: "md";
    sm: "sm";
    xl: "xl";
    xs: "xs";
  }>>;
  color: z$1.ZodDefault<z$1.ZodEnum<{
    inherit: "inherit";
    neutral: "neutral";
    primary: "primary";
    secondary: "secondary";
  }>>;
  label: z$1.ZodOptional<z$1.ZodString>;
  inline: z$1.ZodDefault<z$1.ZodBoolean>;
  overlay: z$1.ZodDefault<z$1.ZodBoolean>;
  progress: z$1.ZodOptional<z$1.ZodNumber>;
  indeterminate: z$1.ZodDefault<z$1.ZodBoolean>;
  speed: z$1.ZodDefault<z$1.ZodNumber>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
  ariaLive: z$1.ZodDefault<z$1.ZodEnum<{
    assertive: "assertive";
    off: "off";
    polite: "polite";
  }>>;
}, z$1.core.$strip>;
export declare const loaderStateSchema: z$1.ZodObject<{
  visible: z$1.ZodDefault<z$1.ZodBoolean>;
  progress: z$1.ZodOptional<z$1.ZodNumber>;
}, z$1.core.$strip>;
export declare const loaderEventsSchema: z$1.ZodObject<{
  complete: z$1.ZodVoid;
  cancel: z$1.ZodVoid;
}, z$1.core.$strip>;
export declare const loaderSpec: Spec;
export type LoaderProps = z$1.infer<typeof loaderPropsSchema>;
export type LoaderState = z$1.infer<typeof loaderStateSchema>;
export type LoaderEvents = z$1.infer<typeof loaderEventsSchema>;
export declare const LoaderComponent: Component$1<Spec>;
export declare const microChartPropsSchema: z$1.ZodObject<{
  data: z$1.ZodDefault<z$1.ZodArray<z$1.ZodNumber>>;
  type: z$1.ZodDefault<z$1.ZodEnum<{
    area: "area";
    bar: "bar";
    line: "line";
  }>>;
  width: z$1.ZodDefault<z$1.ZodNumber>;
  height: z$1.ZodDefault<z$1.ZodNumber>;
  min: z$1.ZodOptional<z$1.ZodNumber>;
  max: z$1.ZodOptional<z$1.ZodNumber>;
  variant: z$1.ZodDefault<z$1.ZodEnum<{
    auto: "auto";
    negative: "negative";
    neutral: "neutral";
    positive: "positive";
  }>>;
  showTrend: z$1.ZodDefault<z$1.ZodBoolean>;
  showLast: z$1.ZodDefault<z$1.ZodBoolean>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const microChartStateSchema: z$1.ZodObject<{
  hoveredIndex: z$1.ZodDefault<z$1.ZodNumber>;
}, z$1.core.$strip>;
export declare const microChartEventsSchema: z$1.ZodObject<{
  pointHover: z$1.ZodNullable<z$1.ZodNumber>;
  click: z$1.ZodCustom<MouseEvent, MouseEvent>;
}, z$1.core.$strip>;
export declare const microChartSpec: Spec;
export type MicroChartProps = z$1.infer<typeof microChartPropsSchema>;
export type MicroChartState = z$1.infer<typeof microChartStateSchema>;
export type MicroChartEvents = z$1.infer<typeof microChartEventsSchema>;
export declare const MicroChartComponent: Component$1<Spec>;
export declare const notebookCellSchema: z$1.ZodObject<{
  id: z$1.ZodString;
  kind: z$1.ZodDefault<z$1.ZodEnum<{
    code: "code";
    markdown: "markdown";
    output: "output";
  }>>;
  source: z$1.ZodDefault<z$1.ZodString>;
  output: z$1.ZodDefault<z$1.ZodString>;
  status: z$1.ZodDefault<z$1.ZodEnum<{
    done: "done";
    error: "error";
    idle: "idle";
    queued: "queued";
    running: "running";
  }>>;
  executionCount: z$1.ZodOptional<z$1.ZodNumber>;
}, z$1.core.$strip>;
export declare const notebookPropsSchema: z$1.ZodObject<{
  cells: z$1.ZodDefault<z$1.ZodArray<z$1.ZodObject<{
    id: z$1.ZodString;
    kind: z$1.ZodDefault<z$1.ZodEnum<{
      code: "code";
      markdown: "markdown";
      output: "output";
    }>>;
    source: z$1.ZodDefault<z$1.ZodString>;
    output: z$1.ZodDefault<z$1.ZodString>;
    status: z$1.ZodDefault<z$1.ZodEnum<{
      done: "done";
      error: "error";
      idle: "idle";
      queued: "queued";
      running: "running";
    }>>;
    executionCount: z$1.ZodOptional<z$1.ZodNumber>;
  }, z$1.core.$strip>>>;
  kernel: z$1.ZodDefault<z$1.ZodEnum<{
    javascript: "javascript";
    none: "none";
    python: "python";
    typescript: "typescript";
  }>>;
  executionMode: z$1.ZodDefault<z$1.ZodEnum<{
    auto: "auto";
    manual: "manual";
    "on-save": "on-save";
  }>>;
  readOnly: z$1.ZodDefault<z$1.ZodBoolean>;
  collaborative: z$1.ZodDefault<z$1.ZodBoolean>;
  room: z$1.ZodDefault<z$1.ZodString>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
  ariaDescribedBy: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const notebookStateSchema: z$1.ZodObject<{
  running: z$1.ZodDefault<z$1.ZodBoolean>;
  activeCell: z$1.ZodOptional<z$1.ZodString>;
  executionCount: z$1.ZodDefault<z$1.ZodNumber>;
  collaborators: z$1.ZodDefault<z$1.ZodNumber>;
  dirty: z$1.ZodDefault<z$1.ZodBoolean>;
  error: z$1.ZodDefault<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const notebookEventsSchema: z$1.ZodObject<{
  execute: z$1.ZodObject<{
    id: z$1.ZodString;
    source: z$1.ZodString;
  }, z$1.core.$strip>;
  change: z$1.ZodObject<{
    id: z$1.ZodString;
    source: z$1.ZodString;
  }, z$1.core.$strip>;
  add: z$1.ZodObject<{
    kind: z$1.ZodEnum<{
      code: "code";
      markdown: "markdown";
      output: "output";
    }>;
    after: z$1.ZodOptional<z$1.ZodString>;
  }, z$1.core.$strip>;
  remove: z$1.ZodString;
  move: z$1.ZodObject<{
    id: z$1.ZodString;
    index: z$1.ZodNumber;
  }, z$1.core.$strip>;
  focus: z$1.ZodString;
  runAll: z$1.ZodBoolean;
  interrupt: z$1.ZodBoolean;
  join: z$1.ZodString;
  leave: z$1.ZodString;
}, z$1.core.$strip>;
export declare const notebookSpec: Spec;
export type NotebookCell = z$1.infer<typeof notebookCellSchema>;
export type NotebookProps = z$1.infer<typeof notebookPropsSchema>;
export type NotebookState = z$1.infer<typeof notebookStateSchema>;
export type NotebookEvents = z$1.infer<typeof notebookEventsSchema>;
export declare const NotebookComponent: Component$1<Spec>;
export declare const placeholderPropsSchema: z$1.ZodObject<{
  variant: z$1.ZodDefault<z$1.ZodEnum<{
    card: "card";
    chart: "chart";
    code: "code";
    custom: "custom";
    image: "image";
    list: "list";
    table: "table";
    text: "text";
  }>>;
  lines: z$1.ZodDefault<z$1.ZodNumber>;
  lineHeight: z$1.ZodDefault<z$1.ZodEnum<{
    lg: "lg";
    md: "md";
    sm: "sm";
  }>>;
  showAnimation: z$1.ZodDefault<z$1.ZodBoolean>;
  animation: z$1.ZodDefault<z$1.ZodEnum<{
    none: "none";
    pulse: "pulse";
    shimmer: "shimmer";
    wave: "wave";
  }>>;
  title: z$1.ZodOptional<z$1.ZodString>;
  description: z$1.ZodOptional<z$1.ZodString>;
  action: z$1.ZodOptional<z$1.ZodObject<{
    label: z$1.ZodString;
    variant: z$1.ZodDefault<z$1.ZodEnum<{
      ghost: "ghost";
      primary: "primary";
      secondary: "secondary";
    }>>;
  }, z$1.core.$strip>>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
  ariaDescribedBy: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const placeholderStateSchema: z$1.ZodObject<{
  animating: z$1.ZodDefault<z$1.ZodBoolean>;
}, z$1.core.$strip>;
export declare const placeholderEventsSchema: z$1.ZodObject<{
  action: z$1.ZodVoid;
  focus: z$1.ZodBoolean;
  hover: z$1.ZodBoolean;
}, z$1.core.$strip>;
export declare const placeholderSpec: Spec;
export type PlaceholderProps = z$1.infer<typeof placeholderPropsSchema>;
export type PlaceholderState = z$1.infer<typeof placeholderStateSchema>;
export type PlaceholderEvents = z$1.infer<typeof placeholderEventsSchema>;
export declare const PlaceholderComponent: Component$1<Spec>;
export declare const popoverPropsSchema: z$1.ZodObject<{
  open: z$1.ZodDefault<z$1.ZodBoolean>;
  trigger: z$1.ZodDefault<z$1.ZodEnum<{
    click: "click";
    focus: "focus";
    hover: "hover";
    manual: "manual";
  }>>;
  placement: z$1.ZodDefault<z$1.ZodEnum<{
    bottom: "bottom";
    "bottom-end": "bottom-end";
    "bottom-start": "bottom-start";
    left: "left";
    "left-end": "left-end";
    "left-start": "left-start";
    right: "right";
    "right-end": "right-end";
    "right-start": "right-start";
    top: "top";
    "top-end": "top-end";
    "top-start": "top-start";
  }>>;
  offset: z$1.ZodDefault<z$1.ZodNumber>;
  flip: z$1.ZodDefault<z$1.ZodBoolean>;
  shift: z$1.ZodDefault<z$1.ZodBoolean>;
  arrow: z$1.ZodDefault<z$1.ZodBoolean>;
  arrowSize: z$1.ZodDefault<z$1.ZodNumber>;
  closeOnClickOutside: z$1.ZodDefault<z$1.ZodBoolean>;
  closeOnEscape: z$1.ZodDefault<z$1.ZodBoolean>;
  modal: z$1.ZodDefault<z$1.ZodBoolean>;
  disabled: z$1.ZodDefault<z$1.ZodBoolean>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
  ariaDescribedBy: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const popoverStateSchema: z$1.ZodObject<{
  open: z$1.ZodDefault<z$1.ZodBoolean>;
  focused: z$1.ZodDefault<z$1.ZodBoolean>;
  hovered: z$1.ZodDefault<z$1.ZodBoolean>;
}, z$1.core.$strip>;
export declare const popoverEventsSchema: z$1.ZodObject<{
  openChange: z$1.ZodBoolean;
  close: z$1.ZodVoid;
  focus: z$1.ZodBoolean;
  hover: z$1.ZodBoolean;
  keyDown: z$1.ZodCustom<KeyboardEvent, KeyboardEvent>;
}, z$1.core.$strip>;
export declare const popoverSpec: Spec;
export type PopoverProps = z$1.infer<typeof popoverPropsSchema>;
export type PopoverState = z$1.infer<typeof popoverStateSchema>;
export type PopoverEvents = z$1.infer<typeof popoverEventsSchema>;
export declare const PopoverComponent: Component$1<Spec>;
export declare const separatorPropsSchema: z$1.ZodObject<{
  orientation: z$1.ZodDefault<z$1.ZodEnum<{
    horizontal: "horizontal";
    vertical: "vertical";
  }>>;
  variant: z$1.ZodDefault<z$1.ZodEnum<{
    dashed: "dashed";
    dotted: "dotted";
    gradient: "gradient";
    solid: "solid";
    spaced: "spaced";
  }>>;
  thickness: z$1.ZodDefault<z$1.ZodEnum<{
    hairline: "hairline";
    medium: "medium";
    thick: "thick";
    thin: "thin";
  }>>;
  length: z$1.ZodDefault<z$1.ZodEnum<{
    content: "content";
    full: "full";
    half: "half";
    quarter: "quarter";
  }>>;
  decorative: z$1.ZodDefault<z$1.ZodBoolean>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
  ariaOrientation: z$1.ZodOptional<z$1.ZodEnum<{
    horizontal: "horizontal";
    vertical: "vertical";
  }>>;
}, z$1.core.$strip>;
export declare const separatorStateSchema: z$1.ZodObject<{
  focused: z$1.ZodDefault<z$1.ZodBoolean>;
}, z$1.core.$strip>;
export declare const separatorEventsSchema: z$1.ZodObject<{
  focus: z$1.ZodBoolean;
  keyDown: z$1.ZodCustom<KeyboardEvent, KeyboardEvent>;
}, z$1.core.$strip>;
export declare const separatorSpec: Spec;
export type SeparatorProps = z$1.infer<typeof separatorPropsSchema>;
export type SeparatorState = z$1.infer<typeof separatorStateSchema>;
export type SeparatorEvents = z$1.infer<typeof separatorEventsSchema>;
export declare const SeparatorComponent: Component$1<Spec>;
export declare const surfacePropsSchema: z$1.ZodObject<{
  kind: z$1.ZodDefault<z$1.ZodEnum<{
    card: "card";
    drawer: "drawer";
    footer: "footer";
    header: "header";
    modal: "modal";
    overlay: "overlay";
    panel: "panel";
    sidebar: "sidebar";
  }>>;
  variant: z$1.ZodDefault<z$1.ZodEnum<{
    default: "default";
    elevated: "elevated";
    filled: "filled";
    ghost: "ghost";
    outlined: "outlined";
  }>>;
  padding: z$1.ZodDefault<z$1.ZodEnum<{
    lg: "lg";
    md: "md";
    none: "none";
    sm: "sm";
    xl: "xl";
    xs: "xs";
  }>>;
  collapsible: z$1.ZodDefault<z$1.ZodBoolean>;
  collapsed: z$1.ZodDefault<z$1.ZodBoolean>;
  docked: z$1.ZodOptional<z$1.ZodEnum<{
    bottom: "bottom";
    left: "left";
    right: "right";
    top: "top";
  }>>;
  resizable: z$1.ZodDefault<z$1.ZodBoolean>;
  scrollable: z$1.ZodDefault<z$1.ZodBoolean>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
  ariaDescribedBy: z$1.ZodOptional<z$1.ZodString>;
  role: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const surfaceStateSchema: z$1.ZodObject<{
  collapsed: z$1.ZodDefault<z$1.ZodBoolean>;
  focused: z$1.ZodDefault<z$1.ZodBoolean>;
  hovered: z$1.ZodDefault<z$1.ZodBoolean>;
  size: z$1.ZodOptional<z$1.ZodNumber>;
}, z$1.core.$strip>;
export declare const surfaceEventsSchema: z$1.ZodObject<{
  collapseChange: z$1.ZodBoolean;
  resize: z$1.ZodNumber;
  focus: z$1.ZodBoolean;
  hover: z$1.ZodBoolean;
  keyDown: z$1.ZodCustom<KeyboardEvent, KeyboardEvent>;
}, z$1.core.$strip>;
export declare const surfaceSpec: Spec;
export type SurfaceProps = z$1.infer<typeof surfacePropsSchema>;
export type SurfaceState = z$1.infer<typeof surfaceStateSchema>;
export type SurfaceEvents = z$1.infer<typeof surfaceEventsSchema>;
export declare const SurfaceComponent: Component$1<Spec>;
export declare const surfaceOverlayPropsSchema: z$1.ZodObject<{
  side: z$1.ZodDefault<z$1.ZodEnum<{
    bottom: "bottom";
    left: "left";
    right: "right";
    top: "top";
  }>>;
  size: z$1.ZodDefault<z$1.ZodString>;
  offset: z$1.ZodDefault<z$1.ZodString>;
  modal: z$1.ZodDefault<z$1.ZodBoolean>;
  dismissible: z$1.ZodDefault<z$1.ZodBoolean>;
  backdrop: z$1.ZodDefault<z$1.ZodBoolean>;
  persistKey: z$1.ZodDefault<z$1.ZodString>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
  ariaDescribedBy: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const surfaceOverlayStateSchema: z$1.ZodObject<{
  open: z$1.ZodDefault<z$1.ZodBoolean>;
  restoring: z$1.ZodDefault<z$1.ZodBoolean>;
  width: z$1.ZodDefault<z$1.ZodNumber>;
  height: z$1.ZodDefault<z$1.ZodNumber>;
  zIndex: z$1.ZodDefault<z$1.ZodNumber>;
}, z$1.core.$strip>;
export declare const surfaceOverlayEventsSchema: z$1.ZodObject<{
  open: z$1.ZodBoolean;
  close: z$1.ZodString;
  backdropClick: z$1.ZodBoolean;
  escape: z$1.ZodBoolean;
  restore: z$1.ZodBoolean;
  resize: z$1.ZodObject<{
    width: z$1.ZodNumber;
    height: z$1.ZodNumber;
  }, z$1.core.$strip>;
}, z$1.core.$strip>;
export declare const surfaceOverlaySpec: Spec;
export type SurfaceOverlayProps = z$1.infer<typeof surfaceOverlayPropsSchema>;
export type SurfaceOverlayState = z$1.infer<typeof surfaceOverlayStateSchema>;
export type SurfaceOverlayEvents = z$1.infer<typeof surfaceOverlayEventsSchema>;
export declare const SurfaceOverlayComponent: Component$1<Spec>;
export declare const textPropsSchema: z$1.ZodObject<{
  as: z$1.ZodDefault<z$1.ZodEnum<{
    div: "div";
    em: "em";
    h1: "h1";
    h2: "h2";
    h3: "h3";
    h4: "h4";
    h5: "h5";
    h6: "h6";
    label: "label";
    p: "p";
    small: "small";
    span: "span";
    strong: "strong";
  }>>;
  variant: z$1.ZodDefault<z$1.ZodEnum<{
    body: "body";
    caption: "caption";
    code: "code";
    heading: "heading";
    lead: "lead";
    muted: "muted";
  }>>;
  size: z$1.ZodDefault<z$1.ZodEnum<{
    "2xl": "2xl";
    "3xl": "3xl";
    "4xl": "4xl";
    lg: "lg";
    md: "md";
    sm: "sm";
    xl: "xl";
    xs: "xs";
  }>>;
  weight: z$1.ZodDefault<z$1.ZodEnum<{
    bold: "bold";
    medium: "medium";
    normal: "normal";
    semibold: "semibold";
  }>>;
  align: z$1.ZodDefault<z$1.ZodEnum<{
    center: "center";
    end: "end";
    justify: "justify";
    start: "start";
  }>>;
  truncate: z$1.ZodDefault<z$1.ZodBoolean>;
  clamp: z$1.ZodOptional<z$1.ZodNumber>;
  content: z$1.ZodDefault<z$1.ZodString>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
  ariaLive: z$1.ZodOptional<z$1.ZodEnum<{
    assertive: "assertive";
    off: "off";
    polite: "polite";
  }>>;
  ariaHidden: z$1.ZodDefault<z$1.ZodBoolean>;
}, z$1.core.$strip>;
export declare const textStateSchema: z$1.ZodObject<{
  focused: z$1.ZodDefault<z$1.ZodBoolean>;
  hovered: z$1.ZodDefault<z$1.ZodBoolean>;
}, z$1.core.$strip>;
export declare const textEventsSchema: z$1.ZodObject<{
  focus: z$1.ZodBoolean;
  hover: z$1.ZodBoolean;
  click: z$1.ZodCustom<MouseEvent, MouseEvent>;
}, z$1.core.$strip>;
export declare const textSpec: Spec;
export type TextProps = z$1.infer<typeof textPropsSchema>;
export type TextState = z$1.infer<typeof textStateSchema>;
export type TextEvents = z$1.infer<typeof textEventsSchema>;
export declare const TextComponent: Component$1<Spec>;
export declare const tokenPropsSchema: z$1.ZodObject<{
  category: z$1.ZodDefault<z$1.ZodEnum<{
    color: "color";
    mixed: "mixed";
    radius: "radius";
    shadow: "shadow";
    spacing: "spacing";
    transition: "transition";
    typography: "typography";
    "z-index": "z-index";
  }>>;
  name: z$1.ZodDefault<z$1.ZodString>;
  value: z$1.ZodDefault<z$1.ZodString>;
  prefix: z$1.ZodDefault<z$1.ZodString>;
  format: z$1.ZodDefault<z$1.ZodEnum<{
    "css-var": "css-var";
    json: "json";
    raw: "raw";
    scss: "scss";
    tailwind: "tailwind";
  }>>;
  variant: z$1.ZodDefault<z$1.ZodEnum<{
    block: "block";
    chip: "chip";
    inline: "inline";
    list: "list";
  }>>;
  copyable: z$1.ZodDefault<z$1.ZodBoolean>;
  showValue: z$1.ZodDefault<z$1.ZodBoolean>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const tokenStateSchema: z$1.ZodObject<{
  copied: z$1.ZodDefault<z$1.ZodBoolean>;
  focused: z$1.ZodDefault<z$1.ZodBoolean>;
  hovered: z$1.ZodDefault<z$1.ZodBoolean>;
}, z$1.core.$strip>;
export declare const tokenEventsSchema: z$1.ZodObject<{
  copy: z$1.ZodString;
  focus: z$1.ZodBoolean;
  hover: z$1.ZodBoolean;
  click: z$1.ZodCustom<MouseEvent, MouseEvent>;
}, z$1.core.$strip>;
export declare const tokenSpec: Spec;
export type TokenProps = z$1.infer<typeof tokenPropsSchema>;
export type TokenState = z$1.infer<typeof tokenStateSchema>;
export type TokenEvents = z$1.infer<typeof tokenEventsSchema>;
export declare const TokenComponent: Component$1<Spec>;
export interface TreeNodeData {
  id: string;
  label?: string;
  icon?: string;
  children?: TreeNodeData[];
  disabled?: boolean;
  expanded?: boolean;
  selected?: boolean;
  data?: Record<string, unknown>;
}
export declare const treeNodeSchema: z$1.ZodType<TreeNodeData>;
export declare const treePropsSchema: z$1.ZodObject<{
  nodes: z$1.ZodDefault<z$1.ZodArray<z$1.ZodType<TreeNodeData, unknown, z$1.core.$ZodTypeInternals<TreeNodeData, unknown>>>>;
  selectedIds: z$1.ZodDefault<z$1.ZodArray<z$1.ZodString>>;
  expandedIds: z$1.ZodDefault<z$1.ZodArray<z$1.ZodString>>;
  multiSelect: z$1.ZodDefault<z$1.ZodBoolean>;
  showGuides: z$1.ZodDefault<z$1.ZodBoolean>;
  indentSize: z$1.ZodDefault<z$1.ZodNumber>;
  ariaLabel: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const treeStateSchema: z$1.ZodObject<{
  focusedId: z$1.ZodOptional<z$1.ZodString>;
  hoveredId: z$1.ZodOptional<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const treeEventsSchema: z$1.ZodObject<{
  select: z$1.ZodObject<{
    id: z$1.ZodString;
    selected: z$1.ZodBoolean;
  }, z$1.core.$strip>;
  expand: z$1.ZodObject<{
    id: z$1.ZodString;
    expanded: z$1.ZodBoolean;
  }, z$1.core.$strip>;
  toggle: z$1.ZodString;
  focus: z$1.ZodString;
  hover: z$1.ZodNullable<z$1.ZodString>;
}, z$1.core.$strip>;
export declare const treeSpec: Spec;
export type TreeNode = z$1.infer<typeof treeNodeSchema>;
export type TreeProps = z$1.infer<typeof treePropsSchema>;
export type TreeState = z$1.infer<typeof treeStateSchema>;
export type TreeEvents = z$1.infer<typeof treeEventsSchema>;
export declare const TreeComponent: Component$1<Spec>;
export interface PluginContext {
  readonly registry: PluginRegistry;
  readonly context: ContextMap;
}
export interface PluginRegistry {
  register(plugin: Plugin): void;
  unregister(pluginId: string): void;
  get(pluginId: string): Plugin | undefined;
  getAll(): Plugin[];
}
export interface Plugin<TCaps extends CapabilitySet = CapabilitySet> {
  readonly id: string;
  readonly version: string;
  readonly capabilities: Partial<TCaps>;
  readonly provides: Record<string, unknown>;
  readonly requires: Record<string, unknown>;
  onLoad?(ctx: PluginContext): void | Promise<void>;
  onUnload?(ctx: PluginContext): void | Promise<void>;
  onCapabilityInit?(capability: Capability, config: unknown): unknown;
  onCapabilityDestroy?(capability: Capability): void;
}
export declare function createPlugin<TCaps extends CapabilitySet = CapabilitySet>(config: {
  id: string;
  version: string;
  capabilities?: Partial<TCaps>;
  provides?: Record<string, unknown>;
  requires?: Record<string, unknown>;
  onLoad?(ctx: PluginContext): void | Promise<void>;
  onUnload?(ctx: PluginContext): void | Promise<void>;
  onCapabilityInit?(capability: Capability, config: unknown): unknown;
  onCapabilityDestroy?(capability: Capability): void;
}): Plugin<TCaps>;
export declare class PluginManager {
  private plugins;
  private context;
  private loadOrder;
  constructor(context: ContextMap);
  register(plugin: Plugin): void;
  unregister(pluginId: string): void;
  get(pluginId: string): Plugin | undefined;
  getAll(): Plugin[];
  loadAll(): Promise<void>;
  unloadAll(): Promise<void>;
  applyToCapabilities<TCaps extends CapabilitySet>(capabilities: TCaps): TCaps;
  private validateDependencies;
}
export interface PresetConfig {
  readonly name: string;
  readonly description: string;
  readonly version: string;
  readonly capabilities?: Record<string, CapabilityConfig>;
  readonly components: Record<string, PresetComponentConfig>;
  readonly plugins: string[];
}
export interface CapabilityConfig {
  [key: string]: unknown;
}
export interface PresetComponentConfig {
  readonly component: string;
  readonly capabilities?: Record<string, CapabilityConfig>;
  readonly props?: Record<string, unknown>;
  readonly children?: Record<string, PresetComponentConfig>;
}
export interface PresetRendererConfig {
  readonly preset: PresetConfig;
  readonly registry: PresetRegistry;
  readonly context: ContextMap;
}
export interface PresetRegistry {
  readonly components: Map<string, Component>;
  readonly capabilities: Map<string, Capability$1>;
  readonly plugins: Map<string, Plugin>;
  getComponent(name: string): Component | undefined;
  getCapability(name: string): Capability$1 | undefined;
  getPlugin(name: string): Plugin | undefined;
}
export interface HydratedComponent {
  readonly component: Component;
  readonly config: PresetComponentConfig;
  readonly resolvedCapabilities: CapabilitySet;
  readonly resolvedProps: Record<string, unknown>;
  readonly children: HydratedComponent[];
}
export declare function createPreset(config: PresetConfig): PresetConfig;
export declare function mergePresets(base: PresetConfig, override: Partial<PresetConfig>): PresetConfig;
export declare function validatePreset(preset: PresetConfig, registry: PresetRegistry): ValidationResult;
export interface ValidationResult {
  readonly valid: boolean;
  readonly errors: string[];
  readonly warnings: string[];
}
export declare class PresetRenderer {
  private registry;
  private context;
  constructor(config: PresetRendererConfig);
  hydrate(preset: PresetConfig): HydratedComponent[];
  private hydrateComponent;
  private resolveCapabilities;
  render(root: HTMLElement, preset: PresetConfig): void;
  private renderComponent;
  serialize(preset: PresetConfig): string;
  static deserialize(json: string): PresetConfig;
}
export declare function createPresetSchema(): ZodSchema<PresetConfig>;
export interface PresetGalleryQuery {
  readonly text?: string;
  readonly capability?: string;
  readonly component?: string;
}
export interface PresetSummary {
  readonly name: string;
  readonly description: string;
  readonly version: string;
  readonly components: number;
  readonly capabilities: string[];
}
export declare class PresetGallery {
  private readonly presets;
  constructor(presets?: PresetConfig[]);
  add(preset: PresetConfig): void;
  remove(name: string): boolean;
  get(name: string): PresetConfig | undefined;
  list(query?: PresetGalleryQuery): PresetSummary[];
  preview(name: string, renderer: PresetRenderer): HydratedComponent[] | undefined;
  render(name: string, renderer: PresetRenderer, root: HTMLElement): boolean;
}
export declare class LivePresetEditor {
  private history;
  private index;
  private readonly listeners;
  constructor(preset: PresetConfig);
  get current(): PresetConfig;
  get canUndo(): boolean;
  get canRedo(): boolean;
  subscribe(listener: (preset: PresetConfig) => void): () => void;
  update(partial: Partial<PresetConfig>): void;
  updateComponent(name: string, config: PresetComponentConfig): void;
  setCapability(name: string, config: CapabilityConfig): void;
  undo(): void;
  redo(): void;
  toJSON(): string;
  static fromJSON(json: string): LivePresetEditor;
  private commit;
  private emit;
}
export interface PackageExports {
  readonly main: string;
  readonly types: string;
  readonly imports: Record<string, string>;
  readonly require: Record<string, string>;
}
export interface StorybookConfig {
  readonly stories: string[];
  readonly addons: string[];
  readonly framework: string;
  readonly globals: Record<string, unknown>;
}
export interface BarrelFiles {
  readonly index: string;
  readonly components: string;
  readonly capabilities: string;
  readonly presets: string;
  readonly core: string;
}
export interface MDXFiles {
  [componentName: string]: string;
}
export interface CodemodFiles {
  [fromTo: string]: string;
}
export interface SchematicFiles {
  readonly component: string;
  readonly test: string;
  readonly story: string;
  readonly codemod: string;
  readonly docs: string;
}
export interface ValidationReport {
  readonly valid: boolean;
  readonly errors: ValidationError[];
  readonly warnings: ValidationWarning[];
  readonly stats: ValidationStats;
}
export interface ValidationError {
  readonly code: string;
  readonly message: string;
  readonly path: string;
  readonly severity: 'error' | 'warning';
}
export interface ValidationWarning {
  readonly code: string;
  readonly message: string;
  readonly path: string;
}
export interface ValidationStats {
  readonly components: number;
  readonly capabilities: number;
  readonly presets: number;
  readonly plugins: number;
  readonly exports: number;
  readonly stories: number;
  readonly docs: number;
}
export declare class ComponentRegistry {
  readonly components: Map<string, Component<Spec>>;
  readonly capabilities: Map<string, Capability$1<unknown, unknown>>;
  readonly presets: Map<string, PresetConfig>;
  readonly plugins: Map<string, Plugin<CapabilitySet>>;
  registerComponent(component: Component): void;
  unregisterComponent(name: string): boolean;
  getComponent(name: string): Component | undefined;
  getAllComponents(): Component[];
  registerCapability(capability: Capability$1): void;
  getCapability(name: string): Capability$1 | undefined;
  getAllCapabilities(): Capability$1[];
  registerPreset(preset: PresetConfig): void;
  getPreset(name: string): PresetConfig | undefined;
  getAllPresets(): PresetConfig[];
  registerPlugin(plugin: Plugin): void;
  getPlugin(id: string): Plugin | undefined;
  getAllPlugins(): Plugin[];
  generateExports(): PackageExports;
  generateStorybook(): StorybookConfig;
  generateBarrels(): BarrelFiles;
  generateDocs(): MDXFiles;
  private generateComponentDoc;
  private generateCapabilityDoc;
  private generatePresetDoc;
  generateCodemods(): CodemodFiles;
  generateSchematics(): SchematicFiles;
  validate(): ValidationReport;
}
export declare const registry: ComponentRegistry;
export declare function generateBarrelFiles(registry: ComponentRegistry): BarrelFiles;
export declare function writeBarrelFiles(barrels: BarrelFiles, outputDir: string): void;
export declare function generateCodemods(registry: ComponentRegistry): CodemodFiles;
export declare function writeCodemods(codemods: CodemodFiles, outputDir: string): void;
declare function generateDocs(registry: ComponentRegistry): MDXFiles;
export declare function writeDocs(docs: MDXFiles, outputDir: string): void;
export declare function generateReadme(components: string[]): string;
export declare function generatePackageExports(registry: ComponentRegistry): PackageExports;
export declare function writePackageExports(exports: PackageExports, outputPath: string): void;
export declare function generateSchematics(registry: ComponentRegistry): SchematicFiles;
export declare function writeSchematics(schematics: SchematicFiles, outputDir: string): void;
export declare function generateStorybookConfig(registry: ComponentRegistry): StorybookConfig;
export declare function generateComponentStory(componentName: string): string;
export declare function generateStoryIndex(components: string[]): string;
export declare function provide<K extends keyof ContextMap>(key: K, value: ContextMap[K]): void;
export declare function inject<K extends keyof ContextMap>(key: K): ContextMap[K] | undefined;
export declare function consume<K extends keyof ContextMap>(key: K): ContextMap[K];
export declare function hasContext<K extends keyof ContextMap>(key: K): boolean;
export declare function removeContext<K extends keyof ContextMap>(key: K): boolean;
export declare function clearContext(): void;
export declare function getContextKeys(): string[];
export declare function createContextScope(): ContextScope;
export interface ContextScope {
  provide<K extends keyof ContextMap>(key: K, value: ContextMap[K]): void;
  inject<K extends keyof ContextMap>(key: K): ContextMap[K] | undefined;
  consume<K extends keyof ContextMap>(key: K): ContextMap[K];
  restore(): void;
}
export declare function withContextScope<T>(fn: (scope: ContextScope) => T): T;
export declare const agentDashboardPreset: PresetConfig;
export declare const humanEditorPreset: PresetConfig;
export declare const auditViewerPreset: PresetConfig;
export declare const trainingMonitorPreset: PresetConfig;
export declare function registerBuiltins(target?: ComponentRegistry): ComponentRegistry;
interface CodemodSpec {
  from: string;
  to: string;
  type: 'import' | 'component' | 'prop' | 'custom';
  mapping?: Record<string, string>;
}
export declare function generateCodemod(spec: CodemodSpec): string;
interface ComponentSpec {
  name: string;
  version: string;
  description: string;
  props: Record<string, PropSpec>;
  state: Record<string, PropSpec>;
  events: Record<string, EventSpec>;
  capabilities: string[];
  ai: {
    purpose: string;
    variants: string[];
    patterns: string[];
    antiPatterns: string[];
    related: string[];
    complexity: 'simple' | 'medium' | 'complex';
  };
}
interface PropSpec {
  type: 'string' | 'number' | 'boolean' | 'enum' | 'object' | 'array';
  required?: boolean;
  default?: unknown;
  enum?: string[];
  description?: string;
}
interface EventSpec {
  payload: string;
  description?: string;
}
export declare function generateComponent(spec: ComponentSpec): string;
interface DocsSpec {
  componentName: string;
  version: string;
  description: string;
  props: Record<string, unknown>;
  state: Record<string, unknown>;
  events: Record<string, unknown>;
  ai: {
    purpose: string;
    variants: string[];
    patterns: string[];
    antiPatterns: string[];
    related: string[];
    complexity: string;
    performance: Record<string, unknown>;
    accessibility: Record<string, unknown>;
  };
}
declare function generateDocs$1(spec: DocsSpec): string;
interface TestSpec {
  componentName: string;
  props?: Record<string, unknown>;
  testCases: TestCase[];
}
interface TestCase {
  name: string;
  props?: Record<string, unknown>;
  expect?: string;
  snapshot?: boolean;
  a11y?: boolean;
  visual?: boolean;
}
export declare function generateTest(spec: TestSpec): string;
interface StorySpec {
  componentName: string;
  variants: StoryVariant[];
}
interface StoryVariant {
  name: string;
  props: Record<string, unknown>;
  description?: string;
}
export declare function generateStory(spec: StorySpec): string;
interface GenerateOptions {
  component?: ComponentSpec;
  test?: TestSpec;
  story?: StorySpec;
  codemod?: CodemodSpec;
  docs?: DocsSpec;
  outputDir: string;
}
export declare function generateAll(options: GenerateOptions): Promise<void>;
export declare function createComponentSpecFromPrompt(prompt: string): ComponentSpec;
export { type CapabilityApiMap, type CapabilityConfigMap, type CapabilityImpl, type CodemodSpec, type ComponentConfig, type ComponentFactory, type ComponentSpec, type ValidationError as CoreValidationError, type DocsSpec, type EventSpec, type GenerateOptions, type PropSpec, type StorySpec, type StoryVariant, type TestCase, type TestSpec, generateDocs as generateContractDocs, generateDocs$1 as generateSchematicDocs, z };