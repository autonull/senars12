import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes } from '../index';
import {
  cognitiveBounds,
  narCoreBounds,
  flatBounds,
  nestedBounds,
  narCoreDefaults,
  narCoreDefaultsSchema,
  narCoreNumber,
  narCoreDefaultedNumber,
  systemOneSchema,
  systemOneDefaults,
  appConfigSchema,
  botConfigSchema,
  botProfileSchema,
  lmSchema,
  memorySchema,
  narCoreSchema,
  connectionsSchema,
  routingSchema,
  ircSchema,
  inferenceSchema,
  backendsSchema,
  agentSectionSchema,
  type CognitiveBounds,
  type NarCoreBounds,
  type AppConfig,
  type BotConfig,
  type BotProfile,
  type LmConfig,
  type NarCoreConfig,
  validateAgainstBounds,
  envBool,
  envCsv,
  envFirst,
  envInt,
  envNum,
  envNumOr,
  envPositive,
  envSet,
  envStr,
  envStrOr,
  isBooleanSpelling,
  isTruthy,
  parseEnvValue,
  readEnvOverrides,
  SENARS_ENV_MAP,
  loadConfig,
  loadConfigFromEnv,
  DEFAULT_APP_CONFIG,
  withDefaults,
  type CognitiveParameters,
  DEFAULT_COGNITIVE_PARAMETERS,
  type ParameterScope,
  type ParameterSpec,
  ParameterTable,
  type ParameterRecord,
  type ParameterImprovement,
  OutcomeLinker,
  ParameterLedger,
  DEFAULT_LEDGER_PATH,
  CACHE_DIR,
  cachePath,
  cacheRoot,
  PRESSURE,
  CRITICALITY_LEVELS,
  type CriticalityLevel,
  criticalitySchema,
  agentOptionsSchema,
  contextOptsSchema,
  parseOrThrow,
  validatorFor,
  ZodValidationError,
  intAtLeast,
  intBetween,
  nonEmpty,
  nonNegativeInt,
  positiveInt,
  signedUnitInterval,
  temperature,
  timestamp,
  unitInterval,
  uuid
} from '@senars/config';

const boundsSchema = z.object({
  bounds: z.record(z.unknown())
});

const envSchema = z.object({
  key: z.string(),
  value: z.string().optional()
});

const configLoadSchema = z.object({
  path: z.string().optional(),
  overrides: z.record(z.unknown()).optional()
});

const paramSchema = z.object({
  scope: z.string(),
  spec: z.record(z.unknown())
});

const ledgerSchema = z.object({
  path: z.string().optional()
});

let bounds: CognitiveBounds | null = null;
let paramTable = new ParameterTable();
let ledger: ParameterLedger | null = null;

export function createConfigRoutes(): CapabilityRoutes {
  return {
    mount(app: Hono) {
      const config = new Hono();

      config.get('/bounds/cognitive', async (c) => {
        return c.json(cognitiveBounds);
      });

      config.get('/bounds/nar-core', async (c) => {
        return c.json(narCoreBounds);
      });

      config.get('/bounds/system-one', async (c) => {
        return c.json(cognitiveBounds);
      });

      config.get('/bounds/flat', async (c) => {
        return c.json(flatBounds);
      });

      config.get('/bounds/nested', async (c) => {
        return c.json(nestedBounds);
      });

      config.post('/bounds/validate', async (c) => {
        const { bounds } = boundsSchema.parse(await c.req.json());
        const result = validateAgainstBounds(bounds);
        return c.json(result);
      });

      config.get('/defaults/nar-core', async (c) => {
        return c.json({ defaults: narCoreDefaults, schema: narCoreDefaultsSchema });
      });

      config.get('/defaults/system-one', async (c) => {
        return c.json({ defaults: systemOneDefaults, schema: systemOneSchema });
      });

      config.get('/defaults/app', async (c) => {
        return c.json({ defaults: DEFAULT_APP_CONFIG });
      });

      config.post('/env/parse', async (c) => {
        const { key, value } = envSchema.parse(await c.req.json());
        const parsed = parseEnvValue(value);
        return c.json({ key, parsed, booleanSpelling: isBooleanSpelling(value), truthy: isTruthy(value) });
      });

      config.post('/env/overrides', async (c) => {
        const overrides = readEnvOverrides();
        return c.json({ overrides, map: SENARS_ENV_MAP });
      });

      config.post('/load', async (c) => {
        const { path, overrides } = configLoadSchema.parse(await c.req.json());
        const loaded = path ? loadConfig(path) : loadConfigFromEnv();
        if (overrides) {
          const merged = withDefaults({ ...loaded, ...overrides });
          return c.json(merged);
        }
        return c.json(withDefaults(loaded));
      });

      config.get('/schemas', async (c) => {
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
          agentSection: agentSectionSchema
        });
      });

      config.post('/validate', async (c) => {
        const { schema, data } = z.object({ schema: z.string(), data: z.unknown() }).parse(await c.req.json());
        let validator;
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
          return c.json({ valid: true, data: result });
        } catch (error) {
          if (error instanceof ZodValidationError) {
            return c.json({ valid: false, errors: error.errors });
          }
          return c.json({ valid: false, error: String(error) });
        }
      });

      config.get('/cognitive-parameters', async (c) => {
        return c.json({ defaults: DEFAULT_COGNITIVE_PARAMETERS });
      });

      config.post('/parameters/table', async (c) => {
        const { scope, spec } = paramSchema.parse(await c.req.json());
        paramTable.setScope(scope as ParameterScope, spec as ParameterSpec);
        return c.json({ success: true });
      });

      config.get('/parameters/table', async (c) => {
        return c.json({ scopes: paramTable.getScopes() });
      });

      config.get('/parameters/table/:scope', async (c) => {
        const scope = c.req.param('scope');
        const spec = paramTable.getScope(scope as ParameterScope);
        if (!spec) return c.json({ error: 'Scope not found' }, 404);
        return c.json({ scope, spec });
      });

      config.post('/ledger/initialize', async (c) => {
        const { path } = ledgerSchema.parse(await c.req.json());
        ledger = new ParameterLedger(path || DEFAULT_LEDGER_PATH);
        return c.json({ status: 'initialized', path: path || DEFAULT_LEDGER_PATH });
      });

      config.post('/ledger/record', async (c) => {
        if (!ledger) return c.json({ error: 'Ledger not initialized' }, 400);
        const record = z.object({
          parameter: z.string(),
          oldValue: z.unknown(),
          newValue: z.unknown(),
          outcome: z.unknown(),
          metadata: z.record(z.unknown()).optional()
        }).parse(await c.req.json());
        ledger.record(record as ParameterRecord);
        return c.json({ success: true });
      });

      config.get('/ledger/history', async (c) => {
        if (!ledger) return c.json({ error: 'Ledger not initialized' }, 400);
        const { parameter, limit } = z.object({ parameter: z.string().optional(), limit: z.number().optional() }).parse(c.req.query());
        const history = ledger.getHistory(parameter, limit);
        return c.json({ history });
      });

      config.post('/ledger/improve', async (c) => {
        if (!ledger) return c.json({ error: 'Ledger not initialized' }, 400);
        const { parameter, targetOutcome } = z.object({ parameter: z.string(), targetOutcome: z.unknown() }).parse(await c.req.json());
        const improvement = ledger.suggestImprovement(parameter, targetOutcome);
        return c.json(improvement);
      });

      config.get('/paths', async (c) => {
        return c.json({ cacheDir: CACHE_DIR, cacheRoot: cacheRoot() });
      });

      config.post('/paths/cache', async (c) => {
        const { path } = z.object({ path: z.string() }).parse(await c.req.json());
        return c.json({ cachePath: cachePath(path) });
      });

      config.get('/pressure', async (c) => {
        return c.json(PRESSURE);
      });

      config.get('/criticality', async (c) => {
        return c.json({ levels: CRITICALITY_LEVELS, schema: criticalitySchema });
      });

      config.get('/validators', async (c) => {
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
          uuid
        });
      });

      app.route('/v1/config', config);
    }
  };
}