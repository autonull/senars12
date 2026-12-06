import { z } from 'zod';

export const RepairJudgeSchema = z.object({
  approved: z.boolean(),
  confidence: z.number().min(0).max(1),
  reasoning: z.string(),
  risks: z.array(z.string()),
  suggestedChanges: z.array(
    z.object({
      file: z.string(),
      change: z.string(),
      reason: z.string(),
    })
  ),
});

export type RepairJudgeOutput = z.infer<typeof RepairJudgeSchema>;
