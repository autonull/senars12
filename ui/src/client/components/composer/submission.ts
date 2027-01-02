import {
  addAgentMessage,
  addTaskEntry,
  addUnparsedEntry,
  addUserMessage,
  newOutcomeId,
  type Outcome,
  outcomeFor,
  type ParseResolution,
  type ParserProposal,
  recordOutcome,
  resolveTaskEntry,
  submitReasoningTask,
} from '../../core/index';

export interface ProposalSubmission {
  readonly outcome: Outcome | null;
  readonly note: string;
}

export async function submitComposerProposal(
  proposal: ParserProposal,
  originalText: string,
  refs: string[],
  alternatives = 0
): Promise<ProposalSubmission> {
  const controlMode =
    proposal.taskType === 'question'
      ? 'question'
      : proposal.taskType === 'goal'
        ? 'goal'
        : 'belief';
  const userMode = controlMode === 'belief' ? 'believe' : controlMode;
  const outcomeId = newOutcomeId('submit');
  const taskEntryId = `task:${outcomeId}`;
  addTaskEntry({
    id: taskEntryId,
    taskType: proposal.taskType,
    text: proposal.text,
    correlationId: outcomeId,
  });
  addUserMessage(originalText, userMode, refs);

  const result = await submitReasoningTask(
    { term: proposal.text, mode: controlMode },
    'composer',
    outcomeId
  );
  resolveTaskEntry(
    taskEntryId,
    result.ok ? 'admitted' : 'refused',
    result.ok
      ? undefined
      : { reason: result.message, remedy: 'Inspect the refusal or retry the submission.' }
  );
  const note = `Parser: ${proposal.provenance.parserLabel} · ${Math.round(proposal.confidence * 100)}%${alternatives ? ` · ${alternatives} alternative${alternatives === 1 ? '' : 's'}` : ''}`;
  const outcome = outcomeFor(outcomeId) ?? null;

  if (result.ok) {
    if (controlMode === 'question') {
      const answer = result.answer?.answer ?? '(no answer was derived)';
      const { frequency, confidence } = result.answer ?? {};
      const truth =
        frequency !== undefined && confidence !== undefined
          ? ` (f=${frequency.toFixed(2)}, c=${confidence.toFixed(2)})`
          : '';
      addAgentMessage(`${answer}${truth}`, userMode);
    } else {
      addAgentMessage(controlMode === 'goal' ? 'Goal accepted' : 'Belief accepted', userMode);
    }
    return { outcome, note };
  }
  addAgentMessage(result.message ?? 'The engine rejected that.', userMode);
  return { outcome, note };
}

export function recordUnparsedComposerInput(
  content: string,
  resolution: ParseResolution
): { outcome: Outcome; note: string } {
  const outcomeId = newOutcomeId('unparsed');
  const entry = addUnparsedEntry({
    text: content,
    reason: resolution.reason ?? 'No parser could formalize this input.',
    attempts: resolution.attempts,
    template: resolution.template,
    correlationId: outcomeId,
  });
  const outcome = recordOutcome({
    id: outcomeId,
    intent: 'parser.parse',
    status: 'unparsed',
    pane: 'composer',
    message: entry.reason,
    cause: `Parser chain: ${resolution.attempts.map((attempt) => `${attempt.parserId}=${attempt.status}`).join(', ')}`,
    remedy: entry.template
      ? `Edit or send the suggested Narsese template: ${entry.template}`
      : 'Use Narsese syntax or configure an LM provider.',
    retry: 'composer.prefill',
    correlationId: entry.id,
  });
  return { outcome, note: `Unparsed · ${resolution.attempts.length} parser attempt(s)` };
}
