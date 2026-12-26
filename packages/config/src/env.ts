/**
 * Standardized `SENARS_*` environment variable → config path mapping.
 * Single source of truth for env-driven configuration overrides.
 * @public
 */

import { toFiniteNumber } from '@senars/util/numeric';
import { setNested } from '@senars/util/object';

export const SENARS_ENV_MAP: Readonly<Record<string, string>> = {
  SENARS_LM_ENABLED: 'capabilities.lm.enabled',
  SENARS_LM_PROVIDER: 'capabilities.lm.provider',
  SENARS_LM_MODEL: 'capabilities.lm.model',
  SENARS_LM_BACKUP_PROVIDER: 'lm.backupProvider',
  SENARS_LM_BACKUP_MODEL: 'lm.backupModel',
  SENARS_LM_TOOL_CHOICE: 'lm.toolChoice',
  SENARS_LM_FIRST_TOKEN_TIMEOUT_MS: 'lm.timeouts.firstTokenMs',
  SENARS_LM_STALL_TIMEOUT_MS: 'lm.timeouts.stallMs',
  SENARS_LM_TOTAL_TIMEOUT_MS: 'lm.timeouts.totalMs',
  SENARS_ADAPTIVE_ENABLED: 'adaptive.enabled',
  SENARS_ADAPTIVE_PRESET: 'adaptive.preset',
  SENARS_ADAPTIVE_WORKSPACE_ROOT: 'adaptive.workspaceRoot',
  SENARS_ADAPTIVE_LEARNING: 'adaptive.learning.enabled',
  SENARS_ADAPTIVE_DELEGATION: 'adaptive.delegation.enabled',
  SENARS_ADAPTIVE_COGNITION: 'adaptive.cognition.enabled',
  SENARS_ADAPTIVE_GOVERNANCE: 'adaptive.governance.enabled',
  SENARS_SENARS_ENABLED: 'capabilities.senars.enabled',
} as const;

const TRUTHY_SPELLINGS = new Set(['true', '1', 'yes', 'on']);
const FALSY_SPELLINGS = new Set(['false', '0', 'no', 'off']);

/** Canonical truthiness for env-sourced strings — every `=== 'true'` check funnels here. */
export const isTruthy = (value: string | undefined): boolean =>
  value !== undefined && TRUTHY_SPELLINGS.has(value.toLowerCase());

/** Exact complement of {@link isTruthy}. The two together are the whole boolean grammar. */
export const isFalsy = (value: string | undefined): boolean =>
  value !== undefined && FALSY_SPELLINGS.has(value.toLowerCase());

/** True only for a spelling both halves accept — the acceptance test a validator wants. */
export const isBooleanSpelling = (value: string | undefined): boolean =>
  isTruthy(value) || isFalsy(value);

/**
 * A key the caller may not have. The env name of an API key or a transport is
 * usually *config*, so the lookup is `envStr(settings.apiKeyEnv, 'LM_API_KEY')`
 * — which needs the absent case to be spelled, and spelling it at each call site
 * is what produced `apiKeyEnv ? process.env[apiKeyEnv] : undefined` in six
 * modules, with `undefined` reaching `process.env[undefined]` in the rest.
 */
export type EnvKey = string | undefined;

/**
 * First defined, non-empty value among `keys`, or `undefined`.
 *
 * **Empty is absent.** A var declared but blank (`LM_API_KEY=` in a CI template,
 * an unset optional in a `.env` many files carry) is the *absence* of a value,
 * and reading it as `''` is what made `Boolean(process.env.KEY)` report a
 * credential that does not exist. The one accessor means one answer.
 */
/** The host env table when a host process exists; absent in browsers, where every read resolves absent (S107: config barrel reached client bundles via protocol ports — unguarded `process` crashed studio boot). */
const hostEnv = (): Record<string, string | undefined> | undefined =>
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;

export const envFirst = (...keys: readonly EnvKey[]): string | undefined => {
  const env = hostEnv();
  for (const key of keys) {
    if (key === undefined) continue;
    const value = env?.[key];
    if (value !== undefined && value !== '') return value;
  }
  return undefined;
};

/** {@link envFirst} under the name a value read is usually wanted by. */
export const envStr = (...keys: readonly EnvKey[]): string | undefined => envFirst(...keys);

/**
 * The one env write home (C63): commands that switch provider/model at
 * runtime write through here so `process.env` mutation stays at the
 * composition root's single module. Takes effect on restart by design.
 */
export function setEnvValue(key: string, value: string): void {
  const env = hostEnv();
  if (env) env[key] = value;
}

/** {@link envStr} with a fallback for the caller that wants a value, not a fact. */
export const envStrOr = (fallback: string, ...keys: readonly EnvKey[]): string =>
  envFirst(...keys) ?? fallback;

/** True when the key carries a value — the "is it configured?" test. */
export const envSet = (...keys: readonly EnvKey[]): boolean => envFirst(...keys) !== undefined;

/**
 * The boolean grammar, applied to one key. `LM_OFFLINE=0` is off; a bare
 * `if (process.env.LM_OFFLINE)` would read every non-empty spelling as on.
 */
export const envBool = (key: EnvKey, fallback = false): boolean => {
  const value = envFirst(key);
  return value === undefined ? fallback : isTruthy(value);
};

export const envInt = (key: string, fallback: number): number => {
  const value = envFirst(key);
  if (value === undefined) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
};

/**
 * Finite real number from the first defined alias, or `undefined` when the key is
 * absent, empty, or unparseable. This is the `?? file?.field` shape: a typo'd env
 * value falls through to the file instead of installing `NaN` into typed settings.
 */
export const envNumOr = (...keys: string[]): number | undefined =>
  toFiniteNumber(envFirst(...keys));

/** Finite real number from the environment, else `fallback`. Unlike `envInt`
 *  this keeps fractional values and rejects `NaN`/`Infinity` — the shape caps
 *  and sizes need, where `parseInt` would silently floor `1.5` to `1`. */
export const envNum = (key: string, fallback: number): number => envNumOr(key) ?? fallback;

/** Positive finite number from the environment, else `fallback` — the guard for
 *  limits and caps, where a non-positive value means "unset", not "zero". */
export const envPositive = (key: string, fallback: number): number => {
  const parsed = envNum(key, fallback);
  return parsed > 0 ? parsed : fallback;
};

export const envCsv = (fallback: readonly string[], ...keys: string[]): string[] => {
  const value = envFirst(...keys);
  return value === undefined ? [...fallback] : value.split(',').map((part) => part.trim());
};

export function parseEnvValue(value: string): unknown {
  if (isTruthy(value)) return true;
  if (isFalsy(value)) return false;
  // `toFiniteNumber`, not `Number()`: `Number('')` is 0 and `Number('Infinity')`
  // is Infinity, so an unset-looking or non-finite value installed a real number
  // into typed settings. This also makes a blank value agree with `envFirst`,
  // which already treats it as absent.
  return toFiniteNumber(value) ?? value;
}

export function readEnvOverrides(env: NodeJS.ProcessEnv = hostEnv() ?? {}): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [envKey, configPath] of Object.entries(SENARS_ENV_MAP)) {
    const envValue = env[envKey];
    if (envValue !== undefined) {
      setNested(out, configPath, parseEnvValue(envValue));
    }
  }
  return out;
}
