/**
 * MCP Tasks — long-running operation handles.
 *
 * No sessions; handles are log references. TTL/cacheScope lists; deterministic order.
 */

import { generateId } from '@senars/util/id';
import type { MCPServer, MCPTask } from './types';

/** Create a pending task handle and register it on `server`. Shared by every MCP surface. */
export function createTaskHandle(
  server: MCPServer,
  tool: string,
  arguments_: Record<string, unknown>,
  ttlMs = 300000
): MCPTask {
  const now = Date.now();
  const task: MCPTask = {
    id: generateId('task'),
    tool,
    arguments: arguments_,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
    ttlMs,
  };
  server.tasks.set(task.id, task);
  return task;
}

/** Get a registered task by ID. */
export function getTaskHandle(server: MCPServer, id: string): MCPTask | undefined {
  return server.tasks.get(id);
}

/** Update a registered task's status/result/error. */
export function updateTaskHandle(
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

/** Task manager for MCP server. */
export class MCPTaskManager {
  private server: MCPServer;
  private cleanupInterval: ReturnType<typeof setInterval> | null = null;

  constructor(server: MCPServer) {
    this.server = server;
  }

  /** Start periodic cleanup. */
  startCleanup(intervalMs = 60000): void {
    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, intervalMs);
  }

  /** Stop periodic cleanup. */
  stopCleanup(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }

  /** Create a new task. */
  createTask(tool: string, arguments_: Record<string, unknown>, ttlMs = 300000): MCPTask {
    return createTaskHandle(this.server, tool, arguments_, ttlMs);
  }

  /** Get task by ID. */
  getTask(id: string): MCPTask | undefined {
    return getTaskHandle(this.server, id);
  }

  /** Update task status. */
  updateTask(
    id: string,
    updates: Partial<Pick<MCPTask, 'status' | 'result' | 'error'>>
  ): MCPTask | undefined {
    return updateTaskHandle(this.server, id, updates);
  }

  /** Mark task as running. */
  startTask(id: string): MCPTask | undefined {
    return this.updateTask(id, { status: 'running' });
  }

  /** Mark task as completed. */
  completeTask(id: string, result: unknown): MCPTask | undefined {
    return this.updateTask(id, { status: 'completed', result });
  }

  /** Mark task as failed. */
  failTask(id: string, error: string): MCPTask | undefined {
    return this.updateTask(id, { status: 'failed', error });
  }

  /** List all tasks (with optional filter). */
  listTasks(filter?: { status?: MCPTask['status']; tool?: string }): MCPTask[] {
    this.cleanup();
    let tasks: MCPTask[] = Array.from(this.server.tasks.values());

    if (filter?.status) {
      tasks = tasks.filter((t) => t.status === filter.status);
    }
    if (filter?.tool) {
      tasks = tasks.filter((t) => t.tool === filter.tool);
    }

    // Deterministic order: by createdAt
    tasks.sort((a: MCPTask, b: MCPTask) => a.createdAt - b.createdAt);
    return tasks;
  }

  /** Clean expired tasks. */
  cleanup(): number {
    const now = Date.now();
    let cleaned = 0;
    for (const [id, task] of this.server.tasks) {
      if (now - task.createdAt > task.ttlMs) {
        this.server.tasks.delete(id);
        cleaned++;
      }
    }
    return cleaned;
  }

  /** Get task statistics. */
  getStats(): { total: number; byStatus: Record<string, number>; byTool: Record<string, number> } {
    this.cleanup();
    const tasks: MCPTask[] = Array.from(this.server.tasks.values());
    const byStatus: Record<string, number> = {};
    const byTool: Record<string, number> = {};

    for (const task of tasks) {
      byStatus[task.status] = (byStatus[task.status] ?? 0) + 1;
      byTool[task.tool] = (byTool[task.tool] ?? 0) + 1;
    }

    return { total: tasks.length, byStatus, byTool };
  }
}

/** Create task manager. */
export function createTaskManager(server: MCPServer): MCPTaskManager {
  return new MCPTaskManager(server);
}

/** Task cache scope. */
export const TASK_CACHE_SCOPES = ['request', 'session', 'global'] as const;
export type TaskCacheScope = (typeof TASK_CACHE_SCOPES)[number];

/** Task TTL configuration. */
export interface TaskTTLConfig {
  /** Default TTL per tool. */
  default: Record<string, number>;
  /** Max TTL. */
  max: number;
  /** Min TTL. */
  min: number;
}

/** Default task TTL config. */
export const defaultTaskTTLConfig: TaskTTLConfig = {
  default: {
    'game.run': 60000,
    'pack.run': 300000,
    'logic.prove': 120000,
    'artifact.admit': 30000,
    'curriculum.generate': 120000,
  },
  max: 3600000, // 1 hour
  min: 10000, // 10 seconds
};

/** Get TTL for tool. */
export function getTaskTTL(tool: string, config: TaskTTLConfig = defaultTaskTTLConfig): number {
  return config.default[tool] ?? config.max;
}
