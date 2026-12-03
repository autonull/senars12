import { describe, expect, it } from 'vitest';
import { describePTYFailure } from '../src/console-recorder.js';

describe('describePTYFailure', () => {
  it('keeps the reason and drops the require stack', () => {
    const error = new Error(
      "Cannot find module './prebuilds/linux-x64/pty.node'\nRequire stack:\n- /repo/node_modules/node-pty/lib/utils.js"
    );

    expect(describePTYFailure(error)).toBe("Cannot find module './prebuilds/linux-x64/pty.node'");
  });

  it('handles a non-Error value', () => {
    expect(describePTYFailure('no pty')).toBe('no pty');
  });
});
