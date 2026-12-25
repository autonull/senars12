import { z } from 'zod';
import {
  AgentActivityEntrySchema,
  AgentRunSchema,
  AgentStatusSchema,
} from './backend';
import { msg } from './envelope';

export const AgentSelectMsg = msg('agent.select', { id: z.string() });
export const AgentStatusMsg = msg('agent.status', { status: AgentStatusSchema });
export const AgentActivityMsg = msg('agent.activity', {
  entries: z.array(AgentActivityEntrySchema),
});
export const AgentRunsMsg = msg('agent.runs', { runs: z.array(AgentRunSchema) });
export const AgentPendingMsg = msg('agent.pending', { pending: z.array(z.string()) });
