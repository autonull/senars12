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
  MCPToolResult,
  ReadResourceParams,
  ReadResourceResult,
  MCPPromptResult,
} from './types';



/** Structural view of the generated server the core tools need. */
export interface CoreToolServer {
  readonly config: { readonly protocolVersion: string; readonly name: string; readonly version: string; readonly capabilities: unknown };
  readonly server: { readonly tools: Map<string, unknown>; readonly resources: Map<string, unknown>; readonly prompts: Map<string, unknown> };
  readonly logReferences: Map<string, unknown>;
  registerTool(tool: unknown): void;
  isLongRunningTool(name: string): boolean;
  createTask(tool: string, args: Record<string, unknown>, ttlMs?: number): unknown;
  getTask(id: string): unknown;
  updateTask(id: string, update: unknown): unknown;
  storeLogReference(uri: string, data: unknown): void;
}

/** Register the standard MCP protocol tools on the server. */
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

    // List tools
    server.registerTool({
      name: 'tools/list',
      description: 'List available tools',
      inputSchema: { type: 'object', properties: { cursor: { type: 'string' } }, required: [] },
      handler: async (args: Record<string, unknown>) => {
        const params = args as ListToolsParams;
        const tools = Array.from(server.server.tools.values());
        const cursor = params.cursor ? parseInt(params.cursor, 10) : 0;
        const pageSize = 50;
        const pageTools = tools.slice(cursor, cursor + pageSize);
        const result: ListToolsResult = {
          tools: pageTools,
          nextCursor: cursor + pageSize < tools.length ? String(cursor + pageSize) : undefined,
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      },
    });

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
        if (!tool) {
          return {
            content: [{ type: 'text', text: `Tool not found: ${params.name}` }],
            isError: true,
          };
        }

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

    // List resources
    server.registerTool({
      name: 'resources/list',
      description: 'List available resources',
      inputSchema: { type: 'object', properties: { cursor: { type: 'string' } }, required: [] },
      handler: async (args: Record<string, unknown>) => {
        const params = args as ListResourcesParams;
        const resources = Array.from(server.server.resources.values());
        const cursor = params.cursor ? parseInt(params.cursor, 10) : 0;
        const pageSize = 50;
        const pageResources = resources.slice(cursor, cursor + pageSize);
        const result: ListResourcesResult = {
          resources: pageResources,
          nextCursor: cursor + pageSize < resources.length ? String(cursor + pageSize) : undefined,
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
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
        if (!resource) {
          return {
            content: [{ type: 'text', text: `Resource not found: ${params.uri}` }],
            isError: true,
          };
        }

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

    // List prompts
    server.registerTool({
      name: 'prompts/list',
      description: 'List available prompts',
      inputSchema: { type: 'object', properties: { cursor: { type: 'string' } }, required: [] },
      handler: async (args: Record<string, unknown>) => {
        const params = args as unknown as ListPromptsParams;
        const prompts = Array.from(server.server.prompts.values());
        const cursor = params.cursor ? parseInt(params.cursor, 10) : 0;
        const pageSize = 50;
        const pagePrompts = prompts.slice(cursor, cursor + pageSize);
        const result: ListPromptsResult = {
          prompts: pagePrompts,
          nextCursor: cursor + pageSize < prompts.length ? String(cursor + pageSize) : undefined,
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
        if (!prompt) {
          return {
            content: [{ type: 'text', text: `Prompt not found: ${params.name}` }],
            isError: true,
          };
        }
        const result: MCPPromptResult = await prompt.handler(params.arguments ?? {});
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      },
    });
}
