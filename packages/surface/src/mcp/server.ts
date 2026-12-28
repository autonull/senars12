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

/** Register an item keyed by `keyOf` into `map`. */
function registerByKey<K, M extends Map<string, K>>(
  map: M,
  item: K,
  keyOf: (k: K) => string
): void {
  map.set(keyOf(item), item);
}

/** Register a tool. */
export function registerTool(server: MCPServer, tool: MCPTool): void {
  registerByKey(server.tools, tool, (t) => t.name);
}

/** Register a resource on server. */
export function registerMCPResource(server: MCPServer, resource: MCPResource): void {
  registerByKey(server.resources, resource, (r) => r.uri);
}

/** Register a prompt. */
export function registerPrompt(server: MCPServer, prompt: MCPPrompt): void {
  registerByKey(server.prompts, prompt, (p) => p.name);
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
