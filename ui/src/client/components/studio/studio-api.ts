/**
 * Shared REST client + pure helpers for the Studio panels (I2–I4).
 *
 * Panels talk to the same-origin `@senars/server` (`/v1/*`); in Vite dev the
 * `/v1` proxy in `ui/vite.config.ts` forwards to `localhost:3000`. Every
 * request carries `x-tenant-id` (see `createTenantMiddleware` server-side).
 */
import { css } from 'lit';
import { unique } from '@senars/util/collections';

export const DEFAULT_TENANT = 'default';

export const panelStyles = css`
  :host { display: block; font-family: var(--typography-fontFamilies-data); font-size: var(--typography-scale-sm); color: var(--colors-semantic-text-primary); overflow: auto; }
  .head { display: flex; align-items: center; gap: var(--spacing-scale-2); padding: var(--spacing-scale-2) var(--spacing-scale-3); background: var(--colors-semantic-bg-panel-solid); border-bottom: 1px solid var(--colors-semantic-border-subtle); position: sticky; top: 0; }
  .head strong { flex: 1; }
  .body { padding: var(--spacing-scale-3); display: flex; flex-direction: column; gap: var(--spacing-scale-3); }
  .row { display: flex; gap: var(--spacing-scale-2); align-items: center; flex-wrap: wrap; }
  .btn { font: inherit; font-size: var(--typography-scale-xs); padding: var(--spacing-scale-1) var(--spacing-scale-2); border: 1px solid var(--colors-semantic-border-subtle); border-radius: var(--borderRadius-component-button); background: var(--colors-semantic-bg-base); color: var(--colors-semantic-text-primary); cursor: pointer; }
  .btn:hover { border-color: var(--colors-semantic-border-default); }
  .btn:disabled { opacity: .5; cursor: default; }
  input, select, textarea { font: inherit; font-size: var(--typography-scale-xs); padding: var(--spacing-scale-1) var(--spacing-scale-2); border: 1px solid var(--colors-semantic-border-subtle); border-radius: var(--borderRadius-component-input); background: var(--colors-semantic-bg-base); color: var(--colors-semantic-text-primary); }
  textarea { width: 100%; min-height: 8rem; }
  .err { color: var(--colors-primitive-error); border: 1px solid var(--colors-semantic-border-subtle); border-radius: var(--borderRadius-component-panel); padding: var(--spacing-scale-2); }
  .ok { color: var(--colors-semantic-status-connected); }
  .muted { color: var(--colors-semantic-text-muted); font-size: var(--typography-scale-xs); }
  table { border-collapse: collapse; width: 100%; font-size: var(--typography-scale-xs); }
  th, td { border: 1px solid var(--colors-semantic-border-subtle); padding: var(--spacing-scale-1) var(--spacing-scale-2); text-align: left; vertical-align: top; }
  pre { margin: 0; white-space: pre-wrap; word-break: break-word; font-size: var(--typography-scale-xs); }
  .item { cursor: pointer; }
  .item:hover { background: var(--colors-semantic-bg-panel-hover); }
  .assist { flex: 1; min-width: 12rem; }
`;

export const errorMessage = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', 'x-tenant-id': DEFAULT_TENANT, ...init?.headers },
  });
  const body: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (body as { error?: unknown })?.error;
    throw new Error(typeof msg === 'string' ? msg : `Request failed (${res.status} ${path})`);
  }
  return body as T;
}

export const qs = (params: Record<string, string | number | undefined>): string =>
  `?${new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)])).toString()}`;

export const clampIndex = (i: number, len: number): number => (len <= 0 ? 0 : Math.min(Math.max(i, 0), len - 1));

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch (e) {
    throw new Error(`Invalid JSON: ${errorMessage(e)}`);
  }
}

export interface DiffEntry {
  path: string;
  before: unknown;
  after: unknown;
}

/** Structural diff of two JSON values (checkpoint/state comparison). Capped. */
export function diffValues(before: unknown, after: unknown, path = '', out: DiffEntry[] = [], cap = 200): DiffEntry[] {
  if (out.length >= cap) return out;
  if (Object.is(before, after)) return out;
  const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  if (Array.isArray(before) && Array.isArray(after)) {
    for (let i = 0; i < Math.max(before.length, after.length); i++) diffValues(before[i], after[i], `${path}[${i}]`, out, cap);
    return out;
  }
  if (isObj(before) && isObj(after)) {
    for (const k of unique([...Object.keys(before), ...Object.keys(after)]).sort()) {
      diffValues(before[k], after[k], path ? `${path}.${k}` : k, out, cap);
    }
    return out;
  }
  out.push({ path: path || '(root)', before, after });
  return out;
}

export const jsonText = (v: unknown): string => (v === undefined ? '—' : JSON.stringify(v));
