/**
 * Typed accessor over `--flag value` style argv arrays.
 */

import { finiteOr } from './numeric';

/** Typed accessor over `--flag value` style argv arrays. */
export interface Flags {
  /** Raw argv (defaults to `process.argv.slice(2)`). */
  readonly argv: readonly string[];
  /** Positional arguments (tokens not consumed as a flag value). */
  positional: string[];
  has: (...flags: string[]) => boolean;
  bool: (flag: string) => boolean;
  str: ((flag: string) => string | undefined) & ((flag: string, fallback: string) => string);
  num: (flag: string, fallback: number) => number;
  list: (flag: string, fallback: string[]) => string[];
}

/**
 * Parses `argv` once into flag lookups. `--flag value` consumes the next token
 * unless it is itself a flag; `--flag=value` is also accepted. A lone `--` is
 * skipped rather than parsed: `pnpm run bot -- "<narsese>"` leaks the separator
 * into the script's argv, and treating it as a flag would let it swallow the
 * sentence after it.
 */
export function parseFlags(argv: readonly string[] = process.argv.slice(2)): Flags {
  const values = new Map<string, string>();
  const flags = new Set<string>();
  const positional: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]!;
    if (token === '--') continue;
    if (!token.startsWith('-')) {
      positional.push(token);
      continue;
    }
    const eq = token.indexOf('=');
    if (eq > 0) {
      flags.add(token.slice(0, eq));
      values.set(token.slice(0, eq), token.slice(eq + 1));
      continue;
    }
    flags.add(token);
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('-')) values.set(token, (i++, next));
  }
  const get = (flag: string): string | undefined => values.get(flag);
  return {
    argv,
    positional,
    has: (...names) => names.some((name) => flags.has(name)),
    bool: (flag) => flags.has(flag),
    str: ((flag: string, fallback?: string) => get(flag) ?? fallback) as Flags['str'],
    num: (flag, fallback) => finiteOr(get(flag), fallback),
    list: (flag, fallback) => (get(flag) ?? fallback.join(',')).split(',').filter(Boolean),
  };
}

/** Whether the caller wants JSON output (`--json` flag or non-TTY stdout). */
export const jsonMode = (argv?: readonly string[]): boolean =>
  parseFlags(argv).has('--json') || !process.stdout.isTTY;
