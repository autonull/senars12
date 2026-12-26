import type { ComponentWorkspace } from './workspace';

export const BOOTSTRAP_COMPONENT_SOURCES: Readonly<Record<'send' | 'nop' | 'shell', string>> = {
  send: `export const component = {
  name: 'send',
  description: 'Deliver a message to the enabled channel',
  parameters: {
    type: 'object',
    properties: { message: { type: 'string' } },
    required: ['message'],
    additionalProperties: false,
  },
  capabilities: ['send'],
  run: async (input, ctx) => {
    if (!ctx.send) throw new Error('send capability unavailable');
    return { ok: true, result: await ctx.send(String(input.message ?? '')) };
  },
};`,
  nop: `export const component = {
  name: 'nop',
  description: 'No operation: yield control to the adaptive loop',
  parameters: { type: 'object', properties: {}, additionalProperties: false },
  run: async () => ({ ok: true, nop: true }),
};`,
  shell: `export const component = {
  name: 'shell',
  description: 'Run an approved workspace-scoped command',
  parameters: {
    type: 'object',
    properties: {
      command: { type: 'string' },
      args: { type: 'array', items: { type: 'string' } },
    },
    required: ['command'],
    additionalProperties: false,
  },
  capabilities: ['exec'],
  run: async (input, ctx) => {
    if (!ctx.exec) throw new Error('exec capability unavailable');
    const args = Array.isArray(input.args) ? input.args.map(String) : [];
    return { result: await ctx.exec(String(input.command), args) };
  },
};`,
};

export interface BootstrapResult {
  generated: string[];
  executed: string[];
  results: Record<string, { ok: boolean; value?: unknown; error?: string }>;
  errors: string[];
}

const BOOTSTRAP_INPUTS: Record<'send' | 'nop' | 'shell', Record<string, unknown>> = {
  send: { message: 'bootstrap' },
  nop: {},
  shell: { command: 'node', args: ['-e', 'process.stdout.write("ok")'] },
};

/** Regenerate the built-in send/nop/shell tools as workspace components and execute them. */
export async function bootstrapWorkspace(workspace: ComponentWorkspace): Promise<BootstrapResult> {
  const result: BootstrapResult = { generated: [], executed: [], results: {}, errors: [] };
  for (const name of ['send', 'nop', 'shell'] as const) {
    try {
      await workspace.write('tools', name, BOOTSTRAP_COMPONENT_SOURCES[name]);
      result.generated.push(`tools/${name}`);
    } catch (error) {
      result.errors.push(`tools/${name}: ${(error as Error).message}`);
    }
  }
  const snapshot = await workspace.scan();
  for (const error of snapshot.errors) {
    if (error.id.startsWith('tools/')) result.errors.push(`${error.id}: ${error.error}`);
  }
  for (const name of ['send', 'nop', 'shell'] as const) {
    const id = `tools/${name}`;
    if (!snapshot.components.some((c) => c.id === id && !c.error)) continue;
    try {
      const outcome = await workspace.test(id, BOOTSTRAP_INPUTS[name]);
      result.results[id] = { ok: true, value: outcome.value };
      result.executed.push(id);
    } catch (error) {
      const message = (error as Error).message;
      result.results[id] = { ok: false, error: message };
      result.errors.push(`${id}: ${message}`);
    }
  }
  return result;
}
