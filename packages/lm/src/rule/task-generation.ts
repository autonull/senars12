/**
 * LM Task Generation — turning LM responses into tasks.
 */

import { SenarsError } from '@senars/errors';
import type { TermTruth } from '@senars/terms/truth';
import type { Term } from '@senars/terms';
import { Truth } from '@senars/kernel/truth';
import type { Budget, Task, TaskType } from '@senars/types';
import { createTask } from '@senars/types';
import { parseJsonObject } from '../json';
import { lmTaskWeight } from '../task-weights';
import { LMResponseParser } from './response-parser';
import type { LMRuleConfig } from '../lm-service';

/** Constitution context: refusal check plus the emitting callback. */
export interface ConstitutionContext {
  constitutionAware: boolean;
  nar?: {
    checkConstitutionViolation(task: Task): boolean;
    getConstitution(): Task[];
  };
  onViolation?: (term: string) => void;
}

/** System One adapter: direct translation/meta-reasoning/calibration entry points. */
export interface SystemOneAdapter {
  translateToNarsese(input: string, context?: Record<string, unknown>): Promise<Task[]>;
  metaReason?(primary: Term, context?: Record<string, unknown>): Promise<Task[]>;
  calibrateUncertainty?(primary: Term, context?: Record<string, unknown>): Promise<Task[]>;
}

/** Rule ids with a System One fast path, mapped to their adapter method. */
const SYSTEM_ONE_METHODS: Record<
  string,
  (a: SystemOneAdapter) => ((primary: Term, context?: Record<string, unknown>) => Promise<Task[]>) | undefined
> = {
  'lm-narsese-translation': (a) => (primary, ctx) => a.translateToNarsese(primary.toString(), ctx),
  'lm-meta-reasoning': (a) => a.metaReason?.bind(a),
  'lm-uncertainty-calibration': (a) => a.calibrateUncertainty?.bind(a),
};

/** Resolve the adapter method for a rule id, or null when there is no fast path. */
export function resolveSystemOneMethod(
  ruleId: string,
  adapter: SystemOneAdapter | undefined
): ((primary: Term, context?: Record<string, unknown>) => Promise<Task[]>) | null {
  return (adapter && SYSTEM_ONE_METHODS[ruleId]?.(adapter)) ?? null;
}

/** Check a produced task against the constitution; on conflict, substitute a neutral task. */
export function checkConstitution(
  task: Task,
  fallbackTerm: Term,
  taskType: TaskType,
  ctx: ConstitutionContext
): Task {
  if (ctx.constitutionAware && ctx.nar && ctx.nar.checkConstitutionViolation(task)) {
    ctx.onViolation?.(task.term.toString());
    return createTask(fallbackTerm, taskType, Truth.NEUTRAL);
  }
  return task;
}

/** Generate tasks from a structured (schema-shaped) LM output. */
export function generateTasksFromStructured(
  output: Record<string, unknown>,
  primary: Term,
  taskType: TaskType
): Task[] {
  if (Array.isArray(output?.tasks)) {
    return (output.tasks as Array<{ narsese: string; truth?: TermTruth }>).map((t) => {
      const parsed = LMResponseParser.parse(t.narsese);
      return createTask(
        parsed.valid && parsed.term ? parsed.term : primary,
        taskType,
        parsed.truth
      );
    });
  }
  const narsese = (output?.narsese as string) ?? (output?.response as string) ?? primary.toString();
  const parsed = LMResponseParser.parse(narsese);
  return [
    createTask(parsed.valid && parsed.term ? parsed.term : primary, taskType, parsed.truth),
  ];
}

/** Run a configured response processor, or pass the response through. */
export function processResponse(
  response: string,
  primary: Term,
  secondary: Term | undefined,
  context: Record<string, unknown> | undefined,
  responseProcessor: LMRuleConfig['responseProcessor']
): unknown {
  return responseProcessor
    ? responseProcessor(response, primary, secondary, context)
    : response;
}

/** Validate a structured payload against the rule's validate fn; false ⇒ reject. */
export function validateStructured(
  parsed: unknown,
  validateFn: ((output: unknown) => { valid: boolean }) | undefined
): boolean {
  if (!validateFn) return true;
  return validateFn(parsed).valid;
}

/** Parse a structured response, tolerating non-JSON output. */
export function parseStructuredResponse(response: string): unknown {
  try {
    return parseJsonObject(response) ?? { response };
  } catch {
    return { response };
  }
}

/** Generate tasks from processed output via the configured generator, or term parsing. */
export function generateTasks(
  processed: unknown,
  primary: Term,
  secondary: Term | undefined,
  context: Record<string, unknown> | undefined,
  taskGenerator: LMRuleConfig['taskGenerator'],
  taskType: TaskType,
  constitution: ConstitutionContext
): Task[] {
  if (taskGenerator) return taskGenerator(processed, primary, secondary, context) as Task[];
  if (Array.isArray(processed))
    return processed.map((p) => taskFromProcessed(p, primary, taskType, constitution));
  return [taskFromProcessed(processed, primary, taskType, constitution)];
}

/** Turn one processed item into a task, checking the constitution. */
export function taskFromProcessed(
  processed: unknown,
  primary: Term,
  taskType: TaskType,
  constitution: ConstitutionContext
): Task {
  if (typeof processed === 'string') {
    const parsed = LMResponseParser.parse(processed);
    if (parsed.valid && parsed.term) {
      return checkConstitution(
        createTask(
          parsed.term,
          taskType,
          parsed.truth,
          parsed.confidence != null ? lmTaskWeight('fallback', parsed.confidence) : undefined
        ),
        primary,
        taskType,
        constitution
      );
    }
  }

  const term = (processed as Partial<Task> & { term?: Term }).term ?? primary;
  const type = (processed as Partial<Task> & { type?: TaskType }).type ?? taskType;
  const truth = (processed as Partial<Task> & { truth?: Truth }).truth ?? Truth.NEUTRAL;
  const budget = (processed as Partial<Task> & { budget?: Budget }).budget;

  return checkConstitution(createTask(term, type, truth, budget ?? undefined), primary, taskType, constitution);
}

/** Guard thrown when no LM service is bound to the rule. */
export function lmUnavailableError(ruleId: string): SenarsError {
  return new SenarsError(`LM unavailable for rule ${ruleId}`, 'OPERATION_ERROR');
}
