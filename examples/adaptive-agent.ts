import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ComponentWorkspace } from '@senars/agent/capabilities';

const DOUBLE = `export const component = {
  name: 'double',
  description: 'Double a number in the bounded sandbox',
  parameters: { type: 'object', properties: { n: { type: 'number' } }, required: ['n'], additionalProperties: false },
  run: async (input) => ({ value: input.n * 2 }),
};`;

const TRIPLE = `export const component = {
  name: 'double',
  description: 'Triple a number in the bounded sandbox',
  parameters: { type: 'object', properties: { n: { type: 'number' } }, required: ['n'], additionalProperties: false },
  run: async (input) => ({ value: input.n * 3 }),
};`;

const root = await mkdtemp(join(tmpdir(), 'senars-adaptive-example-'));
try {
  const workspace = new ComponentWorkspace(root);
  await workspace.write('tools', 'double', DOUBLE);
  const first = await workspace.scan();
  const active = first.tools.find((t) => t.name === 'double');
  if (!active) throw new Error('Tool did not activate');
  console.log('v1 execute:', await active.execute({ n: 21 }));

  await workspace.write('tools', 'double', TRIPLE);
  const second = await workspace.scan();
  console.log('v2 execute:', await second.tools.find((t) => t.name === 'double')?.execute({ n: 21 }));

  await workspace.rollback('tools/double', 1);
  const restored = await workspace.scan();
  console.log('rollback execute:', await restored.tools.find((t) => t.name === 'double')?.execute({ n: 21 }));
} finally {
  await rm(root, { recursive: true, force: true });
}
