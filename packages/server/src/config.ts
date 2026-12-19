import { z } from 'zod';
import { createLogger } from '@senars/util/logger';

const logger = createLogger({ scope: 'server:config' });

export const ServerConfigSchema = z.object({
  port: z.coerce.number().int().min(1).max(65535).default(3000),
  wsPort: z.coerce.number().int().min(1).max(65535).default(3001),
  mcpPort: z.coerce.number().int().min(1).max(65535).default(3002),
  metricsPort: z.coerce.number().int().min(1).max(65535).default(9090),
  apiKey: z.string().optional(),
  otel: z.object({
    serviceName: z.string().default('senars-server'),
    otlpEndpoint: z.string().url().optional(),
    enabled: z.coerce.boolean().default(true),
  }).optional(),
});

export type ServerConfig = z.infer<typeof ServerConfigSchema>;

export function validateConfig(config: unknown): ServerConfig {
  const result = ServerConfigSchema.safeParse(config);
  if (!result.success) {
    const errors = result.error.flatten();
    const message = `Invalid server configuration:\n${JSON.stringify(errors.fieldErrors, null, 2)}`;
    logger.error(message);
    throw new Error(message);
  }
  return result.data;
}

export function loadConfigFromEnv(): ServerConfig {
  const rawConfig = {
    port: process.env.PORT,
    wsPort: process.env.WS_PORT,
    mcpPort: process.env.MCP_PORT,
    metricsPort: process.env.METRICS_PORT,
    apiKey: process.env.API_KEY,
    otel: {
      serviceName: process.env.OTEL_SERVICE_NAME,
      otlpEndpoint: process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
      enabled: process.env.OTEL_ENABLED,
    },
  };
  return validateConfig(rawConfig);
}