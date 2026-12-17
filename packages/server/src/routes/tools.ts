import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes } from '../index';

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
  parameters: z.record(z.unknown()),
  execute: z.unknown()
});

const executeSchema = z.object({
  name: z.string(),
  args: z.record(z.unknown())
});

class SimpleToolRegistry {
  private tools = new Map<string, Tool>();

  register(tool: Tool): void {
    this.tools.set(tool.name, tool);
  }

  unregister(name: string): void {
    this.tools.delete(name);
  }

  get(name: string): Tool | undefined {
    return this.tools.get(name);
  }

  list(): Tool[] {
    return Array.from(this.tools.values());
  }

  async execute(name: string, args: Record<string, unknown>): Promise<ToolResult> {
    const tool = this.tools.get(name);
    if (!tool) {
      return { success: false, error: `Tool ${name} not found` };
    }
    try {
      const result = await tool.execute(args);
      return result;
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : String(error) };
    }
  }
}

let toolRegistry: SimpleToolRegistry | null = null;

export function createToolsRoutes(): CapabilityRoutes {
  return {
    mount(app: Hono) {
      const tools = new Hono();

      tools.post('/initialize', async (c) => {
        toolRegistry = new SimpleToolRegistry();
        return c.json({ status: 'initialized' });
      });

      tools.get('/list', async (c) => {
        if (!toolRegistry) return c.json({ error: 'Tools not initialized' }, 400);
        return c.json({ tools: toolRegistry.list() });
      });

      tools.get('/:name', async (c) => {
        if (!toolRegistry) return c.json({ error: 'Tools not initialized' }, 400);
        const tool = toolRegistry.get(c.req.param('name'));
        if (!tool) return c.json({ error: 'Tool not found' }, 404);
        return c.json(tool);
      });

      tools.post('/register', async (c) => {
        if (!toolRegistry) return c.json({ error: 'Tools not initialized' }, 400);
        const tool = toolSchema.parse(await c.req.json());
        toolRegistry.register(tool as Tool);
        return c.json({ success: true });
      });

      tools.post('/execute', async (c) => {
        if (!toolRegistry) return c.json({ error: 'Tools not initialized' }, 400);
        const { name, args } = executeSchema.parse(await c.req.json());
        const result = await toolRegistry.execute(name, args);
        return c.json(result);
      });

      tools.delete('/:name', async (c) => {
        if (!toolRegistry) return c.json({ error: 'Tools not initialized' }, 400);
        toolRegistry.unregister(c.req.param('name'));
        return c.json({ success: true });
      });

      app.route('/v1/tools', tools);
    }
  };
}