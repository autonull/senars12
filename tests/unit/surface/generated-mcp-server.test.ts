/**
 * GeneratedMCPServer (TODO17 P6 wiring) — construction registers core tools
 * and the initialize tool answers with the configured server identity,
 * without any transport I/O.
 */
import { createGeneratedMCPServer } from '@senars/surface/mcp/generated-server';
import { describe, expect, it } from 'vitest';

const server = () =>
  createGeneratedMCPServer({
    name: 'senars-test',
    version: '0.1.0',
    protocolVersion: '2025-06-18',
    capabilities: { tools: true, resources: true, prompts: true, logging: true, completions: true },
    transport: { type: 'stdio' },
    enableGeneratedTools: false,
    enableElicitation: false,
    logRefPrefix: 'logref:',
  });

describe('GeneratedMCPServer', () => {
  it('registers core tools including initialize', () => {
    const mcp = server().getServer();
    expect(mcp.config.name).toBe('senars-test');
    expect(mcp.tools.has('initialize')).toBe(true);
    expect(mcp.tools.size).toBeGreaterThan(1);
  });

  it('initialize handler answers with the server identity', async () => {
    const tool = server().getServer().tools.get('initialize')!;
    const result = await tool.handler({
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'probe', version: '1' },
    });
    expect(JSON.stringify(result)).toContain('senars-test');
  });
});
