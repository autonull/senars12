import { z } from 'zod';
import {
  AgentActivityEntrySchema,
  AgentApprovalSchema,
  AgentRunSchema,
  AgentStatusSchema,
} from './backend';
import { msg } from './envelope';

export const AgentBackendDescriptorSchema = z.object({
  id: z.string(),
  name: z.string(),
  engine: z.enum(['nar', 'adaptive']),
});
export type AgentBackendDescriptor = z.infer<typeof AgentBackendDescriptorSchema>;
export const AgentBackendsMsg = msg('agent.backends', {
  backends: z.array(AgentBackendDescriptorSchema),
});
export const AgentSelectMsg = msg('agent.select', { id: z.string() });
export const AgentStatusMsg = msg('agent.status', { status: AgentStatusSchema });
export const AgentActivityMsg = msg('agent.activity', {
  entries: z.array(AgentActivityEntrySchema),
});
export const AgentRunsMsg = msg('agent.runs', { runs: z.array(AgentRunSchema) });
export const AgentPendingMsg = msg('agent.pending', { pending: z.array(z.string()) });
export const AgentRunControlMsg = msg('agent.run.control', {
  id: z.string().optional(),
  action: z.enum(['pause', 'steer', 'abort', 'resume']),
  input: z.string().optional(),
});
export const ApprovalsListMsg = msg('approvals.list', {});
export const ApprovalsListedMsg = msg('approvals.listed', {
  approvals: z.array(AgentApprovalSchema),
});
export const ApprovalsResolveMsg = msg('approvals.resolve', {
  id: z.string(),
  approved: z.boolean(),
  reason: z.string().optional(),
});
export const ApprovalsResolvedMsg = msg('approvals.resolved', {
  id: z.string(),
  approved: z.boolean(),
});
