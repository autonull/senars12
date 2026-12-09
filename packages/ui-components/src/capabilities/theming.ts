import { z } from 'zod';
import type { Capability } from '../core/capability.js';
import { createCapability } from '../core/capability.js';
import type { ClassConfig, DesignTokens, ThemeConfig } from '../core/types.js';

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

const defaultTokens: DesignTokens = {
  colors: {
    primary: {
      50: '#eff6ff',
      100: '#dbeafe',
      200: '#bfdbfe',
      300: '#93c5fd',
      400: '#60a5fa',
      500: '#3b82f6',
      600: '#2563eb',
      700: '#1d4ed8',
      800: '#1e40af',
      900: '#1e3a8a',
      950: '#172554',
    },
    secondary: {
      50: '#f8fafc',
      100: '#f1f5f9',
      200: '#e2e8f0',
      300: '#cbd5e1',
      400: '#94a3b8',
      500: '#64748b',
      600: '#475569',
      700: '#334155',
      800: '#1e293b',
      900: '#0f172a',
      950: '#020617',
    },
    destructive: {
      50: '#fef2f2',
      100: '#fee2e2',
      200: '#fecaca',
      300: '#fca5a5',
      400: '#f87171',
      500: '#ef4444',
      600: '#dc2626',
      700: '#b91c1c',
      800: '#991b1b',
      900: '#7f1d1d',
      950: '#450a0a',
    },
    muted: {
      50: '#fafafa',
      100: '#f5f5f5',
      200: '#e5e5e5',
      300: '#d4d4d4',
      400: '#a3a3a3',
      500: '#737373',
      600: '#525252',
      700: '#404040',
      800: '#262626',
      900: '#171717',
      950: '#0a0a0a',
    },
    accent: {
      50: '#fdf4ff',
      100: '#fae8ff',
      200: '#f5d0fe',
      300: '#f0abfc',
      400: '#e879f9',
      500: '#d946ef',
      600: '#c026d3',
      700: '#a21caf',
      800: '#86198f',
      900: '#701a75',
      950: '#4a044e',
    },
    background: '#ffffff',
    foreground: '#0a0a0a',
    border: '#e5e5e5',
    ring: '#3b82f6',
  },
  spacing: {
    0: '0',
    1: '0.25rem',
    2: '0.5rem',
    3: '0.75rem',
    4: '1rem',
    5: '1.25rem',
    6: '1.5rem',
    8: '2rem',
    10: '2.5rem',
    12: '3rem',
    16: '4rem',
    20: '5rem',
    24: '6rem',
    32: '8rem',
  },
  typography: {
    fontFamily: {
      sans: 'system-ui, sans-serif',
      mono: 'ui-monospace, monospace',
      display: 'system-ui, sans-serif',
    },
    fontSize: {
      xs: '0.75rem',
      sm: '0.875rem',
      base: '1rem',
      lg: '1.125rem',
      xl: '1.25rem',
      '2xl': '1.5rem',
      '3xl': '1.875rem',
      '4xl': '2.25rem',
    },
    fontWeight: { normal: 400, medium: 500, semibold: 600, bold: 700 },
    lineHeight: { tight: 1.25, normal: 1.5, relaxed: 1.75 },
  },
  borderRadius: {
    none: '0',
    sm: '0.25rem',
    md: '0.375rem',
    lg: '0.5rem',
    xl: '0.75rem',
    full: '9999px',
  },
  shadows: {
    sm: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
    md: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
    lg: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
    xl: '0 20px 25px -5px rgb(0 0 0 / 0.1)',
  },
  transitions: { fast: '150ms ease', normal: '200ms ease', slow: '300ms ease' },
  zIndex: { dropdown: 100, modal: 200, popover: 300, tooltip: 400, toast: 500 },
};

const darkTokens = {
  colors: {
    background: '#0a0a0a',
    foreground: '#fafafa',
    border: '#262626',
    ring: '#60a5fa',
  },
} as unknown as Partial<DesignTokens>;

const highContrastTokens = {
  colors: {
    background: '#000000',
    foreground: '#ffffff',
    border: '#ffffff',
    ring: '#ffff00',
    primary: {
      50: '#ffff00',
      100: '#ffff00',
      200: '#ffff00',
      300: '#ffff00',
      400: '#ffff00',
      500: '#ffff00',
      600: '#ffff00',
      700: '#ffff00',
      800: '#ffff00',
      900: '#ffff00',
      950: '#ffff00',
    } as any,
  },
} as unknown as Partial<DesignTokens>;

export const ThemingCapability = createCapability<ThemingConfig, ThemingApi>({
  name: 'theming',
  version: '1.0.0',
  configSchema: z.object({
    tokens: z.record(z.string(), z.unknown()).default({}),
    theme: z.enum(['light', 'dark', 'high-contrast']).default('dark'),
    density: z.enum(['compact', 'comfortable', 'spacious']).default('comfortable'),
    cssVars: z.boolean().default(true),
  }),
  defaultConfig: {
    tokens: {},
    theme: 'dark',
    density: 'comfortable',
    cssVars: true,
  },
  api: {} as ThemingApi,
  defaultImpl: (config, emit) => {
    let currentTheme = config.theme;
    let currentDensity = config.density;
    let mergedTokens = { ...defaultTokens, ...config.tokens };
    const registeredThemes = new Map<string, ThemeConfig>();

    const resolveThemeTokens = (theme: ThemeConfig): DesignTokens => {
      const base =
        theme.extends && theme.extends !== theme.name
          ? registeredThemes.get(theme.extends)
          : undefined;
      const baseTokens = base ? resolveThemeTokens(base) : defaultTokens;
      return { ...baseTokens, ...theme.tokens } as DesignTokens;
    };

    const applyTheme = (theme: string) => {
      switch (theme) {
        case 'dark':
          mergedTokens = { ...mergedTokens, ...darkTokens };
          break;
        case 'high-contrast':
          mergedTokens = { ...mergedTokens, ...highContrastTokens };
          break;
        default:
          mergedTokens = { ...defaultTokens, ...config.tokens };
      }
      if (config.cssVars) {
        applyCssVars(mergedTokens);
      }
      emit('themeChange', { theme, tokens: mergedTokens });
    };

    const applyCssVars = (tokens: DesignTokens) => {
      const root = document.documentElement;
      for (const [category, values] of Object.entries(tokens)) {
        if (typeof values === 'object' && values !== null) {
          for (const [key, value] of Object.entries(values)) {
            if (typeof value === 'object' && value !== null) {
              for (const [subKey, subValue] of Object.entries(value)) {
                root.style.setProperty(`--${category}-${key}-${subKey}`, String(subValue));
              }
            } else {
              root.style.setProperty(`--${category}-${key}`, String(value));
            }
          }
        } else {
          root.style.setProperty(`--${category}`, String(values));
        }
      }
    };

    applyTheme(currentTheme);

    return {
      token: (path: string) => {
        const parts = path.split('.');
        let value: unknown = mergedTokens;
        for (const part of parts) {
          if (value && typeof value === 'object' && part in value) {
            value = (value as Record<string, unknown>)[part];
          } else {
            return '';
          }
        }
        return String(value ?? '');
      },
      cssVar: (name: string) => `var(--${name})`,
      registerTheme: (theme: ThemeConfig) => {
        registeredThemes.set(theme.name, theme);
        if (theme.name === currentTheme) {
          mergedTokens = resolveThemeTokens(theme);
          if (config.cssVars) applyCssVars(mergedTokens);
        }
      },
      setTheme: (theme: string) => {
        currentTheme = theme;
        applyTheme(theme);
      },
      setDensity: (density: 'compact' | 'comfortable' | 'spacious') => {
        currentDensity = density;
        emit('densityChange', density);
      },
      classes: (classConfig: ClassConfig) => {
        const {
          variant = 'primary',
          size = 'md',
          loading = false,
          disabled = false,
          ...rest
        } = classConfig;
        const parts = ['sg'];
        if (variant) parts.push(`sg-${variant}`);
        if (size) parts.push(`sg-${size}`);
        if (loading) parts.push('sg-loading');
        if (disabled) parts.push('sg-disabled');
        for (const [key, value] of Object.entries(rest)) {
          if (value === true) parts.push(`sg-${key}`);
          else if (typeof value === 'string') parts.push(`sg-${key}-${value}`);
        }
        return parts.join(' ');
      },
      getTokens: () => mergedTokens,
    };
  },
  dependencies: [],
});

export function createThemingConfig(overrides: Partial<ThemingConfig> = {}): ThemingConfig {
  return {
    tokens: {},
    theme: 'dark',
    density: 'comfortable',
    cssVars: true,
    ...overrides,
  };
}
