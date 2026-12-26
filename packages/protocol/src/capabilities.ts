/**
 * Agent capabilities schema
 */
import { z } from 'zod';

export const AgentCapabilities = z.object({
  engine: z.enum(['nar', 'adaptive']),
  supports: z.object({
    chat: z.boolean(),
    beliefs: z.boolean(),
    drives: z.boolean(),
    skills: z.boolean(),
    ltm: z.boolean(),
    rlfp: z.boolean(),
    selfReasoning: z.boolean(),
    autonomyLoop: z.boolean(),
    projection: z.boolean().optional(),
    control: z.boolean().optional(),
    runs: z.boolean().optional(),
    approvals: z.boolean().optional(),
    adaptiveStatus: z.boolean().optional(),
    sessions: z.boolean().optional(),
    components: z.boolean().optional(),
    memory: z.boolean().optional(),
    context: z.boolean().optional(),
    knowledge: z.boolean().optional(),
    channels: z.boolean().optional(),
    replay: z.boolean().optional(),
    learning: z.boolean().optional(),
    delegation: z.boolean().optional(),
    cognition: z.boolean().optional(),
    governance: z.boolean().optional(),
    selfMod: z.boolean().optional(),
  }),
  configSchema: z.record(z.string(), z.any()).optional(),
});
export type AgentCapabilities = z.infer<typeof AgentCapabilities>;
