/**
 * MCP Server — generated Model Context Protocol server.
 *
 * One generated MCP surface over the same schemas as CLI/HTTP/WS.
 * MCP 2026-07-28 and 2025-era on one endpoint.
 */

import type { GameConfig, GamePack } from '@senars/games/index';
import { createTaskHandle } from './tasks';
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
  return server.tasks.get(id);
}

/** Update task status. */
export function updateTask(
  server: MCPServer,
  id: string,
  updates: Partial<Pick<MCPTask, 'status' | 'result' | 'error'>>
): MCPTask | undefined {
  const task = server.tasks.get(id);
  if (!task) return undefined;

  const updated = { ...task, ...updates, updatedAt: Date.now() };
  server.tasks.set(id, updated);
  return updated;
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

/** Generate MCP tools from game/pack schemas. */
export function generateToolsFromGames(
  games: GameConfig[],
  packs: GamePack[]
): MCPTool[] {
  const tools: MCPTool[] = [];

  // Game tools
  tools.push({
    name: 'game.list',
    description: 'List available games',
    inputSchema: {
      type: 'object',
      properties: {},
      required: [],
    },
    handler: async () => ({
      content: [
        {
          type: 'text',
          text: JSON.stringify(games.map((g) => ({ id: g.id, name: g.name, kind: g.kind }))),
        },
      ],
    }),
  });

  tools.push({
    name: 'game.run',
    description: 'Run a game episode',
    inputSchema: {
      type: 'object',
      properties: {
        gameId: { type: 'string' },
        seed: { type: 'number' },
        maxSteps: { type: 'number' },
      },
      required: ['gameId'],
    },
    handler: async (args: Record<string, unknown>) => {
      const gameId = args.gameId as string;
      const seed = args.seed as number | undefined;
      const maxSteps = args.maxSteps as number | undefined;
      const game = games.find((g) => g.id === gameId);
      if (!game) {
        return {
          content: [{ type: 'text', text: `Game not found: ${gameId}` }],
          isError: true,
        };
      }
      return {
        content: [
          { type: 'text', text: JSON.stringify({ gameId, seed: seed ?? game.seed }) },
        ],
      };
    },
  });

  // Pack tools
  tools.push({
    name: 'pack.list',
    description: 'List available game packs',
    inputSchema: {
      type: 'object',
      properties: {},
      required: [],
    },
    handler: async () => ({
      content: [
        { type: 'text', text: JSON.stringify(packs.map((p) => ({ id: p.id, games: p.order }))) },
      ],
    }),
  });

  tools.push({
    name: 'pack.run',
    description: 'Run a game pack curriculum',
    inputSchema: {
      type: 'object',
      properties: {
        packId: { type: 'string' },
        seeds: { type: 'array', items: { type: 'number' } },
      },
      required: ['packId'],
    },
    handler: async (args: Record<string, unknown>) => {
      const packId = args.packId as string;
      const seeds = args.seeds as number[] | undefined;
      const pack = packs.find((p) => p.id === packId);
      if (!pack) {
        return { content: [{ type: 'text', text: `Pack not found: ${packId}` }], isError: true };
      }
      return {
        content: [{ type: 'text', text: JSON.stringify({ packId, seeds: seeds ?? [42] }) }],
      };
    },
  });

  // Scorecard tools
  tools.push({
    name: 'scorecard.get',
    description: 'Get scorecard for game or pack',
    inputSchema: {
      type: 'object',
      properties: {
        targetId: { type: 'string' },
        targetKind: { type: 'string', enum: ['game', 'pack'] },
      },
      required: ['targetId', 'targetKind'],
    },
    handler: async (args: Record<string, unknown>) => {
      const targetId = args.targetId as string;
      const targetKind = args.targetKind as 'game' | 'pack';
      return {
        content: [{ type: 'text', text: JSON.stringify({ targetId, targetKind, metrics: {} }) }],
      };
    },
  });

  return tools;
}

/** Generate MCP resources from games. */
export function generateResourcesFromGames(
  games: GameConfig[],
  packs: GamePack[]
): MCPResource[] {
  const resources: MCPResource[] = [];

  // Game resources
  for (const game of games) {
    resources.push({
      uri: `game://${game.id}`,
      name: game.name,
      description: `Game: ${game.name} (${game.kind})`,
      mimeType: 'application/json',
    });
  }

  // Pack resources
  for (const pack of packs) {
    resources.push({
      uri: `pack://${pack.id}`,
      name: pack.id,
      description: `Pack: ${pack.id} (${pack.games.length} games)`,
      mimeType: 'application/json',
    });
  }

  return resources;
}