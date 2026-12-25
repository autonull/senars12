import { adaptiveDefaults, type AdaptiveConfig } from '@senars/config/adaptive';
import {
  appendExperience,
  cleanupExperience,
  experienceOptionsFromConfig,
  type ExperienceMessage,
  type ExperienceOptions,
} from './experience';

/** Exact upstream control/retry strings (TODO.iter.1.md §5.9). */
export const ADAPTIVE_MESSAGES = {
  taskCompletedSelection:
    '[TASK COMPLETED. DO NOT RE-SEND THE COMPLETED RESPONSE BUT SEND IN CASE YOU FORGOT. NOW QUERY FOR AND PICK A TASK BASED ON YOUR GOALS, PREFERABLY MEMORY CONSOLIDATION: FINDING EPISODES WHICH SUPPORT / CONTRADICT LTM ITEMS, LINKING EPISODES, PROMOTING USEFUL MEMORIES]',
  autonomousContinuation:
    '[NO NEW USER INPUT. CONTINUE AUTONOMOUS WORK. DO NOT REPEAT THE PREVIOUS RESPONSE. ONLY USE send FOR GENUINELY NEW INFORMATION OR WHEN USER INPUT IS NEEDED.]',
  currentTaskContinuation: '[NO ADDITIONAL USER INPUT. CONTINUE THE CURRENT USER TASK.]',
  tokenLimitRetry: '[OUTPUT TOKEN LIMIT REACHED. CALL THE REQUIRED TOOL CONCISELY.]',
  noToolRetry:
    '[YOUR PREVIOUS RESPONSE CONTAINED NO TOOL CALL AND WAS NOT DELIVERED. CALL AT LEAST ONE TOOL NOW. IF YOU INTENDED THIS CONTENT AS COMMUNICATION, USE send: <content>]',
  undeliveredSuffix:
    '\n[NOT DELIVERED TO ANY CHANNEL. IF THIS WAS INTENDED AS COMMUNICATION, USE send.]',
} as const;

export const ADAPTIVE_TOOL_NAMES = { send: 'send', nop: 'nop' } as const;
export const MAX_TOOL_CALLS = 10;

export interface LoopWait {
  readonly kind: 'init' | 'default' | 'slow' | 'error';
  readonly until: number;
}

export interface LoopState {
  post_task_mode: boolean;
  autonomous_steps: number;
  new_burst: boolean;
  pending_event_append: { messages: ExperienceMessage[]; user_task: boolean };
  wait?: LoopWait;
  pendingInput?: string[];
}

export type ChannelEvent = {
  readonly message: ExperienceMessage;
  readonly user_task: boolean;
} | null;

export type LoopMode = 'task' | 'autonomous' | 'selection';

export interface PreparedRequest {
  readonly state: LoopState;
  readonly experience: readonly ExperienceMessage[];
  readonly temporary: readonly string[];
  readonly mode: LoopMode;
  readonly userTask: boolean;
}

export interface ToolBatchResult {
  readonly state: LoopState;
  readonly slowWait: boolean;
}

export const createInitialLoopState = (): LoopState => ({
  post_task_mode: false,
  autonomous_steps: 0,
  new_burst: false,
  pending_event_append: { messages: [], user_task: false },
});

export const parseLoopState = (value: unknown): LoopState => {
  const raw = value && typeof value === 'object' ? (value as Partial<LoopState>) : {};
  return {
    post_task_mode: raw.post_task_mode === true,
    autonomous_steps: typeof raw.autonomous_steps === 'number' && Number.isFinite(raw.autonomous_steps)
      ? Math.max(0, Math.floor(raw.autonomous_steps))
      : 0,
    new_burst: raw.new_burst === true,
    pending_event_append: {
      messages: Array.isArray(raw.pending_event_append?.messages)
        ? (raw.pending_event_append.messages as ExperienceMessage[])
        : [],
      user_task: raw.pending_event_append?.user_task === true,
    },
    wait: raw.wait && typeof raw.wait.until === 'number'
      ? { kind: raw.wait.kind ?? 'slow', until: raw.wait.until }
      : undefined,
    pendingInput: Array.isArray(raw.pendingInput)
      ? raw.pendingInput.filter((entry): entry is string => typeof entry === 'string')
      : undefined,
  };
};

/** Channel receive(): null | string | userMessage | { message, user_task? }; plain message means user_task=true. */
export const parseChannelEvent = (value: unknown): ChannelEvent => {
  if (value === null || value === undefined) return null;
  let message: ExperienceMessage;
  let userTask = true;
  if (typeof value === 'string') {
    message = { role: 'user', content: value };
  } else if (typeof value === 'object' && 'message' in (value as Record<string, unknown>)) {
    const raw = value as { message: unknown; user_task?: unknown };
    if (raw.message === null || raw.message === undefined) return null;
    message = typeof raw.message === 'string'
      ? { role: 'user', content: raw.message }
      : { role: 'user', ...(raw.message as Record<string, unknown>) };
    if (raw.user_task !== undefined) userTask = raw.user_task === true;
  } else if (typeof value === 'object' && 'role' in (value as Record<string, unknown>)) {
    const { user_task: flag, ...rest } = value as Record<string, unknown>;
    message = { role: 'user', ...rest } as ExperienceMessage;
    if (flag !== undefined) userTask = flag === true;
  } else {
    return null;
  }
  return { message, user_task: userTask };
};

/** User task resets task mode; observation only appends and wakes (§5.4). */
export const appendChannelEvent = (state: LoopState, event: ChannelEvent): LoopState => {
  if (!event) return state;
  const next = event.user_task ? { ...createInitialLoopState() } : { ...state };
  next.pending_event_append = {
    messages: [...state.pending_event_append.messages, event.message],
    user_task: state.pending_event_append.user_task || event.user_task,
  };
  next.pendingInput = [...(state.pendingInput ?? [])];
  return next;
};

export interface PrepareRequestOptions {
  readonly state: LoopState;
  readonly experience: readonly ExperienceMessage[];
  readonly options?: ExperienceOptions;
  readonly userTask: boolean;
}

/** Append pending events, then insert the mode-specific temporary control message. */
export function prepareRequest(input: PrepareRequestOptions): PreparedRequest {
  const opts = input.options ?? experienceOptionsFromConfig();
  const state: LoopState = {
    ...input.state,
    pending_event_append: { messages: [], user_task: false },
    pendingInput: [],
  };
  let experience: ExperienceMessage[] = [...input.experience];
  for (const message of input.state.pending_event_append.messages) {
    experience = appendExperience(experience, message, opts);
  }
  if (input.userTask) {
    state.post_task_mode = false;
    state.new_burst = false;
    state.autonomous_steps = 0;
  }
  const control = state.new_burst
    ? ADAPTIVE_MESSAGES.taskCompletedSelection
    : state.post_task_mode
      ? ADAPTIVE_MESSAGES.autonomousContinuation
      : ADAPTIVE_MESSAGES.currentTaskContinuation;
  if (state.new_burst) {
    state.post_task_mode = true;
    state.new_burst = false;
  }
  state.wait = undefined;
  const bounded = cleanupExperience(experience, opts);
  return {
    state,
    experience: bounded.messages,
    temporary: [control],
    mode: state.post_task_mode ? 'autonomous' : 'task',
    userTask: input.userTask || input.state.pending_event_append.user_task,
  };
}

export interface ToolBatchOptions {
  readonly state: LoopState;
  readonly userTask: boolean;
  readonly toolNames: readonly string[];
  readonly now: number;
  readonly maxFastSteps?: number;
  readonly slowStepDelayMs?: number;
}

/** Pacing after a tool batch: nop and fast-step cap enter durable slow wait. */
export function applyToolBatch(input: ToolBatchOptions): ToolBatchResult {
  const maxFastSteps = input.maxFastSteps ?? adaptiveDefaults.experience.maxFastSteps;
  const slowStepDelayMs = input.slowStepDelayMs ?? adaptiveDefaults.channels.slowStepDelayMs;
  const nop = input.toolNames.includes(ADAPTIVE_TOOL_NAMES.nop);
  const steps = input.userTask ? 0 : input.state.autonomous_steps + 1;
  const capped = steps >= maxFastSteps;
  const state: LoopState = {
    ...input.state,
    autonomous_steps: nop || capped ? 0 : steps,
    new_burst: nop ? true : input.state.new_burst,
    post_task_mode: nop || capped ? true : input.state.post_task_mode,
  };
  if (nop || capped) {
    state.wait = { kind: 'slow', until: input.now + slowStepDelayMs };
    return { state, slowWait: true };
  }
  state.wait = { kind: 'default', until: input.now + adaptiveDefaults.timing.defaultDelayMs };
  return { state, slowWait: false };
}

/** Wait deadlines resume from persisted state after restart (§5.4). */
export function nextWait(
  kind: LoopWait['kind'],
  now: number,
  config: Partial<AdaptiveConfig> = {}
): LoopWait {
  const delay = config.timing
    ? config.timing[kind === 'error' ? 'errorRecoveryMs' : kind === 'init' ? 'initWaitMs' : 'defaultDelayMs']
    : kind === 'error'
      ? adaptiveDefaults.timing.errorRecoveryMs
      : kind === 'init'
        ? adaptiveDefaults.timing.initWaitMs
        : adaptiveDefaults.timing.defaultDelayMs;
  return { kind, until: now + Math.max(0, delay) };
}
