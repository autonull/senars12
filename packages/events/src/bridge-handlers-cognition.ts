import { type CognitiveEvent, mintCognitiveEvent as mint } from '@senars/schemas/cognitive-events';
import type { NAREventMap } from '@senars/types/events';
import { events } from './emitter';

import { type Handler, addHandler } from './bridge-common';

/** Register conversation, rule, cognition, tool, and system-LM handlers. */
export function registerCognitionBridgeHandlers(handlers: Map<string, Handler>): void {
// Conversation events
addHandler(
  handlers,
  'conversation:message-added',
  events.system.conversationMessageAdded(),
  (data) => {
    const d = data as NAREventMap['conversation:message-added'];
    return mint('conversation.message_added', {
      engine: 'nar',
      payload: { role: 'assistant', content: String(d.message) },
    });
  }
);

addHandler(
  handlers,
  'conversation:artifact-added',
  events.system.conversationArtifactAdded(),
  (data) => {
    const d = data as NAREventMap['conversation:artifact-added'];
    return mint('conversation.artifact_added', {
      engine: 'nar',
      payload: { type: 'artifact', content: String(d.artifact) },
    });
  }
);

addHandler(
  handlers,
  'conversation:belief-pinned',
  events.system.conversationBeliefPinned(),
  (data) => {
    const d = data as NAREventMap['conversation:belief-pinned'];
    return mint('conversation.belief_pinned', {
      engine: 'nar',
      payload: { term: d.belief, pinned: true },
    });
  }
);

addHandler(handlers, 'conversation:summarized', events.system.conversationSummarized(), (data) => {
  const d = data as NAREventMap['conversation:summarized'];
  return mint('conversation.summarized', {
    engine: 'nar',
    payload: { summary: d.summary, messageCount: 0 },
  });
});

// System LM rule events
addHandler(handlers, 'system:lm.rule:applied', events.lm.ruleApplied(), (data) => {
  const d = data as NAREventMap['system:lm.rule:applied'];
  return mint('system_lm_rule.applied', {
    engine: 'nar',
    payload: { ruleId: d.ruleId, result: d.output },
  });
});

addHandler(handlers, 'system:lm.rule:skipped', events.lm.ruleSkipped(), (data) => {
  const d = data as NAREventMap['system:lm.rule:skipped'];
  return mint('system_lm_rule.skipped', {
    engine: 'nar',
    payload: { ruleId: d.ruleId, reason: d.reason },
  });
});

addHandler(handlers, 'system:lm.rule:structured', events.lm.ruleStructured(), (data) => {
  const d = data as NAREventMap['system:lm.rule:structured'];
  return mint('system_lm_rule.structured', {
    engine: 'nar',
    payload: { ruleId: d.ruleId, schema: d.schema },
  });
});

addHandler(handlers, 'system:lm.rule:tool:called', events.lm.ruleToolCalled(), (data) => {
  const d = data as NAREventMap['system:lm.rule:tool:called'];
  return mint('system_lm_rule.tool_called', {
    engine: 'nar',
    payload: { ruleId: d.ruleId, tool: d.tool, args: d.args },
  });
});

addHandler(handlers, 'system:lm.rule:tool:result', events.lm.ruleToolResult(), (data) => {
  const d = data as NAREventMap['system:lm.rule:tool:result'];
  return mint('system_lm_rule.tool_result', {
    engine: 'nar',
    payload: { ruleId: d.ruleId, tool: d.tool, result: d.result },
  });
});

addHandler(handlers, 'system:lm.rule:failed', events.lm.ruleFailed(), (data) => {
  const d = data as NAREventMap['system:lm.rule:failed'];
  return mint('system_lm_rule.failed', {
    engine: 'nar',
    payload: { ruleId: d.ruleId, error: d.error },
  });
});

addHandler(handlers, 'system:lm.rule:circuit:open', events.lm.ruleCircuitOpen(), (data) => {
  const d = data as NAREventMap['system:lm.rule:circuit:open'];
  return mint('system_lm_rule.circuit_open', {
    engine: 'nar',
    payload: { ruleId: d.ruleId },
  });
});

addHandler(
  handlers,
  'system:lm.rule:circuit:half-open',
  events.lm.ruleCircuitHalfOpen(),
  (data) => {
    const d = data as NAREventMap['system:lm.rule:circuit:half-open'];
    return mint('system_lm_rule.circuit_half_open', {
      engine: 'nar',
      payload: { ruleId: d.ruleId },
    });
  }
);

addHandler(handlers, 'system:lm.rule:circuit:closed', events.lm.ruleCircuitClosed(), (data) => {
  const d = data as NAREventMap['system:lm.rule:circuit:closed'];
  return mint('system_lm_rule.circuit_closed', {
    engine: 'nar',
    payload: { ruleId: d.ruleId },
  });
});

// Cognition events
addHandler(handlers, 'rule:applied', events.cognition.ruleApplied(), (data) => {
  const d = data as NAREventMap['rule:applied'];
  return mint('derivation.made', {
    engine: 'nar',
    payload: {
      rule: d.ruleId,
      premises: d.premises.map(String),
      conclusion: String(d.conclusion),
      cpuMs: d.cpuMs,
      lmCalls: d.lmCalls,
      lmTokens: d.lmTokens,
    },
  });
});

addHandler(handlers, 'derivation:accepted', events.cognition.derivationAccepted(), (data) => {
  const d = data as NAREventMap['derivation:accepted'];
  return mint('derivation.accepted', {
    engine: 'nar',
    ...(d.correlationId ? { correlationId: d.correlationId } : {}),
    payload: {
      derivationId: d.stepId,
      ruleId: d.ruleId,
      ruleCategory: d.ruleCategory,
      premises: d.premises,
      conclusion: d.conclusion,
      truth: d.truth,
      premiseTruths: d.premiseTruths,
      truthFn: d.truthFn,
      evidenceLineage: d.evidenceLineage,
      independenceCheck: d.independence,
      cycle: d.cycle,
      ...(d.correlationId ? { correlationId: d.correlationId } : {}),
    },
  });
});

addHandler(handlers, 'derivation:record', events.cognition.derivationRecord(), (data) => {
  const d = data as NAREventMap['derivation:record'];
  return mint('derivation.record', { engine: 'nar', payload: d });
});

addHandler(handlers, 'concept:created', events.cognition.conceptCreated(), (data) => {
  const d = data as NAREventMap['concept:created'];
  return mint('concept.activated', {
    engine: 'nar',
    payload: { term: String(d.term), priority: d.priority },
  });
});

addHandler(handlers, 'concept:removed', events.cognition.conceptRemoved(), (data) => {
  const d = data as NAREventMap['concept:removed'];
  return mint('belief.retracted', {
    engine: 'nar',
    payload: { term: String(d.term) },
  });
});

addHandler(handlers, 'cognitive:state-change', events.cognition.stateChange(), (data) => {
  const d = data as NAREventMap['cognitive:state-change'];
  return mint('drive.changed', {
    engine: 'nar',
    payload: { drive: `cognitive:${d.action}`, urgency: 0.5 },
  });
});

// Tool events
addHandler(handlers, 'tool:call', events.tool.call(), (data) => {
  const d = data as NAREventMap['tool:call'];
  return mint('tool.request', {
    engine: 'nar',
    timestamp: d.timestamp,
    payload: { toolName: d.name, args: d.args as Record<string, unknown> },
  });
});

addHandler(handlers, 'tool:result', events.tool.result(), (data) => {
  const d = data as NAREventMap['tool:result'];
  return mint('tool.response', {
    engine: 'nar',
    timestamp: d.timestamp,
    payload: {
      requestId: `${d.type}:${d.name}`,
      toolName: d.name,
      result: d.result,
      durationMs: d.duration,
    },
  });
});

addHandler(handlers, 'tool:error', events.tool.error(), (data) => {
  const d = data as NAREventMap['tool:error'];
  return mint('tool.response', {
    engine: 'nar',
    timestamp: d.timestamp,
    payload: {
      requestId: `${d.type}:${d.name}`,
      toolName: d.name,
      error: String(d.result),
      durationMs: d.duration,
    },
  });
});

// System events
addHandler(handlers, 'lm:start', events.system.lmStart(), (_data) =>
  mint('skill.executed', {
    engine: 'nar',
    payload: { skill: 'lm.generate', args: [], result: '', durationMs: 0 },
  })
);
}
