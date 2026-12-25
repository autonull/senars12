import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../src/client/components/components-panel';
import {
  $agentComponentSource,
  $agentComponentTest,
  $agentComponents,
  $channels,
  $connections,
} from '../../src/client/core/store';
import { connect, disconnect } from '../../src/client/core/ws-client';

class FakeSocket {
  static readonly OPEN = 1;
  readonly readyState = 1;
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: (() => void) | null = null;
  constructor() {
    sockets.push(this);
  }
  send(text: string): void {
    frames.push(JSON.parse(text) as Record<string, unknown>);
  }
  close(): void {}
}

const frames: Record<string, unknown>[] = [];
const sockets: FakeSocket[] = [];
let originalWebSocket: typeof WebSocket;

describe('Operate Components panel (F4 self-extension surface)', () => {
  beforeEach(() => {
    frames.length = 0;
    sockets.length = 0;
    originalWebSocket = globalThis.WebSocket;
    globalThis.WebSocket = FakeSocket as unknown as typeof WebSocket;
    connect();
    $agentComponents.set([
      {
        id: 'tools/double',
        role: 'tools',
        name: 'double',
        hash: 'abc',
        version: 2,
        enabled: true,
        description: 'Double a number',
        declaredCapabilities: ['now'],
      },
    ]);
    $agentComponentSource.set({ id: 'tools/double', source: 'v2', previous: 'v1' });
    $agentComponentTest.set({ id: 'tools/double', ok: true, value: { value: 42 } });
    $connections.set([
      { id: 'cli', name: 'CLI', type: 'cli', state: 'connected', enabled: true, messageCount: 3, errorCount: 0 },
    ]);
    $channels.set([
      { id: 'channels/echo', role: 'channels', name: 'echo', hash: 'def', version: 1, enabled: true, description: 'Echo' },
    ]);
  });

  it('renders source/diff, capabilities, test results, connections and channel status', async () => {
    const el = document.createElement('s-components-panel') as HTMLElement & { toggle(): void };
    document.body.appendChild(el);
    await el.updateComplete;
    await el.updateComplete;
    el.toggle();
    await el.updateComplete;
    const root = el.shadowRoot!;
    expect(root.querySelector('[data-component="tools/double"]')?.textContent).toContain('now');
    expect(root.querySelector('[data-action="source"]')?.textContent).toContain('- v1\n+ v2');
    expect(root.querySelector('[data-action="test-result"]')?.textContent).toContain('42');
    expect(root.querySelector('[data-connection="cli"]')?.textContent).toContain('connected');
    expect(root.querySelector('[data-channel="channels/echo"]')?.textContent).toContain('enabled');
    expect(frames.some((f) => f.type === 'components.list')).toBe(true);
    expect(frames.some((f) => f.type === 'connections.list')).toBe(true);

    (root.querySelector('[data-action="rollback"]') as HTMLButtonElement).click();
    (root.querySelector('[data-action="connection-toggle"]') as HTMLButtonElement).click();
    (root.querySelector('[data-action="channel-toggle"]') as HTMLButtonElement).click();
    expect(frames).toContainEqual({ type: 'components.rollback', id: 'tools/double', version: 1 });
    expect(frames).toContainEqual({ type: 'connections.configure', id: 'cli', enabled: false });
    expect(frames).toContainEqual({ type: 'components.setEnabled', id: 'channels/echo', enabled: false });
    el.remove();
  });

  afterEach(() => {
    disconnect();
    globalThis.WebSocket = originalWebSocket;
  });
});
