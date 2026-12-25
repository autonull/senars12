import { adaptiveDefaults } from '@senars/config/adaptive';

export type ExperienceMessage = {
  readonly role: 'system' | 'user' | 'assistant' | 'tool';
  readonly content?: unknown;
  [key: string]: unknown;
};

export interface ExperienceOptions {
  readonly maxChars: number;
  readonly maxSize: number;
  readonly retainSize: number;
  readonly returnValuePreserve: number;
  readonly returnValuePreserveMessages: number;
  readonly imagePreserveMessages: number;
  readonly keepReasoning: boolean;
}

export const experienceOptionsFromConfig = (
  config: Partial<ExperienceOptions> = {}
): ExperienceOptions => ({ ...adaptiveDefaults.experience, ...config });

export const REASONING_KEYS = ['reasoning', 'reasoning_details', 'reasoning_content'] as const;

/** Code points, never UTF-16 code units. */
export const codePoints = (value: string): number => Array.from(value).length;

/** Matches `json.dumps(..., ensure_ascii=False)` default separators. */
export const dumps = (value: unknown): string => {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(dumps).join(', ')}]`;
  return `{${Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${JSON.stringify(k)}: ${dumps(v)}`)
    .join(', ')}}`;
};

export const serializedChars = (messages: readonly ExperienceMessage[]): number =>
  messages.reduce((sum, message) => sum + codePoints(dumps(message)), 0);

const stripReasoning = (message: ExperienceMessage): ExperienceMessage => {
  const copy: Record<string, unknown> = { ...message };
  for (const key of REASONING_KEYS) delete copy[key];
  return copy as ExperienceMessage;
};

export function appendExperience(
  entries: readonly ExperienceMessage[],
  message: ExperienceMessage,
  options: ExperienceOptions
): ExperienceMessage[] {
  return [...entries, options.keepReasoning ? message : stripReasoning(message)];
}

export interface CleanupResult {
  readonly messages: ExperienceMessage[];
  readonly truncations: readonly string[];
  readonly dropped: number;
}

/** Upstream-aligned bounded experience cleanup (TODO.iter.1.md §5.4). */
export function cleanupExperience(
  messages: readonly ExperienceMessage[],
  options: ExperienceOptions
): CleanupResult {
  const truncations: string[] = [];
  const bucket = Math.max(options.maxSize - options.retainSize, 0);
  const boundary = Math.min(bucket, messages.length);
  let result = messages.map((message, index) => {
    const age = messages.length - 1 - index;
    if (index >= boundary) return message;
    let next: ExperienceMessage = message;
    if (age >= options.returnValuePreserveMessages) {
      next = stripReasoning(next);
      if (message.role === 'tool' && typeof message.content === 'string') {
        const chars = Array.from(message.content);
        if (chars.length > options.returnValuePreserve) {
          next = {
            ...next,
            content: `${chars.slice(0, options.returnValuePreserve).join('')} [TRUNCATED]`,
          };
          truncations.push('tool-output');
        }
      }
    }
    if (
      age >= options.imagePreserveMessages &&
      message.role === 'user' &&
      Array.isArray(message.content)
    ) {
      let changed = false;
      const content = message.content.map((part) => {
        if (part && typeof part === 'object' && (part as { type?: string }).type === 'image_url') {
          changed = true;
          return { type: 'text', text: '[IMAGE TRUNCATED]' };
        }
        return part;
      });
      if (changed) {
        next = { ...next, content };
        truncations.push('image');
      }
    }
    return next;
  });

  let dropped = 0;
  if (result.length >= options.maxSize) {
    const kept = result.slice(-options.retainSize);
    dropped += result.length - kept.length;
    result = kept;
  }
  const beforeTools = result.length;
  while (result.length > 0 && result[0]?.role === 'tool') result.shift();
  dropped += beforeTools - result.length;
  while (result.length > 1 && serializedChars(result) > options.maxChars) {
    result.shift();
    dropped++;
  }
  const beforeFinalTools = result.length;
  while (result.length > 0 && result[0]?.role === 'tool') result.shift();
  dropped += beforeFinalTools - result.length;
  return { messages: result, truncations, dropped };
}
