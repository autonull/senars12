import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME, THEME_NAMES, TOKENS } from '../src/client/styles/tokens.generated';
import {
  cssVar,
  getTheme,
  numericToken,
  setTheme,
  theme,
  token,
  truthColor,
  unknownTruthColor,
} from '../src/client/utils/theme';
import { flattenTokens, resolveTheme, type TokenTree } from '../src/client/utils/token-utils.js';

type Tree = Record<string, unknown>;

const HERE = dirname(fileURLToPath(import.meta.url));
const readText = (rel: string): string => readFileSync(resolve(HERE, rel), 'utf-8');
const readJson = (rel: string): Tree => JSON.parse(readText(rel));

function expectedTokens(): Record<string, Record<string, string>> {
  const raw = readJson('../design-tokens.json');
  const { themes, ...base } = raw as TokenTree;
  const baseFlat = flattenTokens(base);
  const names = [DEFAULT_THEME, ...Object.keys((themes as TokenTree) ?? {})];
  return Object.fromEntries(
    names.map((name) => {
      const overrides =
        name === DEFAULT_THEME ? {} : flattenTokens((themes as TokenTree)[name] as TokenTree);
      return [name, resolveTheme(baseFlat, overrides)];
    })
  );
}

function parseThemeCss(): Record<string, Record<string, string>> {
  const css = readText('../src/client/styles/tokens.css');
  const blocks = new Map<string, string>();
  // Match only :root or :root[data-theme="..."] blocks at the top level (not inside @media)
  const regex = /^(:root(?:\[data-theme="[^"]+"\])?)\s*\{([^}]*)\}/gm;
  for (const match of css.matchAll(regex)) {
    blocks.set(match[1], match[2]);
  }
  return Object.fromEntries(
    THEME_NAMES.map((name) => {
      const selector = name === DEFAULT_THEME ? ':root' : `:root[data-theme="${name}"]`;
      const body = blocks.get(selector);
      if (body === undefined) throw new Error(`Missing CSS block: ${selector}`);
      const vars = Object.fromEntries(
        [...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()])
      );
      return [name, vars];
    })
  );
}

const cssVarValue = (tokens: Record<string, string>) =>
  Object.fromEntries(Object.entries(tokens).map(([path, value]) => [cssVar(path), value]));

describe('design tokens — generated parity', () => {
  it('tokens.generated.ts matches design-tokens.json for every theme', () => {
    expect(TOKENS).toEqual(expectedTokens());
  });

  it('tokens.css matches design-tokens.json for every theme', () => {
    const fromCss = parseThemeCss();
    for (const name of THEME_NAMES) {
      expect(fromCss[name]).toEqual(cssVarValue(TOKENS[name]));
    }
  });
});

describe('theme facade', () => {
  it('reads the default theme by default', () => {
    expect(getTheme()).toBe(DEFAULT_THEME);
    expect(token('colors.primitive.void')).toBe(TOKENS[DEFAULT_THEME]['colors.primitive.void']);
    expect(theme.colors.void).toBe(TOKENS[DEFAULT_THEME]['colors.primitive.void']);
  });

  it('falls back to the default theme for an unknown path', () => {
    expect(token('does.not.exist', 'fallback')).toBe('fallback');
  });

  it('reads numeric tokens with a fallback, and the shared truth-hue scale', () => {
    expect(numericToken('colors.truth.hue-max')).toBe(145);
    expect(numericToken('does.not.exist', 7)).toBe(7);
    // Grayscale chrome, vivid data: the scale is derived from the tokens, not pinned.
    const hueMin = numericToken('colors.truth.hue-min');
    const hueMax = numericToken('colors.truth.hue-max');
    const saturation = token('colors.truth.saturation');
    const lightness = token('colors.truth.lightness');
    expect(truthColor(0)).toBe(`hsl(${hueMin}, ${saturation}, ${lightness})`);
    expect(truthColor(1)).toBe(`hsl(${hueMax}, ${saturation}, ${lightness})`);
    expect(truthColor(0.5)).toBe(
      `hsl(${Math.round((hueMin + hueMax) / 2)}, ${saturation}, ${lightness})`
    );
  });

  it('renders unknown truth as the epistemic unknown token, never a truth hue', () => {
    expect(unknownTruthColor()).toBe(token('colors.epistemic.unknown.primary'));
    expect(unknownTruthColor()).not.toBe(truthColor(0));
    expect(unknownTruthColor()).not.toBe(truthColor(0.5));
  });

  it('switches theme values and the document attribute', () => {
    setTheme('light');
    expect(getTheme()).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(token('colors.primitive.void')).toBe(TOKENS.light['colors.primitive.void']);
    expect(theme.colors.void).toBe(TOKENS.light['colors.primitive.void']);
    expect(token('colors.primitive.void')).not.toBe(TOKENS[DEFAULT_THEME]['colors.primitive.void']);
    setTheme(DEFAULT_THEME);
    delete document.documentElement.dataset.theme;
  });
});
