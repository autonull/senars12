import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const CLIENT = join(ROOT, 'src/client');

const ALLOWED_EXACT = new Set(['--depth', '--truth-color']);
const ALLOWED_PREFIXES = [
  '--chat-',
  '--events-',
  '--nodes-',
  '--config-log-',
  '--toc-',
];

const knownTokens = (): Set<string> => {
  const css = readFileSync(join(CLIENT, 'styles/tokens.css'), 'utf8');
  const names = new Set<string>();
  for (const match of css.matchAll(/(--[A-Za-z0-9_-]+)\s*:/g)) names.add(match[1]!);
  return names;
};

const clientFiles = (dir: string): string[] => {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...clientFiles(path));
    else if (entry.name.endsWith('.ts') || entry.name.endsWith('.css')) out.push(path);
  }
  return out;
};

const allowed = (name: string): boolean =>
  ALLOWED_EXACT.has(name) || ALLOWED_PREFIXES.some((prefix) => name.startsWith(prefix));

describe('design: CSS tokens', () => {
  it('references only declared design tokens, with an explicit dynamic allowlist', () => {
    const known = knownTokens();
    const unknown: string[] = [];
    for (const file of clientFiles(CLIENT)) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(/var\(\s*(--[A-Za-z0-9_-]+)/g)) {
        const name = match[1]!;
        if (!known.has(name) && !allowed(name)) {
          unknown.push(`${file.slice(CLIENT.length + 1)}: ${name}`);
        }
      }
    }
    expect(unknown).toEqual([]);
  });
});
