import type { ZodSchema } from 'zod';

export type Unsubscribe = () => void;

export interface TemplateResult {
  readonly strings: TemplateStringsArray;
  readonly values: readonly unknown[];
}

export const html = (strings: TemplateStringsArray, ...values: unknown[]): TemplateResult => ({
  strings,
  values,
});

export const nothing = Symbol('nothing');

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
  render(ctx: RenderContext<TSpec>): TemplateResult | typeof nothing;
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
  readonly defaultImpl: (
    config: TCfg,
    emit: <K extends string>(event: K, payload?: unknown) => void
  ) => TApi;
  readonly dependencies: string[];
}

export type CapabilitySet = Record<string, Capability<any, any>>;

export type CapabilityImpls = Record<string, unknown>;

export type PluginSlots = Record<
  string,
  { id: string; version: string; capabilities: unknown; provides: unknown; requires: unknown }
>;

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
  readonly emit: <K extends string>(event: K, payload?: unknown) => void;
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
  readonly generateCodemod: (
    from: { name: string; version: string; spec: Spec; capabilities: CapabilitySet; ai: AIHints },
    to: { name: string; version: string; spec: Spec; capabilities: CapabilitySet; ai: AIHints }
  ) => string;
  readonly suggest: (
    task: string,
    context?: unknown
  ) => { name: string; version: string; spec: Spec; capabilities: CapabilitySet; ai: AIHints }[];
}

export interface AISystem {
  toPrompt(
    component: {
      name: string;
      version: string;
      spec: Spec;
      capabilities: CapabilitySet;
      ai: AIHints;
    },
    context?: unknown
  ): string;
  explain(
    component: {
      name: string;
      version: string;
      spec: Spec;
      capabilities: CapabilitySet;
      ai: AIHints;
    },
    detail?: 'brief' | 'full'
  ): string;
  generateExample(
    component: {
      name: string;
      version: string;
      spec: Spec;
      capabilities: CapabilitySet;
      ai: AIHints;
    },
    variant?: string
  ): string;
  generateCodemod(
    from: { name: string; version: string; spec: Spec; capabilities: CapabilitySet; ai: AIHints },
    to: { name: string; version: string; spec: Spec; capabilities: CapabilitySet; ai: AIHints }
  ): string;
  suggest(
    task: string,
    context?: unknown
  ): { name: string; version: string; spec: Spec; capabilities: CapabilitySet; ai: AIHints }[];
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
  navigate(path: string, options?: { replace?: boolean }): void;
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
