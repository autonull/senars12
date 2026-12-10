import { describe, expect, it } from 'vitest';
import { getCommands } from '../../observe/src/commands/index.js';
import { OBSERVE_COMMAND_META, observeCommandMetas } from '../../observe/src/commands/meta.js';

describe('observe command metadata (TODO17 S4)', () => {
  it('covers exactly the registered handler commands', () => {
    expect(observeCommandMetas.map((m) => m.name).sort()).toEqual([...getCommands().keys()].sort());
    expect(observeCommandMetas).toHaveLength(23);
  });

  it('every handler carries its meta entry verbatim (no drift)', () => {
    for (const [name, handler] of getCommands()) {
      const meta = OBSERVE_COMMAND_META[name as keyof typeof OBSERVE_COMMAND_META];
      expect(meta, name).toBeDefined();
      expect(handler.description).toBe(meta.description);
      expect(handler.usage).toBe(meta.usage);
    }
  });

  it('meta entries carry only name/description/usage (light module contract)', () => {
    for (const meta of observeCommandMetas) {
      expect(Object.keys(meta).sort()).toEqual(['description', 'name', 'usage']);
      expect(meta.usage.startsWith('senars observe ')).toBe(true);
    }
  });
});
