/**
 * LM Prompt Generation — LM context assembly and prompt rendering.
 */

import type { Term } from '@senars/terms';
import type { LMRuleConfig } from '../lm-service';
import { interpolateTemplate, type LMContext } from './types';
import type { LMRuleConfigV2 } from './types-v2';

/** Assemble the LM context from the rule's call context. */
export function buildLMContext(
  primary: Term,
  secondary: Term | undefined,
  context: Record<string, unknown> | undefined
): LMContext {
  return {
    memorySnapshot: context?.memorySnapshot as string,
    relatedBeliefs: context?.relatedBeliefs as string[],
    recentDerivations: context?.recentDerivations as string[],
    activeGoals: context?.activeGoals as string[],
    confidence: context?.confidence as number,
    conceptPriority: context?.priority as number,
    taskTerm: primary.toString(),
    secondaryTerm: secondary?.toString(),
    taskType: context?.taskType as string,
    driveState: context?.driveState as Record<string, number>,
    conflictCount: context?.conflictCount as number,
    memoryPressure: context?.memoryPressure as number,
    totalConcepts: context?.totalConcepts as number,
  };
}

/** Prompt generation inputs shared by both config shapes. */
export interface PromptOptions {
  readonly v2PromptFn?: ((input: unknown, context: LMContext) => string) | undefined;
  readonly baseConfig: LMRuleConfig;
}

/** Render the prompt for one rule application. */
export function generatePrompt(
  primary: Term,
  secondary: Term | undefined,
  lmContext: LMContext,
  options: PromptOptions,
  context?: Record<string, unknown>
): string {
  if (options.v2PromptFn) {
    return options.v2PromptFn(
      {
        primary: primary.toString(),
        secondary: secondary?.toString(),
        context,
      },
      lmContext
    );
  }
  const template = options.baseConfig.promptTemplate;
  if (typeof template === 'function') {
    return template(primary, secondary, context);
  }
  if (typeof template === 'string') {
    return fillTemplate(template, primary, secondary, lmContext);
  }
  return `Reason about: ${primary.toString()}`;
}

/** Fill a v1 string template with the context's terms and beliefs. */
function fillTemplate(
  template: string,
  primary: Term,
  secondary?: Term,
  lmContext?: LMContext
): string {
  const beliefs = lmContext?.relatedBeliefs ?? [];
  return interpolateTemplate(template, {
    taskTerm: lmContext?.taskTerm,
    primaryTerm: primary.toString(),
    secondaryTerm: secondary?.toString(),
    premise1: beliefs[0],
    premise2: beliefs[1],
  });
}

/** Select the v2 prompt fn when the config declares a v2-style template. */
export function selectV2PromptFn(
  config: LMRuleConfig | LMRuleConfigV2,
  v2: LMRuleConfigV2
): ((input: unknown, context: LMContext) => string) | undefined {
  const tpl = config.promptTemplate;
  if (
    typeof tpl === 'function' &&
    (v2.promptVersion === 2 || (v2.promptVersion !== 1 && (v2.inputSchema || v2.outputSchema)))
  ) {
    return tpl as (input: unknown, context: LMContext) => string;
  }
  return undefined;
}
