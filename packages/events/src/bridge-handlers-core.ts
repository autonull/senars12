import { type CognitiveEvent, mintCognitiveEvent as mint } from '@senars/schemas/cognitive-events';
import type { NAREventMap } from '@senars/types/events';
import { events } from './emitter';

import { type Handler, addHandler } from './bridge-common';

/** Register kernel, NL, NAL, LM-validation, feedback, and pipeline handlers. */
export function registerCoreBridgeHandlers(handlers: Map<string, Handler>): void {
// Kernel events
addHandler(handlers, 'cycle:state', events.kernel.cycleState(), (data) => {
  const d = data as NAREventMap['cycle:state'];
  return mint('cycle', {
    engine: 'nar',
    cycle: d.cycle,
    derived: d.derived,
    payload: {
      cycle: d.cycle,
      derived: d.derived,
      state: d.state,
      phase: d.phase,
      activeTasks: d.activeTasks,
      budget: d.budget,
    },
  });
});

addHandler(handlers, 'restore:state', events.kernel.restoreState(), (data) => {
  const d = data as NAREventMap['restore:state'];
  return mint('bootstrap', {
    engine: 'nar',
    payload: {
      restored: {
        cycleCount: d.cycleCount,
        concepts: d.concepts,
        pendingTasks: d.pendingTasks,
      },
    },
  });
});

addHandler(handlers, 'memory:pressure', events.kernel.memoryPressure(), (data) => {
  const d = data as NAREventMap['memory:pressure'];
  return mint('memory.pressure', {
    engine: 'nar',
    payload: { level: d.level, utilization: d.utilization },
  });
});

addHandler(handlers, 'memory:consolidated', events.kernel.memoryConsolidated(), (data) => {
  const d = data as NAREventMap['memory:consolidated'];
  return mint('memory.consolidated', {
    engine: 'nar',
    payload: { conceptsRemoved: d.conceptsRemoved, conceptsArchived: d.conceptsArchived },
  });
});

addHandler(handlers, 'lm:call', events.kernel.lmCall(), (data) => {
  const d = data as NAREventMap['lm:call'];
  return mint('lm.call', {
    engine: 'nar',
    payload: {
      modelId: d.modelId,
      inputTokens: d.inputTokens,
      outputTokens: d.outputTokens,
      duration: d.duration,
    },
  });
});

addHandler(handlers, 'lm:error', events.kernel.lmError(), (data) => {
  const d = data as NAREventMap['lm:error'];
  return mint('lm.error', {
    engine: 'nar',
    payload: { modelId: d.ruleId, error: String(d.error), duration: d.duration },
  });
});

addHandler(handlers, 'error', events.kernel.error(), (data) => {
  const d = data as NAREventMap['error'];
  return mint('error', {
    engine: 'nar',
    payload: { message: String(d.error), context: d.context },
  });
});

// NL events
addHandler(handlers, 'nl:analyzed', events.nl.analyzed(), (data) => {
  const d = data as NAREventMap['nl:analyzed'];
  return mint('nl.analyzed', {
    engine: 'nar',
    payload: { text: d.input, intent: 'unknown', entities: [] },
  });
});

addHandler(handlers, 'nl:translation', events.nl.translation(), (data) => {
  const d = data as NAREventMap['nl:translation'];
  return mint('nl.translation', {
    engine: 'nar',
    payload: { source: d.nl, target: d.narsese, confidence: 1.0 },
  });
});

addHandler(handlers, 'nl:clarification-needed', events.nl.clarificationNeeded(), (data) => {
  const d = data as NAREventMap['nl:clarification-needed'];
  return mint('nl.clarification_needed', {
    engine: 'nar',
    payload: { text: String(d.ambiguity), reason: 'clarification needed' },
  });
});

// NAL events
addHandler(handlers, 'nal:derived', events.cognition.nalDerived(), (data) => {
  const d = data as NAREventMap['nal:derived'];
  return mint('nal.derived', {
    engine: 'nar',
    payload: { term: d.conclusion, space: 'nal', truth: d.truth },
  });
});

// LM validation
addHandler(handlers, 'lm:validation-failed', events.cognition.lmValidationFailed(), (data) => {
  const d = data as NAREventMap['lm:validation-failed'];
  return mint('lm.validation_failed', {
    engine: 'nar',
    payload: { output: d.output, reason: d.reason },
  });
});

// Feedback
addHandler(handlers, 'feedback:correction', events.cognition.feedbackCorrection(), (data) => {
  const d = data as NAREventMap['feedback:correction'];
  return mint('feedback.correction', {
    engine: 'nar',
    payload: { original: d.original, corrected: d.corrected, source: 'cognition' },
  });
});

// System events (pipeline)
addHandler(handlers, 'turn:start', events.system.turnStart(), (data) => {
  const d = data as NAREventMap['turn:start'];
  return mint('turn.start', {
    engine: 'nar',
    payload: { turnId: `turn-${d.passCount}`, input: String(d.input) },
  });
});

addHandler(handlers, 'turn:end', events.system.turnEnd(), (data) => {
  const d = data as NAREventMap['turn:end'];
  return mint('turn.end', {
    engine: 'nar',
    payload: { turnId: `turn-end`, output: String(d.response), durationMs: d.durationMs },
  });
});

addHandler(handlers, 'turn:error', events.system.turnError(), (data) => {
  const d = data as NAREventMap['turn:error'];
  return mint('turn.error', {
    engine: 'nar',
    payload: { turnId: `turn-error-${d.passCount}`, error: String(d.error) },
  });
});

addHandler(handlers, 'stage:start', events.system.stageStart(), (data) => {
  const d = data as NAREventMap['stage:start'];
  return mint('stage.start', {
    engine: 'nar',
    payload: { stage: d.stage, turnId: `turn-${d.passCount}` },
  });
});

addHandler(handlers, 'stage:end', events.system.stageEnd(), (data) => {
  const d = data as NAREventMap['stage:end'];
  return mint('stage.end', {
    engine: 'nar',
    payload: { stage: d.stage, turnId: `turn-${d.passCount}`, durationMs: d.durationMs },
  });
});

addHandler(handlers, 'stage:error', events.system.stageError(), (data) => {
  const d = data as NAREventMap['stage:error'];
  return mint('stage.error', {
    engine: 'nar',
    payload: { stage: d.stage, turnId: `turn-unknown`, error: String(d.error) },
  });
});

addHandler(handlers, 'classify:result', events.system.classifyResult(), (data) => {
  const d = data as NAREventMap['classify:result'];
  return mint('classify.result', {
    engine: 'nar',
    payload: { category: String(d.classification), confidence: 1.0 },
  });
});

addHandler(handlers, 'trigger:score', events.system.triggerScore(), (data) => {
  const d = data as NAREventMap['trigger:score'];
  return mint('trigger.score', {
    engine: 'nar',
    payload: { trigger: 'combined', score: d.total },
  });
});

addHandler(handlers, 'reasoning:start', events.system.reasoningStart(), (data) => {
  const d = data as NAREventMap['reasoning:start'];
  return mint('reasoning.start', {
    engine: 'nar',
    payload: { query: d.inputType, mode: 'reasoning' },
  });
});

addHandler(handlers, 'reasoning:end', events.system.reasoningEnd(), (data) => {
  const d = data as NAREventMap['reasoning:end'];
  return mint('reasoning.end', {
    engine: 'nar',
    payload: { query: 'reasoning', result: d.newBeliefs.map(String).join(', '), durationMs: 0 },
  });
});

addHandler(handlers, 'lm:start', events.system.lmStart(), (data) => {
  const d = data as NAREventMap['lm:start'];
  return mint('lm.start', {
    engine: 'nar',
    payload: { modelId: 'unknown', prompt: `prompt-length-${d.promptLength}` },
  });
});

addHandler(handlers, 'lm:chunk', events.system.lmChunk(), (data) => {
  const d = data as NAREventMap['lm:chunk'];
  return mint('lm.chunk', {
    engine: 'nar',
    payload: { modelId: 'unknown', chunk: d.content },
  });
});

addHandler(handlers, 'lm:end', events.system.lmEnd(), (data) => {
  const d = data as NAREventMap['lm:end'];
  return mint('lm.end', {
    engine: 'nar',
    payload: { modelId: 'unknown', response: d.response, durationMs: d.durationMs },
  });
});

addHandler(handlers, 'lm:suggests-reasoning', events.system.lmSuggestsReasoning(), (data) => {
  const d = data as NAREventMap['lm:suggests-reasoning'];
  return mint('lm.suggests_reasoning', {
    engine: 'nar',
    payload: { suggestion: String(d), confidence: d ? 1.0 : 0.0 },
  });
});

addHandler(handlers, 'lm-rule:executed', events.system.lmRuleExecuted(), (data) => {
  const d = data as NAREventMap['lm-rule:executed'];
  return mint('lm_rule.executed', {
    engine: 'nar',
    payload: {
      ruleId: d.ruleId,
      input: `duration-${d.durationMs}`,
      output: `tasks-${d.tasksGenerated}`,
    },
  });
});

addHandler(handlers, 'lm-rule:failed', events.system.lmRuleFailed(), (data) => {
  const d = data as NAREventMap['lm-rule:failed'];
  return mint('lm_rule.failed', {
    engine: 'nar',
    payload: { ruleId: d.ruleId, error: d.error },
  });
});

addHandler(handlers, 'lm-rule:disabled', events.system.lmRuleDisabled(), (data) => {
  const d = data as NAREventMap['lm-rule:disabled'];
  return mint('lm_rule.disabled', {
    engine: 'nar',
    payload: { ruleId: d.ruleId, reason: 'disabled' },
  });
});

addHandler(handlers, 'directive:found', events.system.directiveFound(), (data) => {
  const d = data as NAREventMap['directive:found'];
  return mint('directive.found', {
    engine: 'nar',
    payload: { directive: String(d.directive), target: 'unknown' },
  });
});

addHandler(handlers, 'directive:execute', events.system.directiveExecute(), (data) => {
  const d = data as NAREventMap['directive:execute'];
  return mint('directive.execute', {
    engine: 'nar',
    payload: {
      directive: String(d.directive),
      args: { success: d.success, result: d.result, error: d.error },
    },
  });
});

addHandler(handlers, 'directive:loop-requested', events.system.directiveLoopRequested(), (data) => {
  const d = data as NAREventMap['directive:loop-requested'];
  return mint('directive.loop_requested', {
    engine: 'nar',
    payload: { directive: d.type, reason: 'loop requested' },
  });
});

addHandler(handlers, 'loop:pass', events.system.loopPass(), (data) => {
  const d = data as NAREventMap['loop:pass'];
  return mint('loop.pass', {
    engine: 'nar',
    payload: { pass: d.passCount, actions: d.needsLoopBack ? ['loop-back'] : [] },
  });
});
}
