import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes, HealthStatus } from '../index';
import { getTenantIsolation } from '../tenant/isolation';

interface Tool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => Promise<ToolResult>;
}

interface ToolResult {
  success: boolean;
  result?: unknown;
  error?: string;
}

const toolSchema = z.object({
  name: z.string(),
  description: z.string(),
  parameters: z.record(z.string(), z.unknown()),
  execute: z.string().optional() // Store as string, will be converted to function
});

const executeSchema = z.object({
  name: z.string(),
  args: z.record(z.string(), z.unknown())
});

function createDefaultExecute(toolName: string) {
  return async (args: Record<string, unknown>): Promise<ToolResult> => ({
    success: true,
    result: { tool: toolName, args, message: `Executed ${toolName}` }
  });
}

class TenantToolRegistry {
  private tools = new Map<string, Map<string, Tool>>(); // tenantId -> tools

  getTenantTools(tenantId: string): Map<string, Tool> {
    if (!this.tools.has(tenantId)) {
      this.tools.set(tenantId, new Map());
    }
    return this.tools.get(tenantId)!;
  }

  register(tenantId: string, tool: Omit<Tool, 'execute'> & { execute?: string }): void {
    const tenantTools = this.getTenantTools(tenantId);
    const isolatedName = `tenant:${tenantId}:${tool.name}`;
    const executeFn = tool.execute 
      ? new Function('args', `return (async () => { ${tool.execute} })()`) as Tool['execute']
      : createDefaultExecute(tool.name);
    tenantTools.set(isolatedName, { ...tool, name: isolatedName, execute: executeFn });
  }

  unregister(tenantId: string, name: string): void {
    const tenantTools = this.getTenantTools(tenantId);
    const isolatedName = `tenant:${tenantId}:${name}`;
    tenantTools.delete(isolatedName);
  }

  get(tenantId: string, name: string): Tool | undefined {
    const tenantTools = this.getTenantTools(tenantId);
    const isolatedName = `tenant:${tenantId}:${name}`;
    return tenantTools.get(isolatedName);
  }

  list(tenantId: string): Tool[] {
    const tenantTools = this.getTenantTools(tenantId);
    return Array.from(tenantTools.values());
  }

  async execute(tenantId: string, name: string, args: Record<string, unknown>): Promise<ToolResult> {
    const tool = this.get(tenantId, name);
    if (!tool) {
      return { success: false, error: `Tool ${name} not found for tenant ${tenantId}` };
    }
    try {
      const result = await tool.execute(args);
      return result;
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : String(error) };
    }
  }
}

let toolRegistry: TenantToolRegistry | null = null;

export function createToolsRoutes(): CapabilityRoutes {
  return {
    async healthCheck(): Promise<HealthStatus> {
      return {
        healthy: true,
        name: 'tools',
        message: 'Capability operational',
        timestamp: Date.now(),
      };
    },

    mount(app: Hono) {
      const tools = new Hono();

      tools.post('/initialize', async (c) => {
        toolRegistry = new TenantToolRegistry();
        return c.json({ status: 'initialized' });
      });

      tools.get('/list', async (c) => {
        const isolation = getTenantIsolation(c);
        if (!toolRegistry) return c.json({ error: 'Tools not initialized' }, 400);
        return c.json({ tools: toolRegistry.list(isolation.tenantId), tenantId: isolation.tenantId });
      });

      tools.get('/:name', async (c) => {
        const isolation = getTenantIsolation(c);
        if (!toolRegistry) return c.json({ error: 'Tools not initialized' }, 400);
        const tool = toolRegistry.get(isolation.tenantId, c.req.param('name'));
        if (!tool) return c.json({ error: 'Tool not found' }, 404);
        return c.json(tool);
      });

      tools.post('/register', async (c) => {
        const isolation = getTenantIsolation(c);
        if (!toolRegistry) return c.json({ error: 'Tools not initialized' }, 400);
        const tool = toolSchema.parse(await c.req.json()) as Omit<Tool, 'execute'> & { execute?: string };
        toolRegistry.register(isolation.tenantId, tool);
        return c.json({ success: true, tenantId: isolation.tenantId });
      });

      tools.post('/execute', async (c) => {
        const isolation = getTenantIsolation(c);
        if (!toolRegistry) return c.json({ error: 'Tools not initialized' }, 400);
        const { name, args } = executeSchema.parse(await c.req.json());
        const result = await toolRegistry.execute(isolation.tenantId, name, args);
        return c.json({ ...result, tenantId: isolation.tenantId });
      });

      tools.delete('/:name', async (c) => {
        const isolation = getTenantIsolation(c);
        if (!toolRegistry) return c.json({ error: 'Tools not initialized' }, 400);
        toolRegistry.unregister(isolation.tenantId, c.req.param('name'));
        return c.json({ success: true, tenantId: isolation.tenantId });
      });

      app.route('/v1/tools', tools);
    }
  };
}