import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ToolManager, discoverTools } from '@senars/tools';
import { createLogger } from '@senars/util/logger';
import { registerBuiltinCapabilities } from '../capabilities';
import { TenantManager } from '../tenant/TenantManager';
import type { ServerConfig } from '../config';

const logger = createLogger({ scope: 'server:mcp:stdio' });

let mcpServerInstance: McpServer | null = null;

function jsonSchemaToZodShape(schema: Record<string, unknown>): Record<string, import('zod').ZodTypeAny> {
  const properties = (schema.properties as Record<string, unknown>) ?? {};
  const required = (schema.required as string[]) ?? [];
  const shape: Record<string, import('zod').ZodTypeAny> = {};
  
  for (const [key, propSchema] of Object.entries(properties)) {
    const prop = propSchema as Record<string, unknown>;
    const type = prop.type as string;
    let zodType: import('zod').ZodTypeAny;
    
    switch (type) {
      case 'string':
        zodType = import('zod').z.string();
        if (prop.enum) zodType = import('zod').z.enum(prop.enum as [string, ...string[]]);
        break;
      case 'number':
      case 'integer':
        zodType = import('zod').z.number();
        break;
      case 'boolean':
        zodType = import('zod').z.boolean();
        break;
      case 'array':
        zodType = import('zod').z.array(import('zod').z.unknown());
        break;
      case 'object':
        zodType = import('zod').z.record(import('zod').z.string(), import('zod').z.unknown());
        break;
      default:
        zodType = import('zod').z.unknown();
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
    { list: undefined },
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
    { list: undefined },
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

  const tenantManager = TenantManager.getInstance();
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
    capabilities: {
      tools: {},
      resources: {},
      prompts: {},
    },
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