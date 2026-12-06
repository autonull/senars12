import type { Term } from '@senars/terms';
import type { TaskType } from '@senars/types';
import type { ZodSchema } from 'zod';
import type { LMRuleConfig } from '../lm-service';
import type { LMContext, ValidationResult } from './types';

export interface LMRuleConfigV2<In = unknown, Out = unknown>
  extends Omit<LMRuleConfig, 'promptTemplate'> {
  inputSchema?: ZodSchema<In>;
  outputSchema?: ZodSchema<Out>;
  validate?: (output: Out) => ValidationResult;
  promptTemplate?: string | ((input: In, context: LMContext) => string);
  promptVersion?: 1 | 2;
  taskType?: TaskType;
  schema?: ZodSchema;
  enableTools?: boolean;
  constitutionAware?: boolean;
  condition?: Term; // NEW: explicit term for RuleGraph co-activation matching
}
