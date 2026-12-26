import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { eventBus } from '../../src/client/core/events';
import { $config } from '../../src/client/core/store';
import { DEFAULT_THEME, THEME_NAMES, TOKENS } from '../../src/client/styles/tokens.generated';
import { getTheme, setTheme, theme } from '../../src/client/utils/theme';

const css = readFileSync(
  resolve(dirname(fileURLToPath(import.meta.url)), '../../src/client/styles/tokens.css'),
  'utf-8'
);

describe('craft: theme parity', () => {
  for (const name of THEME_NAMES) {
    it(`syncs the runtime theme facade and canvas colors for ${name}`, () => {
      setTheme(name);
      expect(getTheme()).toBe(name);
      expect(document.documentElement.dataset.theme).toBe(name);
      expect(theme.colors.void).toBe(TOKENS[name]['colors.primitive.void']);
      expect(theme.colors.panelHover).toBe(TOKENS[name]['colors.primitive.panel-hover']);
      expect(theme.colors.borderDefault).toBe(TOKENS[name]['colors.primitive.border-default']);
    });
  }

  it('emits theme:change when the config theme changes', () => {
    const changes: string[] = [];
    const off = eventBus.on('theme:change', (name) => changes.push(name));
    $config.set({ ...$config.get(), theme: 'light' });
    expect(changes).toContain('light');
    expect(getTheme()).toBe('light');
    $config.set({ ...$config.get(), theme: DEFAULT_THEME });
    expect(changes).toContain(DEFAULT_THEME);
    off();
    setTheme(DEFAULT_THEME);
  });

  it('gives explicit reduced-motion config the same zero-duration tokens as the media query', () => {
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain(':root[data-motion="reduced"]');
    const reduced = css.split(':root[data-motion="reduced"]')[1] ?? '';
    for (const key of ['transitions-fast', 'transitions-normal', 'motion-durations-fast']) {
      expect(reduced).toContain(`--${key}: 0ms;`);
    }
  });
});
