import { z } from 'zod';
import { ComponentRecordSchema } from './components';
import { msg } from './envelope';

export const ConnectionStatusSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.string(),
  state: z.enum(['idle', 'connecting', 'connected', 'disconnecting', 'disconnected', 'error']),
  enabled: z.boolean(),
  messageCount: z.number().default(0),
  errorCount: z.number().default(0),
  error: z.string().optional(),
});
export type ConnectionStatusFrame = z.infer<typeof ConnectionStatusSchema>;

export const ConnectionsListMsg = msg('connections.list', {});
export const ConnectionsListedMsg = msg('connections.listed', {
  connections: z.array(ConnectionStatusSchema).default([]),
  channels: z.array(ComponentRecordSchema).default([]),
});
export const ConnectionsConfigureMsg = msg('connections.configure', {
  id: z.string(),
  enabled: z.boolean(),
});
