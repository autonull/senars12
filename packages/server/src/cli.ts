import { startServer } from './index';

const config = {
  port: Number(process.env.PORT) || 3000,
  wsPort: Number(process.env.WS_PORT) || 3001,
  mcpPort: Number(process.env.MCP_PORT) || 3002,
  metricsPort: Number(process.env.METRICS_PORT) || 9090,
  apiKey: process.env.API_KEY
};

await startServer(config);