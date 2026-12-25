import { createMcpKernelServer, registerMcpResources, registerMcpTools } from './shared';
import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import { ToolManager } from '@senars/tools/impls/ToolManager';
import { createLogger } from '@senars/util/logger';
import { createServer as createHttpServer, IncomingMessage, ServerResponse } from 'http';
import { parse } from 'url';

const logger = createLogger({ scope: 'server:mcp' });

export interface McpServerConfig {
  port: number;
  toolManager: ToolManager;
  path?: string;
}

let httpServer: ReturnType<typeof createHttpServer> | null = null;
let mcpServerInstance: McpServer | null = null;

/**
 * Convert a JSON Schema object to a Zod schema shape.
 * This is a simplified converter for common cases.
 */
export async function createMcpServer(config: McpServerConfig): Promise<McpServer> {
  const server = new McpServer({
    name: 'senars-cognitive-kernel',
    version: '0.1.0',
  });

  registerMcpTools(server, config.toolManager);
  registerMcpResources(server, config.toolManager);

  mcpServerInstance = server;
  return server;
}

export async function startMcpHttpServer(config: McpServerConfig): Promise<void> {
  const server = await createMcpServer(config);
  
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: () => `senars-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  });

  await server.connect(transport);

  httpServer = createHttpServer(async (req: IncomingMessage, res: ServerResponse) => {
    const parsedUrl = parse(req.url ?? '/', true);
    
    if (parsedUrl.pathname === config.path || parsedUrl.pathname === config.path + '/') {
      await transport.handleRequest(req, res);
    } else if (parsedUrl.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', service: 'mcp' }));
    } else {
      res.writeHead(404);
      res.end('Not found');
    }
  });

  return new Promise((resolve) => {
    httpServer!.listen(config.port, () => {
      logger.info('MCP HTTP server started', { port: config.port, path: config.path });
      resolve();
    });
  });
}

// startMcpStdioServer moved to ./stdio.ts with full capability registration

export async function stopMcpServer(): Promise<void> {
  if (mcpServerInstance) {
    await mcpServerInstance.close();
    mcpServerInstance = null;
  }
  if (httpServer) {
    httpServer.close();
    httpServer = null;
  }
  logger.info('MCP server stopped');
}

export function getMcpServer(): McpServer | null {
  return mcpServerInstance;
}