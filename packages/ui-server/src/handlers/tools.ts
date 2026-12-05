import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';

export const toolsRoutes = new Hono();

const CallToolSchema = z.object({
  name: z.string(),
  args: z.record(z.string(), z.unknown()),
  confirm: z.boolean().default(false),
});

toolsRoutes.post('/call', zValidator('json', CallToolSchema), (c) => {
  const { name, confirm } = c.req.valid('json');
  const callId = `call_${Date.now()}_${Math.random().toString(36).substring(7)}`;

  return c.json({
    callId,
    name,
    status: confirm ? 'pending_approval' : 'executing',
  });
});

toolsRoutes.post(
  '/approve',
  zValidator('json', z.object({ callId: z.string(), approved: z.boolean() })),
  (c) => {
    const { callId, approved } = c.req.valid('json');
    return c.json({ success: true, callId, approved });
  }
);

toolsRoutes.get('/list', (c) => {
  return c.json({
    tools: [
      { name: 'read_file', description: 'Read a file', riskLevel: 'low' as const },
      { name: 'write_file', description: 'Write a file', riskLevel: 'medium' as const },
      {
        name: 'execute_command',
        description: 'Execute a shell command',
        riskLevel: 'high' as const,
      },
    ],
  });
});

toolsRoutes.get('/schemas', (c) => {
  return c.json({
    schemas: {
      read_file: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
      write_file: {
        type: 'object',
        properties: { path: { type: 'string' }, content: { type: 'string' } },
        required: ['path', 'content'],
      },
      execute_command: {
        type: 'object',
        properties: {
          command: { type: 'string' },
          args: { type: 'array', items: { type: 'string' } },
        },
        required: ['command'],
      },
    },
  });
});
