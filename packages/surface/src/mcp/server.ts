/**
 * MCP Server — generated Model Context Protocol server.
 *
 * One generated MCP surface over the same schemas as CLI/HTTP/WS.
 * MCP 2026-07-28 and 2025-era on one endpoint.
 */

import { createTaskHandle, getTaskHandle, updateTaskHandle } from './tasks';
import type { MCPPrompt, MCPResource, MCPServer, MCPServerConfig, MCPTask, MCPTool } from './types';

/** Create MCP server. */
export function createMCPServer(config: MCPServerConfig): MCPServer {
  return {
    config,
    tools: new Map(),
    resources: new Map(),
    prompts: new Map(),
    tasks: new Map(),
  };
}

/** Register a tool. */
export function registerTool(server: MCPServer, tool: MCPTool): void {
  server.tools.set(tool.name, tool);
}

/** Register a resource on server. */
export function registerMCPResource(server: MCPServer, resource: MCPResource): void {
  server.resources.set(resource.uri, resource);
}

/** Register a prompt. */
export function registerPrompt(server: MCPServer, prompt: MCPPrompt): void {
  server.prompts.set(prompt.name, prompt);
}

/** Create task handle for long-running operation. */
export function createTask(
  server: MCPServer,
  tool: string,
  arguments_: Record<string, unknown>,
  ttlMs = 300000
): MCPTask {
  return createTaskHandle(server, tool, arguments_, ttlMs);
}

/** Get task. */
export function getTask(server: MCPServer, id: string): MCPTask | undefined {
  return getTaskHandle(server, id);
}

/** Update task status. */
export function updateTask(
  server: MCPServer,
  id: string,
  updates: Partial<Pick<MCPTask, 'status' | 'result' | 'error'>>
): MCPTask | undefined {
  return updateTaskHandle(server, id, updates);
}

/** Clean expired tasks. */
export function cleanTasks(server: MCPServer): number {
  const now = Date.now();
  let cleaned = 0;
  for (const [id, task] of server.tasks) {
    if (now - task.createdAt > task.ttlMs) {
      server.tasks.delete(id);
      cleaned++;
    }
  }
  return cleaned;
}
