import { describe, expect, it } from 'vitest';
import {
  ADAPTIVE_MESSAGES,
  ADAPTIVE_TOOL_NAMES,
  appendChannelEvent,
  applyToolBatch,
  createInitialLoopState,
  nextWait,
  parseChannelEvent,
  parseLoopState,
  prepareRequest,
} from '@senars/agent/capabilities';

describe('adaptive loop state (§5.4)', () => {
  it('parses channel events with upstream user_task default', () => {
    expect(parseChannelEvent(null)).toBeNull();
    expect(parseChannelEvent('hello')).toEqual({
      message: { role: 'user', content: 'hello' },
      user_task: true,
    });
    expect(parseChannelEvent({ message: 'tick', user_task: false })).toEqual({
      message: { role: 'user', content: 'tick' },
      user_task: false,
    });
    expect(parseChannelEvent({ role: 'user', content: 'direct', user_task: false })).toEqual({
      message: { role: 'user', content: 'direct' },
      user_task: false,
    });
  });

  it('resets task mode on user task but preserves it on observation', () => {
    const active = { ...createInitialLoopState(), post_task_mode: true, autonomous_steps: 7, new_burst: true };
    const observed = appendChannelEvent(active, parseChannelEvent({ message: 'tick', user_task: false }));
    expect(observed).toMatchObject({ post_task_mode: true, autonomous_steps: 7, new_burst: true });
    expect(observed.pending_event_append.messages).toEqual([{ role: 'user', content: 'tick' }]);
    expect(observed.pending_event_append.user_task).toBe(false);

    const task = appendChannelEvent(observed, parseChannelEvent('new goal'));
    expect(task).toMatchObject({ post_task_mode: false, autonomous_steps: 0, new_burst: false });
    expect(task.pending_event_append.user_task).toBe(true);
    expect(task.pending_event_append.messages.map((m) => m.content)).toEqual(['tick', 'new goal']);
  });

  it('selects temporary control instruction by loop mode and drains pending events', () => {
    const state = appendChannelEvent(createInitialLoopState(), parseChannelEvent('start'));
    const task = prepareRequest({ state, experience: [{ role: 'system', content: 'base' }], userTask: false });
    expect(task.mode).toBe('task');
    expect(task.temporary).toEqual([ADAPTIVE_MESSAGES.currentTaskContinuation]);
    expect(task.experience.map((m) => m.content)).toEqual(['base', 'start']);
    expect(task.state.pending_event_append).toEqual({ messages: [], user_task: false });

    const burst = prepareRequest({
      state: { ...createInitialLoopState(), new_burst: true },
      experience: [],
      userTask: false,
    });
    expect(burst.temporary).toEqual([ADAPTIVE_MESSAGES.taskCompletedSelection]);
    expect(burst.mode).toBe('autonomous');
    expect(burst.state).toMatchObject({ post_task_mode: true, new_burst: false });

    const autonomous = prepareRequest({
      state: { ...createInitialLoopState(), post_task_mode: true },
      experience: [],
      userTask: false,
    });
    expect(autonomous.temporary).toEqual([ADAPTIVE_MESSAGES.autonomousContinuation]);
    expect(autonomous.mode).toBe('autonomous');
  });

  it('enters durable slow wait on nop or fast-step cap', () => {
    const nop = applyToolBatch({
      state: createInitialLoopState(),
      userTask: false,
      toolNames: [ADAPTIVE_TOOL_NAMES.nop],
      now: 1000,
      maxFastSteps: 20,
      slowStepDelayMs: 1000,
    });
    expect(nop.slowWait).toBe(true);
    expect(nop.state).toMatchObject({ new_burst: true, autonomous_steps: 0, post_task_mode: true });
    expect(nop.state.wait).toEqual({ kind: 'slow', until: 2000 });

    const capped = applyToolBatch({
      state: { ...createInitialLoopState(), autonomous_steps: 19, post_task_mode: true },
      userTask: false,
      toolNames: ['send'],
      now: 500,
      maxFastSteps: 20,
      slowStepDelayMs: 1000,
    });
    expect(capped.slowWait).toBe(true);
    expect(capped.state.autonomous_steps).toBe(0);

    const user = applyToolBatch({
      state: capped.state,
      userTask: true,
      toolNames: ['send'],
      now: 500,
    });
    expect(user.slowWait).toBe(false);
    expect(user.state.autonomous_steps).toBe(0);
  });

  it('restores wait and pending input from persisted state', () => {
    const restored = parseLoopState({
      post_task_mode: true,
      autonomous_steps: 3,
      new_burst: false,
      pending_event_append: { messages: [{ role: 'user', content: 'queued' }], user_task: false },
      wait: { kind: 'slow', until: 9000 },
      pendingInput: ['steer'],
    });
    expect(restored).toMatchObject({
      post_task_mode: true,
      autonomous_steps: 3,
      wait: { kind: 'slow', until: 9000 },
      pendingInput: ['steer'],
    });
    expect(nextWait('error', 100, { timing: { errorRecoveryMs: 250, defaultDelayMs: 0, initWaitMs: 10000 } }))
      .toEqual({ kind: 'error', until: 350 });
  });
});
