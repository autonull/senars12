import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import { ToolManager } from '@senars/tools/impls/ToolManager';
import { createLogger } from '@senars/util/logger';
import { createServer as createHttpServer, IncomingMessage, ServerResponse } from 'http';
import { parse } from 'url';
import { z } from 'zod';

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
function jsonSchemaToZodShape(schema: Record<string, unknown>): Record<string, z.ZodTypeAny> {
  const properties = (schema.properties as Record<string, unknown>) ?? {};
  const required = (schema.required as string[]) ?? [];
  const shape: Record<string, z.ZodTypeAny> = {};
  
  for (const [key, propSchema] of Object.entries(properties)) {
    const prop = propSchema as Record<string, unknown>;
    const type = prop.type as string;
    let zodType: z.ZodTypeAny;
    
    switch (type) {
      case 'string':
        zodType = z.string();
        if (prop.enum) zodType = z.enum(prop.enum as [string, ...string[]]);
        break;
      case 'number':
      case 'integer':
        zodType = z.number();
        break;
      case 'boolean':
        zodType = z.boolean();
        break;
      case 'array':
        zodType = z.array(z.unknown());
        break;
      case 'object':
        zodType = z.record(z.string(), z.unknown());
        break;
      default:
        zodType = z.unknown();
    }
    
    if (!required.includes(key)) {
      zodType = zodType.optional();
    }
    
    shape[key] = zodType;
  }
  
  return shape;
}

function registerMcpTools(server: McpServer, toolManager: ToolManager): void {
  const tools = toolManager.list();
  
  for (const tool of tools) {
    const schema = (tool.parameters ?? { type: 'object', properties: {} }) as Record<string, unknown>;
    const zodShape = jsonSchemaToZodShape(schema);
    
    server.tool(
      tool.name,
      tool.description ?? `Execute ${tool.name}`,
      zodShape,
      async (args: Record<string, unknown>) => {
        try {
          const result = await toolManager.execute(tool.name, args);
          if (result.success) {
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(result.content, null, 2),
                },
              ],
            };
          } else {
            return {
              content: [
                {
                  type: 'text',
                  text: `Error: ${result.error ?? 'Unknown error'}`,
                },
              ],
              isError: true,
            };
          }
        } catch (error) {
          logger.error(`MCP tool ${tool.name} failed`, error);
          return {
            content: [
              {
                type: 'text',
                text: `Error: ${error instanceof Error ? error.message : String(error)}`,
              },
            ],
            isError: true,
          };
        }
      }
    );
  }
  
  logger.info('MCP tools registered', { count: tools.length });
}

function registerMcpResources(server: McpServer, toolManager: ToolManager): void {
  server.resource(
    'tools://list',
    new ResourceTemplate('tools://list', { list: undefined }),
    async () => {
      const tools = toolManager.list();
      return {
        contents: [
          {
            uri: 'tools://list',
            text: JSON.stringify(
              tools.map(t => ({
                name: t.name,
                description: t.description,
                parameters: t.parameters,
                capabilities: t.capabilities,
                tags: t.tags,
              })),
              null,
              2
            ),
            mimeType: 'application/json',
          },
        ],
      };
    }
  );

  server.resource(
    'tools://feedback',
    new ResourceTemplate('tools://feedback', { list: undefined }),
    async () => {
      const feedback = toolManager.getAllFeedback();
      return {
        contents: [
          {
            uri: 'tools://feedback',
            text: JSON.stringify(feedback, null, 2),
            mimeType: 'application/json',
          },
        ],
      };
    }
  );
}

export async function createMcpServer(config: McpServerConfig): Promise<McpServer> {
  const server = new McpServer({
    name: 'senars-cognitive-kernel',
    version: '0.1.0',
    capabilities: {
      tools: {},
      resources: {},
      prompts: {},
    },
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

export async function startMcpStdioServer(config: McpServerConfig): Promise<void> {
  const server = await createMcpServer(config);
  
  const transport = new StdioServerTransport();
  await server.connect(transport);
  
  logger.info('MCP stdio server started');
}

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