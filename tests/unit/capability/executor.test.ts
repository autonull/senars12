import { describe, expect, it } from 'vitest';
import {
  ExecutionCapabilityError,
  ExecutionTimeoutError,
  runBoundedCode,
} from '@senars/capability';

describe('bounded executor (G2)', () => {
  it('calls an injected capability and returns the result', async () => {
    const result = await runBoundedCode(
      `const component = { run: async (input, ctx) => ({ tool: await ctx.callTool('echo', input) }) };`,
      { query: 'hi' },
      { bridge: { callTool: async (name, args) => `${name}:${JSON.stringify(args)}` } }
    );
    expect(result).toEqual({
      value: { tool: 'echo:{"query":"hi"}' },
      truncated: false,
    });
  });

  it('blocks host globals, node builtins, and dynamic code generation', async () => {
    const blocked = await runBoundedCode(
      `const component = { run: async () => ({
        process: typeof process,
        require: typeof require,
        fetch: typeof fetch,
        evalAttempt: (() => { try { return ({}.constructor.constructor('return process')()); } catch (e) { return 'blocked'; } })(),
      }) };`
    );
    expect(blocked.value).toEqual({
      process: 'undefined',
      require: 'undefined',
      fetch: 'undefined',
      evalAttempt: 'blocked',
    });
  });

  it('grants only allowlisted capabilities', async () => {
    await expect(
      runBoundedCode(
        `const component = { run: async (input, ctx) => ctx.readFile('/etc/passwd') };`,
        {},
        { bridge: { callTool: async () => 'ok' } }
      )
    ).rejects.toBeInstanceOf(ExecutionCapabilityError);
  });

  it('terminates a hanging component at the timeout', async () => {
    await expect(
      runBoundedCode(`const component = { run: async () => new Promise(() => {}) };`, {}, {
        timeoutMs: 100,
      })
    ).rejects.toBeInstanceOf(ExecutionTimeoutError);
  });

  it('truncates oversized output by code points', async () => {
    const result = await runBoundedCode(
      `const component = { run: async () => 'x'.repeat(20) };`,
      {},
      { maxOutputChars: 9 }
    );
    expect(result.truncated).toBe(true);
    expect(result.value).toBe('"xxxxxxxx [TRUNCATED]');
  });
});
