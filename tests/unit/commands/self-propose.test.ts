import { describe, expect, it } from 'vitest';
import { selfCommands } from '../../../src/commands/self';
import type { CommandContext } from '../../../src/commands/types';

/**
 * Successor-plan dogfood (TODO15 §6/S5.4): `/self-propose-plan` proposes a
 * successor plan in-system through the policy judge — self-tool tier holds it
 * pending human cosign, the literal deletion criterion's first leg.
 */
describe('/self-propose-plan', () => {
  const command = selfCommands.find((c) => c.name === '/self-propose-plan');
  const ctx = {} as CommandContext;

  it('is registered with alias', () => {
    expect(command).toBeDefined();
    expect(command!.aliases).toContain('.self-propose-plan');
  });

  it('proposes in-system and holds for cosign (policy tier)', async () => {
    const result = await command!.execute(['Draft', 'successor', 'plan'], ctx);
    expect(result).toContain('pending cosign');
    expect(result).toContain('successor-plan:draft-successor-plan');
  });

  it('refuses empty titles with usage', async () => {
    const result = await command!.execute([], ctx);
    expect(result).toContain('Usage:');
  });
});
