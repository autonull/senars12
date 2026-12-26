import { z } from 'zod';
import { msg } from './envelope';

export const ComponentRecordSchema = z.object({
  id: z.string(),
  role: z.enum(['tools', 'channels', 'transformations']),
  name: z.string(),
  hash: z.string(),
  version: z.number(),
  enabled: z.boolean(),
  description: z.string(),
  declaredCapabilities: z.array(z.string()).default([]),
  error: z.string().optional(),
});
export type ComponentRecordFrame = z.infer<typeof ComponentRecordSchema>;

export const ComponentsListMsg = msg('components.list', {});
export const ComponentsListedMsg = msg('components.listed', {
  components: z.array(ComponentRecordSchema),
  errors: z.array(z.object({ id: z.string(), error: z.string() })).default([]),
});
export const ComponentsReadMsg = msg('components.read', { id: z.string() });
export const ComponentsContentMsg = msg('components.content', {
  id: z.string(),
  source: z.string(),
  js: z.string(),
  previous: z.string().optional(),
  history: z.array(z.object({ version: z.number(), hash: z.string(), at: z.number() })).default([]),
});
export const ComponentsSetEnabledMsg = msg('components.setEnabled', {
  id: z.string(),
  enabled: z.boolean(),
});
export const ComponentsDiffMsg = msg('components.diff', { id: z.string() });
export const ComponentsRollbackMsg = msg('components.rollback', { id: z.string(), version: z.number() });
export const ComponentsTestMsg = msg('components.test', {
  id: z.string(),
  input: z.record(z.string(), z.unknown()).default({}),
});
export const ComponentsTestResultMsg = msg('components.testResult', {
  id: z.string(),
  ok: z.boolean(),
  value: z.unknown(),
  error: z.string().optional(),
  truncated: z.boolean().optional(),
});
export const AgentBootstrapResultSchema = z.object({
  generated: z.array(z.string()),
  executed: z.array(z.string()),
  results: z.record(z.string(), z.object({ ok: z.boolean(), value: z.unknown().optional(), error: z.string().optional() })),
  errors: z.array(z.string()),
});
export type AgentBootstrapResult = z.infer<typeof AgentBootstrapResultSchema>;
export const AgentBootstrapMsg = msg('agent.bootstrap', {});
export const AgentBootstrappedMsg = msg('agent.bootstrapped', {
  result: AgentBootstrapResultSchema,
});
