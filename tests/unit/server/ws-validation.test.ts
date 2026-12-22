import { describe, expect, it } from 'vitest';
import { validateWsMessage } from '@senars/server/middleware/wsValidation';

const validMessages = [
  { type: 'ping' },
  { type: 'pong', timestamp: 123 },
  { type: 'subscribe', topic: 'cycles' },
  { type: 'unsubscribe', topic: 'cycles' },
  { type: 'chat.user', content: 'hello' },
  { type: 'chat.user', content: 'hello', mode: 'think', contexts: ['a'] },
];

const invalidMessages = [
  { type: 'chat.user', content: '' },
  { type: 'chat.user', content: 'x'.repeat(10001) },
  { type: 'unknown.message' },
  { type: 'subscribe' },
  { type: 'chat.user' },
  42,
  null,
];

describe('WS protocol validation', () => {
  it.each(validMessages)('accepts valid envelope %j', (message) => {
    const { success, data, error } = validateWsMessage(message);
    expect(success).toBe(true);
    expect(data).toEqual(message);
    expect(error).toBeUndefined();
  });

  it.each(invalidMessages)('rejects invalid envelope %j', (message) => {
    const { success, data, error } = validateWsMessage(message);
    expect(success).toBe(false);
    expect(data).toBeUndefined();
    expect(error).toBeInstanceOf(Object);
  });
});
