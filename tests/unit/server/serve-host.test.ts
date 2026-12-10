import { Agent, NAREngine } from '@senars/agent';
import { InMemoryEventLog } from '@senars/log';
import { startAgentUI, type TestServer } from '@senars/ui/server';
import { afterEach, describe, expect, it } from 'vitest';

describe('serve http host binding (R1 first-run defect)', () => {
  let server: TestServer | undefined;
  let agent: Agent | undefined;

  afterEach(async () => {
    await server?.close();
    await agent?.stop();
    server = undefined;
    agent = undefined;
  });

  it('honors an explicit 127.0.0.1 bind: /health answers on IPv4 loopback', async () => {
    agent = new Agent({ id: 'serve-host-test', log: new InMemoryEventLog() });
    const narEngine = new NAREngine(undefined, agent.emitCognitive.bind(agent));
    agent.registerEngine('nar', narEngine);
    await agent.start();

    server = await startAgentUI(agent, { port: 0, host: '127.0.0.1' });
    const res = await fetch(`http://127.0.0.1:${server.address().port}/health`);
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({ status: 'ok' });
  });
});
