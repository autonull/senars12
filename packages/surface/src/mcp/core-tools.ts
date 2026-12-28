/**
 * Core MCP Tools — the standard MCP protocol tools (initialize, tools/*, resources/*, prompts/*).
 */

import type {
  CallToolParams,
  GetPromptParams,
  InitializeParams,
  InitializeResult,
  ListPromptsParams,
  ListPromptsResult,
  ListResourcesParams,
  ListResourcesResult,
  ListToolsParams,
  ListToolsResult,
  MCPResource,
  MCPTask,
  MCPTool,
  MCPToolResult,
  ReadResourceParams,
  ReadResourceResult,
  MCPPromptResult,
} from './types';
import type { GeneratedMCPServerConfig } from './generated-server';
import type { MCPServer } from './types';



/** Structural view of the generated server the core tools need. */
export interface CoreToolServer {
  readonly config: GeneratedMCPServerConfig;
  readonly server: MCPServer;
  readonly logReferences: Map<string, unknown>;
  registerTool(tool: MCPTool): void;
  isLongRunningTool(name: string): boolean;
  createTask(tool: string, args: Record<string, unknown>, ttlMs?: number): MCPTask;
  getTask(id: string): MCPTask | undefined;
  updateTask(
    id: string,
    update: { status?: string; result?: unknown; error?: string }
  ): MCPTask | undefined;
  storeLogReference(uri: string, data: unknown): void;
}

/** Register the standard MCP protocol tools on the server. */

/** Format a paginated MCP collection as a text content result. */
function paginatedResult<T>(
  items: readonly T[],
  cursor: number,
  pageSize: number,
  key: string
): { content: Array<{ type: 'text'; text: string }> } {
  const result = {
    [key]: items.slice(cursor, cursor + pageSize),
    nextCursor: cursor + pageSize < items.length ? String(cursor + pageSize) : undefined,
  };
  return { content: [{ type: 'text', text: JSON.stringify(result) }] };
}

/** Register one paginated list tool (tools/resources/prompts/list). */
function registerListTool(
  server: CoreToolServer,
  name: 'tools/list' | 'resources/list' | 'prompts/list',
  description: string,
  key: 'tools' | 'resources' | 'prompts',
  items: () => readonly unknown[]
): void {
  server.registerTool({
    name,
    description,
    inputSchema: { type: 'object', properties: { cursor: { type: 'string' } }, required: [] },
    handler: async (args: Record<string, unknown>) => {
      const cursor = (args.cursor ? parseInt(String(args.cursor), 10) : 0) ?? 0;
      return paginatedResult(items(), cursor, 50, key);
    },
  });
}

/** Not-found result for a named MCP resource. */
function notFound(kind: string, name: string): { content: Array<{ type: 'text'; text: string }>; isError: true } {
  return { content: [{ type: 'text', text: `${kind} not found: ${name}` }], isError: true };
}

export function registerCoreTools(server: CoreToolServer): void {
    server.registerTool({
      name: 'initialize',
      description: 'Initialize the MCP connection',
      inputSchema: {
        type: 'object',
        properties: {
          protocolVersion: { type: 'string' },
          capabilities: { type: 'object' },
          clientInfo: {
            type: 'object',
            properties: { name: { type: 'string' }, version: { type: 'string' } },
          },
        },
        required: ['protocolVersion', 'capabilities', 'clientInfo'],
      },
      handler: async (args: Record<string, unknown>) => {
        const params = args as unknown as InitializeParams;
        const result: InitializeResult = {
          protocolVersion: server.config.protocolVersion,
          capabilities: server.config.capabilities,
          serverInfo: { name: server.config.name, version: server.config.version },
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      },
    });

    registerListTool(server, 'tools/list', 'List available tools', 'tools', () =>
      Array.from(server.server.tools.values())
    );
    registerListTool(server, 'resources/list', 'List available resources', 'resources', () =>
      Array.from(server.server.resources.values())
    );
    registerListTool(server, 'prompts/list', 'List available prompts', 'prompts', () =>
      Array.from(server.server.prompts.values())
    );

    // Call tool
    server.registerTool({
      name: 'tools/call',
      description: 'Call a tool',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          arguments: { type: 'object' },
        },
        required: ['name'],
      },
      handler: async (args: Record<string, unknown>) => {
        const params = args as unknown as CallToolParams;
        const tool = server.server.tools.get(params.name);
        if (!tool) return notFound('Tool', params.name);

        // Handle long-running tools
        if (server.isLongRunningTool.bind(server)(params.name)) {
          const task = server.createTask.bind(server)(params.name, params.arguments ?? {});
          return {
            content: [
              { type: 'text', text: JSON.stringify({ taskId: task.id, status: 'pending' }) },
            ],
          };
        }

        try {
          const result = await tool.handler(params.arguments ?? {});
          return result;
        } catch (error) {
          return {
            content: [
              {
                type: 'text',
                text: `Tool error: ${error instanceof Error ? error.message : 'Unknown'}`,
              },
            ],
            isError: true,
          };
        }
      },
    });

    // Read resource
    server.registerTool({
      name: 'resources/read',
      description: 'Read a resource',
      inputSchema: { type: 'object', properties: { uri: { type: 'string' } }, required: ['uri'] },
      handler: async (args: Record<string, unknown>) => {
        const params = args as unknown as ReadResourceParams;
        const resource = server.server.resources.get(params.uri);
        if (!resource) return notFound('Resource', params.uri);

        const logRef = server.logReferences.get(params.uri);
        const result: ReadResourceResult = {
          contents: [
            {
              uri: params.uri,
              mimeType: resource.mimeType,
              text: logRef ? JSON.stringify(logRef) : `Resource: ${resource.name}`,
            },
          ],
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      },
    });

    // Get prompt
    server.registerTool({
      name: 'prompts/get',
      description: 'Get a prompt',
      inputSchema: {
        type: 'object',
        properties: { name: { type: 'string' }, arguments: { type: 'object' } },
        required: ['name'],
      },
      handler: async (args: Record<string, unknown>) => {
        const params = args as unknown as GetPromptParams;
        const prompt = server.server.prompts.get(params.name);
        if (!prompt) return notFound('Prompt', params.name);
        const result: MCPPromptResult = await prompt.handler(params.arguments ?? {});
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      },
    });
}
