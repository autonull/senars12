import { command, type IntentDescriptor, type IntentPayload } from '../framework/intent';
import { $capabilities, capabilityGate } from './capabilities';
import { eventBus } from './events';
import { narsBackend } from './nars-backend';
import { submitReasoningTask, trackControlResult } from './reasoning-submit';
import { $controlMode, $reasoningRunning, $runTerminations } from './store';

const reasoningAvailable = (): boolean => capabilityGate('reasoning');
const caps = () => narsBackend.caps;
const unavailableControl = (): Promise<{ ok: false; message: string }> =>
  Promise.resolve({ ok: false, message: 'No reasoning engine is attached.' });

export const reasoningSubmit = command(
  'reasoning.submit',
  'Submit to reasoner',
  'Reasoning',
  (args: IntentPayload) =>
    void submitReasoningTask(
      {
        term: String((args as any).term ?? ''),
        mode: ((args as any).mode as 'belief' | 'goal' | 'question') ?? 'belief',
      },
      'palette'
    ),
  {
    parse: (args: IntentPayload) => ({
      term: String((args as any).term ?? ''),
      mode: ((args as any).mode as 'belief' | 'goal' | 'question') ?? 'belief',
    }),
    available: () => reasoningAvailable() && caps().canSubmit,
    disabledReason: 'Enable Reasoning and connect to a reasoning engine with submit capability.',
    capability: 'reasoning',
    keywords: 'reasoning submit belief goal question nars',
  }
);

export const reasoningStep = command(
  'reasoning.step',
  'Step reasoner',
  'Reasoning',
  () => {
    $runTerminations.set([]);
    void narsBackend.control
      ?.step()
      .then((result) => $runTerminations.set(result.termination ?? []));
  },
  {
    available: () => reasoningAvailable() && caps().canStep,
    keywords: 'reasoning step inference nars',
  }
);

export const reasoningRun = command(
  'reasoning.run',
  'Run reasoner',
  'Reasoning',
  () => {
    $reasoningRunning.set(true);
    $runTerminations.set([]);
    void narsBackend.control
      ?.run()
      .then((result) => $runTerminations.set(result.termination ?? []))
      .finally(() => $reasoningRunning.set(false));
  },
  {
    available: () => reasoningAvailable() && caps().canRun,
    keywords: 'reasoning run inference nars',
  }
);

export const reasoningRetract = command(
  'reasoning.retract',
  'Retract belief',
  'Reasoning',
  (args: IntentPayload) => {
    const nodeId = String((args as any).nodeId ?? '');
    void trackControlResult(
      'reasoning.retract',
      'palette',
      () => narsBackend.control?.retract(nodeId) ?? unavailableControl(),
      `Retracted ${nodeId}`
    );
  },
  {
    parse: (args: IntentPayload) => ({ nodeId: String((args as any).nodeId ?? '') }),
    available: () => reasoningAvailable() && caps().canRetract,
    disabledReason: 'Enable Reasoning and connect to an engine that supports retraction.',
    capability: 'reasoning',
    keywords: 'reasoning retract belief remove nars',
  }
);

export const reasoningRevise = command(
  'reasoning.revise',
  'Revise belief',
  'Reasoning',
  (args: IntentPayload) => {
    const nodeId = String((args as any).nodeId ?? '');
    const frequency = Number((args as any).frequency ?? 0);
    const confidence = Number((args as any).confidence ?? 0);
    void trackControlResult(
      'reasoning.revise',
      'palette',
      () => narsBackend.control?.revise(nodeId, frequency, confidence) ?? unavailableControl(),
      `Revised ${nodeId} to f=${frequency.toFixed(2)} c=${confidence.toFixed(2)}`
    );
  },
  {
    parse: (args: IntentPayload) => ({
      nodeId: String((args as any).nodeId ?? ''),
      frequency: Number((args as any).frequency ?? 0),
      confidence: Number((args as any).confidence ?? 0),
    }),
    available: () => reasoningAvailable() && caps().canRevise,
    disabledReason: 'Enable Reasoning and connect to an engine that supports revision.',
    capability: 'reasoning',
    keywords: 'reasoning revise belief truth frequency confidence nars',
  }
);

export const reasoningAddGoal = command(
  'reasoning.add-goal',
  'Add goal',
  'Reasoning',
  (args: IntentPayload) => {
    const term = String((args as any).term ?? '');
    void trackControlResult(
      'reasoning.add-goal',
      'palette',
      () => narsBackend.control?.addGoal(term) ?? unavailableControl(),
      `Goal accepted: ${term}`
    );
  },
  {
    parse: (args: IntentPayload) => ({ term: String((args as any).term ?? '') }),
    available: () => reasoningAvailable() && caps().canAddGoal,
    disabledReason: 'Enable Reasoning and connect to an engine that accepts goals.',
    capability: 'reasoning',
    keywords: 'reasoning add goal nars',
  }
);

export const reasoningAdjustBudget = command(
  'reasoning.adjust-budget',
  'Adjust reasoning budget',
  'Reasoning',
  (args: IntentPayload) =>
    void narsBackend.control?.adjustBudget(Number((args as any).budget ?? 0)),
  {
    parse: (args: IntentPayload) => ({ budget: Number((args as any).budget ?? 0) }),
    available: () => reasoningAvailable() && caps().canAdjustBudget,
    keywords: 'reasoning budget adjust nars',
  }
);

export const reasoningAdjustProvider = command(
  'reasoning.adjust-provider',
  'Adjust LM provider for reasoning',
  'Reasoning',
  (args: IntentPayload) =>
    void narsBackend.control?.adjustProvider(String((args as any).provider ?? '')),
  {
    parse: (args: IntentPayload) => ({ provider: String((args as any).provider ?? '') }),
    available: () => reasoningAvailable() && caps().canAdjustProvider,
    keywords: 'reasoning provider lm switch nars',
  }
);

export const reasoningAbort = command(
  'reasoning.abort',
  'Abort reasoning run',
  'Reasoning',
  () => void narsBackend.control?.abort(),
  {
    available: () =>
      reasoningAvailable() && caps().canAbort && $controlMode.get() && $reasoningRunning.get(),
    keywords: 'reasoning abort stop cancel nars',
  }
);
