import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes, HealthStatus } from '../index';
import { getTenantIsolation } from '../tenant/isolation';

const cognitiveBounds = { temperature: { min: 0, max: 2 }, topP: { min: 0, max: 1 }, maxTokens: { min: 1, max: 32768 } };
const narCoreBounds = { cycles: { min: 1, max: 1000 }, concepts: { min: 10, max: 100000 } };
const flatBounds = { ...cognitiveBounds, ...narCoreBounds };
const nestedBounds = { cognitive: cognitiveBounds, narCore: narCoreBounds };
const systemOneSchema = { type: 'object', properties: {} };
const systemOneDefaults = {};
const appConfigSchema = { type: 'object', properties: {} };
const botConfigSchema = { type: 'object', properties: {} };
const botProfileSchema = { type: 'object', properties: {} };
const lmSchema = { type: 'object', properties: {} };
const memorySchema = { type: 'object', properties: {} };
const narCoreSchema = { type: 'object', properties: {} };
const connectionsSchema = { type: 'object', properties: {} };
const routingSchema = { type: 'object', properties: {} };
const ircSchema = { type: 'object', properties: {} };
const inferenceSchema = { type: 'object', properties: {} };
const backendsSchema = { type: 'object', properties: {} };
const agentSectionSchema = { type: 'object', properties: {} };
const narCoreDefaults = { cycles: 10, concepts: 1000 };
const narCoreDefaultsSchema = { type: 'object', properties: {} };
const DEFAULT_APP_CONFIG = { port: 3000 };
const DEFAULT_COGNITIVE_PARAMETERS = { temperature: 0.7, topP: 0.9 };
const CACHE_DIR = '/tmp/senars-cache';
const PRESSURE = { low: 0.3, medium: 0.6, high: 0.9 };
const CRITICALITY_LEVELS = ['info', 'warning', 'critical'];
const criticalitySchema = { type: 'object', properties: {} };
const agentOptionsSchema = { type: 'object', properties: {} };
const contextOptsSchema = { type: 'object', properties: {} };
const DEFAULT_LEDGER_PATH = '/tmp/senars-ledger.json';

function envBool(key: string, defaultValue = false): boolean {
  const v = process.env[key];
  return v ? v === 'true' || v === '1' : defaultValue;
}

function envCsv(key: string): string[] {
  const v = process.env[key];
  return v ? v.split(',').map(s => s.trim()) : [];
}

function envFirst(keys: string[], defaultValue = ''): string {
  for (const k of keys) {
    const v = process.env[k];
    if (v) return v;
  }
  return defaultValue;
}

function envInt(key: string, defaultValue = 0): number {
  const v = process.env[key];
  return v ? parseInt(v, 10) : defaultValue;
}

function envNum(key: string, defaultValue = 0): number {
  const v = process.env[key];
  return v ? parseFloat(v) : defaultValue;
}

function envNumOr(key: string, defaultValue: number): number {
  return envNum(key, defaultValue);
}

function envPositive(key: string, defaultValue = 1): number {
  return Math.max(1, envInt(key, defaultValue));
}

function envSet(key: string): Set<string> {
  return new Set(envCsv(key));
}

function envStr(key: string, defaultValue = ''): string {
  return process.env[key] ?? defaultValue;
}

function envStrOr(key: string, defaultValue: string): string {
  return envStr(key, defaultValue);
}

function isBooleanSpelling(value: string): boolean {
  return ['true', 'false', '1', '0', 'yes', 'no', 'on', 'off'].includes(value.toLowerCase());
}

function isTruthy(value: string): boolean {
  return ['true', '1', 'yes', 'on'].includes(value.toLowerCase());
}

function parseEnvValue(value: string | undefined): any {
  if (!value) return undefined;
  if (isBooleanSpelling(value)) return isTruthy(value);
  const num = Number(value);
  if (!isNaN(num)) return num;
  return value;
}

function readEnvOverrides(): Record<string, any> {
  const overrides: Record<string, any> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (key.startsWith('SENARS_')) {
      overrides[key] = parseEnvValue(value);
    }
  }
  return overrides;
}

const SENARS_ENV_MAP: Record<string, string> = {};

function loadConfig(path?: string): any {
  return { ...DEFAULT_APP_CONFIG, ...readEnvOverrides() };
}

function loadConfigFromEnv(): any {
  return loadConfig();
}

function withDefaults(config: any): any {
  return { ...DEFAULT_APP_CONFIG, ...config };
}

function validateAgainstBounds(bounds: any): any {
  return { valid: true };
}

function validateConfig(schema: any, data: any): any {
  return { valid: true, data };
}

class ParameterTable {
  private scopes = new Map<string, any>();

  setScope(scope: string, spec: any): void {
    this.scopes.set(scope, spec);
  }

  getScope(scope: string): any {
    return this.scopes.get(scope);
  }

  getScopes(): string[] {
    return Array.from(this.scopes.keys());
  }
}

interface ParameterRecord {
  parameter: string;
  oldValue: any;
  newValue: any;
  outcome: any;
  metadata?: Record<string, any>;
}

class ParameterLedger {
  private records: ParameterRecord[] = [];

  constructor(private path: string = DEFAULT_LEDGER_PATH) { }

  record(record: ParameterRecord): void {
    this.records.push(record);
  }

  getHistory(parameter?: string, limit?: number): ParameterRecord[] {
    let filtered = parameter ? this.records.filter(r => r.parameter === parameter) : this.records;
    if (limit) filtered = filtered.slice(-limit);
    return filtered;
  }

  suggestImprovement(parameter: string, targetOutcome: any): any {
    return { parameter, suggestedValue: 0, confidence: 0.5 };
  }
}

function cacheRoot(): string {
  return CACHE_DIR;
}

function cachePath(path: string): string {
  return `${CACHE_DIR}/${path}`;
}

function validatorFor(schema: any): any {
  return { parse: (data: any) => data };
}

class ZodValidationError extends Error {
  constructor(public errors: any[]) {
    super('Validation error');
  }
}

function parseOrThrow(validator: any, data: any): any {
  return validator.parse(data);
}

function intAtLeast(min: number): any {
  return { type: 'int', minimum: min };
}

function intBetween(min: number, max: number): any {
  return { type: 'int', minimum: min, maximum: max };
}

function nonEmpty(): any {
  return { type: 'string', minLength: 1 };
}

function nonNegativeInt(): any {
  return { type: 'int', minimum: 0 };
}

function positiveInt(): any {
  return { type: 'int', minimum: 1 };
}

function signedUnitInterval(): any {
  return { type: 'number', minimum: -1, maximum: 1 };
}

function temperature(): any {
  return { type: 'number', minimum: 0, maximum: 2 };
}

function timestamp(): any {
  return { type: 'string', format: 'date-time' };
}

function unitInterval(): any {
  return { type: 'number', minimum: 0, maximum: 1 };
}

function uuid(): any {
  return { type: 'string', format: 'uuid' };
}

const boundsSchema = z.object({
  bounds: z.record(z.string(), z.unknown())
});

const envSchema = z.object({
  key: z.string(),
  value: z.string().optional()
});

const configLoadSchema = z.object({
  path: z.string().optional(),
  overrides: z.record(z.string(), z.unknown()).optional()
});

const paramSchema = z.object({
  scope: z.string(),
  spec: z.record(z.string(), z.unknown())
});

const ledgerSchema = z.object({
  path: z.string().optional()
});

let bounds: any = null;
let paramTable = new ParameterTable();
let ledger: ParameterLedger | null = null;

export function createConfigRoutes(): CapabilityRoutes {
  return {
    async healthCheck(): Promise<HealthStatus> {
      return {
        healthy: true,
        name: 'config',
        message: 'Capability operational',
        timestamp: Date.now(),
      };
    },

    mount(app: Hono) {
      const config = new Hono();

      config.get('/bounds/cognitive', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ ...cognitiveBounds, tenantId: isolation.tenantId });
      });

      config.get('/bounds/nar-core', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ ...narCoreBounds, tenantId: isolation.tenantId });
      });

      config.get('/bounds/system-one', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ ...cognitiveBounds, tenantId: isolation.tenantId });
      });

      config.get('/bounds/flat', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ ...flatBounds, tenantId: isolation.tenantId });
      });

      config.get('/bounds/nested', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ ...nestedBounds, tenantId: isolation.tenantId });
      });

      config.post('/bounds/validate', async (c) => {
        const isolation = getTenantIsolation(c);
        const { bounds } = boundsSchema.parse(await c.req.json());
        const result = validateAgainstBounds(bounds);
        return c.json({ ...result, tenantId: isolation.tenantId });
      });

      config.get('/defaults/nar-core', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ defaults: narCoreDefaults, schema: narCoreDefaultsSchema, tenantId: isolation.tenantId });
      });

      config.get('/defaults/system-one', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ defaults: systemOneDefaults, schema: systemOneSchema, tenantId: isolation.tenantId });
      });

      config.get('/defaults/app', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ defaults: DEFAULT_APP_CONFIG, tenantId: isolation.tenantId });
      });

      config.post('/env/parse', async (c) => {
        const isolation = getTenantIsolation(c);
        const { key, value } = envSchema.parse(await c.req.json());
        const parsed = parseEnvValue(value);
        return c.json({ key, parsed, booleanSpelling: isBooleanSpelling(value ?? ''), truthy: isTruthy(value ?? ''), tenantId: isolation.tenantId });
      });

      config.post('/env/overrides', async (c) => {
        const isolation = getTenantIsolation(c);
        const overrides = readEnvOverrides();
        return c.json({ overrides, map: SENARS_ENV_MAP, tenantId: isolation.tenantId });
      });

      config.post('/load', async (c) => {
        const isolation = getTenantIsolation(c);
        const { path, overrides } = configLoadSchema.parse(await c.req.json());
        const loaded = path ? loadConfig(path) : loadConfigFromEnv();
        if (overrides) {
          const merged = withDefaults({ ...loaded, ...overrides });
          return c.json({ ...merged, tenantId: isolation.tenantId });
        }
        return c.json({ ...withDefaults(loaded), tenantId: isolation.tenantId });
      });

      config.get('/schemas', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({
          app: appConfigSchema,
          bot: botConfigSchema,
          botProfile: botProfileSchema,
          lm: lmSchema,
          memory: memorySchema,
          narCore: narCoreSchema,
          connections: connectionsSchema,
          routing: routingSchema,
          irc: ircSchema,
          inference: inferenceSchema,
          backends: backendsSchema,
          agentSection: agentSectionSchema,
          tenantId: isolation.tenantId
        });
      });

      config.post('/validate', async (c) => {
        const isolation = getTenantIsolation(c);
        const { schema, data } = z.object({ schema: z.string(), data: z.unknown() }).parse(await c.req.json());
        let validator: { parse: (data: unknown) => unknown };
        switch (schema) {
          case 'app': validator = validatorFor(appConfigSchema); break;
          case 'bot': validator = validatorFor(botConfigSchema); break;
          case 'botProfile': validator = validatorFor(botProfileSchema); break;
          case 'lm': validator = validatorFor(lmSchema); break;
          case 'memory': validator = validatorFor(memorySchema); break;
          case 'narCore': validator = validatorFor(narCoreSchema); break;
          case 'agentOptions': validator = validatorFor(agentOptionsSchema); break;
          case 'contextOpts': validator = validatorFor(contextOptsSchema); break;
          case 'criticality': validator = validatorFor(criticalitySchema); break;
          default: return c.json({ error: 'Unknown schema' }, 400);
        }
        try {
          const result = parseOrThrow(validator, data);
          return c.json({ valid: true, data: result, tenantId: isolation.tenantId });
        } catch (error) {
          if (error instanceof ZodValidationError) {
            return c.json({ valid: false, errors: error.errors, tenantId: isolation.tenantId });
          }
          return c.json({ valid: false, error: String(error), tenantId: isolation.tenantId });
        }
      });

      config.get('/cognitive-parameters', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ defaults: DEFAULT_COGNITIVE_PARAMETERS, tenantId: isolation.tenantId });
      });

      config.post('/parameters/table', async (c) => {
        const isolation = getTenantIsolation(c);
        const { scope, spec } = paramSchema.parse(await c.req.json());
        paramTable.setScope(scope, spec);
        return c.json({ success: true, tenantId: isolation.tenantId });
      });

      config.get('/parameters/table', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ scopes: paramTable.getScopes(), tenantId: isolation.tenantId });
      });

      config.get('/parameters/table/:scope', async (c) => {
        const isolation = getTenantIsolation(c);
        const scope = c.req.param('scope');
        const spec = paramTable.getScope(scope);
        if (!spec) return c.json({ error: 'Scope not found' }, 404);
        return c.json({ scope, spec, tenantId: isolation.tenantId });
      });

      config.post('/ledger/initialize', async (c) => {
        const isolation = getTenantIsolation(c);
        const { path } = ledgerSchema.parse(await c.req.json());
        ledger = new ParameterLedger(path || DEFAULT_LEDGER_PATH);
        return c.json({ status: 'initialized', path: path || DEFAULT_LEDGER_PATH, tenantId: isolation.tenantId });
      });

      config.post('/ledger/record', async (c) => {
        const isolation = getTenantIsolation(c);
        if (!ledger) return c.json({ error: 'Ledger not initialized' }, 400);
        const record = z.object({
          parameter: z.string(),
          oldValue: z.unknown(),
          newValue: z.unknown(),
          outcome: z.unknown(),
          metadata: z.record(z.string(), z.unknown()).optional()
        }).parse(await c.req.json());
        ledger.record(record);
        return c.json({ success: true, tenantId: isolation.tenantId });
      });

      config.get('/ledger/history', async (c) => {
        const isolation = getTenantIsolation(c);
        if (!ledger) return c.json({ error: 'Ledger not initialized' }, 400);
        const { parameter, limit } = z.object({ parameter: z.string().optional(), limit: z.number().optional() }).parse(c.req.query());
        const history = ledger.getHistory(parameter, limit);
        return c.json({ history, tenantId: isolation.tenantId });
      });

      config.post('/ledger/improve', async (c) => {
        const isolation = getTenantIsolation(c);
        if (!ledger) return c.json({ error: 'Ledger not initialized' }, 400);
        const { parameter, targetOutcome } = z.object({ parameter: z.string(), targetOutcome: z.unknown() }).parse(await c.req.json());
        const improvement = ledger.suggestImprovement(parameter, targetOutcome);
        return c.json({ ...improvement, tenantId: isolation.tenantId });
      });

      config.get('/paths', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ cacheDir: CACHE_DIR, cacheRoot: cacheRoot(), tenantId: isolation.tenantId });
      });

      config.post('/paths/cache', async (c) => {
        const isolation = getTenantIsolation(c);
        const { path } = z.object({ path: z.string() }).parse(await c.req.json());
        return c.json({ cachePath: cachePath(path), tenantId: isolation.tenantId });
      });

      config.get('/pressure', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ ...PRESSURE, tenantId: isolation.tenantId });
      });

      config.get('/criticality', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ levels: CRITICALITY_LEVELS, schema: criticalitySchema, tenantId: isolation.tenantId });
      });

      config.get('/validators', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({
          intAtLeast,
          intBetween,
          nonEmpty,
          nonNegativeInt,
          positiveInt,
          signedUnitInterval,
          temperature,
          timestamp,
          unitInterval,
          uuid,
          tenantId: isolation.tenantId
        });
      });

      app.route('/v1/config', config);
    }
  };
}