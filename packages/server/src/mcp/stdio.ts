import { createMcpKernelServer, registerMcpResources, registerMcpTools } from './shared';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ToolManager, discoverTools } from '@senars/tools';
import { createLogger } from '@senars/util/logger';
import { registerBuiltinCapabilities } from '../capabilities';
import { tenantManager } from '../tenant/TenantManager';
import type { ServerConfig } from '../config';

const logger = createLogger({ scope: 'server:mcp:stdio' });

let mcpServerInstance: McpServer | null = null;

export async function startMcpStdioServer(config: ServerConfig): Promise<void> {
  logger.info('Starting MCP stdio server...');

  if (!tenantManager.getTenant('default')) {
    tenantManager.createTenant({ id: 'default', profile: 'agent' });
  }

  try {
    await registerBuiltinCapabilities();
  } catch (error) {
    logger.error('Failed to register capabilities', error);
  }

  const toolManager = new ToolManager({ sandboxMode: true });
  const discoveredTools = discoverTools();
  for (const tool of discoveredTools) {
    toolManager.register(tool);
  }
  logger.info('Tools registered', { count: discoveredTools.length });

  const server = createMcpKernelServer(toolManager);

  mcpServerInstance = server;

  const transport = new StdioServerTransport();
  await server.connect(transport);
  
  logger.info('MCP stdio server started');
}

export async function stopMcpStdioServer(): Promise<void> {
  if (mcpServerInstance) {
    await mcpServerInstance.close();
    mcpServerInstance = null;
  }
  logger.info('MCP stdio server stopped');
}

export function getMcpStdioServer(): McpServer | null {
  return mcpServerInstance;
}