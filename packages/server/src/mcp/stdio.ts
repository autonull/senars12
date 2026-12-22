import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ToolManager, discoverTools } from '@senars/tools';
import { createLogger } from '@senars/util/logger';
import { registerBuiltinCapabilities } from '../capabilities';
import { tenantManager } from '../tenant/TenantManager';
import type { ServerConfig } from '../config';
import { z } from 'zod';

const logger = createLogger({ scope: 'server:mcp:stdio' });

let mcpServerInstance: McpServer | null = null;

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
    const schema = (tool.parameters ?? { type: 'object', properties: {} }) as unknown as Record<string, unknown>;
    const zodShape = jsonSchemaToZodShape(schema);
    
    server.registerTool(
      tool.name,
      {
        description: tool.description ?? `Execute ${tool.name}`,
        inputSchema: zodShape,
      },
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
    'tools://list',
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
    'tools://feedback',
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

  const server = new McpServer({
    name: 'senars-cognitive-kernel',
    version: '0.1.0',
  });

  registerMcpTools(server, toolManager);
  registerMcpResources(server, toolManager);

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