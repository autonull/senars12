/**
 * Outcome-tracked reasoning actions. The composer, console and intent catalog
 * all call through here so each submit/ask/retract writes exactly one Outcome
 * and every surface sees the same refusal/answer shape.
 */
import { capabilityGate } from './capabilities';
import { narsBackend } from './nars-backend';
import { newOutcomeId, recordOutcome, resolveOutcome } from './outcome';
import type { ControlResult, SubmitInput } from './reasoning-backend';

export interface TrackedControlResult extends ControlResult {
  readonly outcomeId: string;
}

const intentForSubmit = (input: SubmitInput): string =>
  input.mode === 'question'
    ? 'reasoning.ask'
    : input.mode === 'goal'
      ? 'reasoning.add-goal'
      : 'reasoning.submit';

const successMessage = (input: SubmitInput, result: ControlResult): string => {
  if (input.mode === 'question') {
    return result.answer?.answer
      ? `Answered: ${result.answer.answer}`
      : 'Question processed; no answer was derived.';
  }
  return input.mode === 'goal' ? `Goal accepted: ${input.term}` : `Belief admitted: ${input.term}`;
};

export async function trackControlResult(
  intent: string,
  pane: string,
  action: () => Promise<ControlResult>,
  okMessage: string | ((result: ControlResult) => string),
  retry: string = intent,
  outcomeId: string = newOutcomeId('outcome')
): Promise<TrackedControlResult> {
  recordOutcome({
    id: outcomeId,
    intent,
    status: 'pending',
    pane,
    message: `${intent} pending`,
    retry,
  });
  try {
    const result = await action();
    if (result.ok) {
      resolveOutcome(outcomeId, {
        status: 'ok',
        message: typeof okMessage === 'function' ? okMessage(result) : okMessage,
      });
      return { ...result, outcomeId };
    }
    const message = result.message ?? 'The engine rejected that.';
    resolveOutcome(outcomeId, {
      status: 'refused',
      message,
      cause: 'engine or gate refusal',
      remedy: 'Inspect the gate outcome, adjust the task, or retry.',
      retry,
    });
    return { ...result, outcomeId };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    resolveOutcome(outcomeId, {
      status: 'error',
      message,
      cause: 'transport or engine failure',
      remedy: 'Retry the action or reconnect to the engine.',
      retry,
    });
    return { ok: false, message, outcomeId };
  }
}

export async function submitReasoningTask(
  input: SubmitInput,
  pane = 'composer',
  outcomeId: string = newOutcomeId('outcome')
): Promise<TrackedControlResult> {
  const intent = intentForSubmit(input);
  const control = capabilityGate('reasoning') ? narsBackend.control : undefined;
  if (!control) {
    recordOutcome({ id: outcomeId, intent, status: 'pending', pane, message: `${intent} pending`, retry: intent });
    const message = 'No reasoning engine is attached.';
    resolveOutcome(outcomeId, {
      status: 'refused',
      message,
      cause: 'Reasoning capability is disabled or the engine is disconnected.',
      remedy: 'Enable Reasoning or connect to the engine, then retry.',
      retry: intent,
    });
    return { ok: false, message, outcomeId };
  }
  return trackControlResult(
    intent,
    pane,
    () => control.submit(input),
    (result) => successMessage(input, result),
    intent,
    outcomeId
  );
}
