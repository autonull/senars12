import { describe, expect, it } from 'vitest';
import { waitFor } from '../../e2e/fixtures';

describe('e2e fixtures waitFor', () => {
  it('resolves with the first defined predicate value', async () => {
    let calls = 0;
    await expect(waitFor(() => (++calls >= 3 ? 'ready' : undefined))).resolves.toBe('ready');
  });

  it('rejects with the timeout error when the predicate never yields', async () => {
    await expect(waitFor(() => undefined, 120)).rejects.toThrow('waitFor timed out');
  });

  it('rejects with the predicate error instead of throwing uncaught on a timer tick (S69 audit)', async () => {
    let calls = 0;
    await expect(
      waitFor(() => {
        if (++calls >= 3) throw new Error('predicate boom');
        return undefined;
      })
    ).rejects.toThrow('predicate boom');
  });
});
