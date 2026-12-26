import { describe, expect, it } from 'vitest';
import { $agentLearning, $agentSelfMod, $agentStatus } from '../../src/client/core/store';
import '../../src/client/components/config-hud';
import '../../src/client/components/overlays/provider';
import '../../src/client/components/provider-spend';
import '../../src/client/components/runs-panel';
import { startFakeWs, stopFakeWs, frames } from '../framework/utils/fake-ws';

const settled = (el: HTMLElement): Promise<boolean> =>
  (el as unknown as { updateComplete: Promise<boolean> }).updateComplete;

describe('F7 provider spend view and Stage C self-mod surface', () => {
  it('renders spend in the provider overlay, config HUD and provider-spend component', async () => {
    $agentStatus.set({
      id: 'adaptive', name: 'Adaptive', engine: 'adaptive', state: 'idle', pendingInput: [],
      capabilities: { engine: 'adaptive', supports: { chat: true, beliefs: false, drives: false, skills: false, ltm: false, rlfp: false, selfReasoning: false, autonomyLoop: true } },
      spend: {
        calls: 4, tokens: 120, inputTokens: 80, outputTokens: 40,
        latencyMs: 400, lastLatencyMs: 90, backupCalls: 1, failures: 1,
        provider: 'mock-primary', model: 'mock-1',
      },
    });
    const host = document.createElement('div');
    document.body.appendChild(host);
    const spend = document.createElement('s-provider-spend');
    host.appendChild(spend);
    await settled(spend);
    const text = spend.shadowRoot?.textContent ?? '';
    expect(text).toContain('4 calls');
    expect(text).toContain('120 tokens (80 in / 40 out)');
    expect(text).toContain('100 ms avg');
    expect(text).toContain('1 backup');
    expect(text).toContain('1 failed');
    expect(text).toContain('mock-primary / mock-1');

    const hud = document.createElement('config-hud');
    host.appendChild(hud);
    await settled(hud);
    const hudSpend = hud.shadowRoot?.querySelector('s-provider-spend');
    expect(hudSpend).toBeTruthy();
    await settled(hudSpend!);
    expect(hudSpend?.shadowRoot?.textContent).toContain('120 tokens');

    const provider = document.createElement('s-provider');
    host.appendChild(provider);
    await settled(provider);
    const providerSpend = provider.shadowRoot?.querySelector('s-provider-spend');
    expect(providerSpend).toBeTruthy();
    await settled(providerSpend!);
    expect(providerSpend?.shadowRoot?.textContent).toContain('4 calls');
    host.remove();
  });

  it('renders shadow CI status and proposal form in the Exceed tab', async () => {
    startFakeWs();
    $agentSelfMod.set({ enabled: true, allowedPaths: ['packages/agent/src/capabilities/'] });
    $agentLearning.set({
      proposals: [{
        id: 'prop-1', at: 1, kind: 'component', title: 'Source patch: packages/agent/src/capabilities/x.ts',
        rationale: 'bounded fix', confidence: 0.9, status: 'proposed', evidence: [],
        patch: { file: 'packages/agent/src/capabilities/x.ts', contents: 'export const x = 1;' },
        shadow: { ok: true, passed: 3, total: 3, diff: '+export const x = 1;' },
      }],
      stats: { feedback: 0, proposed: 1, applied: 0, rejected: 0 },
    });
    const host = document.createElement('div');
    document.body.appendChild(host);
    const panel = document.createElement('s-runs-panel') as HTMLElement & {
      show(tab: 'exceed'): void; updateComplete: Promise<boolean>;
    };
    host.appendChild(panel);
    await settled(panel);
    panel.show('exceed');
    await settled(panel);
    const root = panel.shadowRoot!;
    expect(root.querySelector('[data-action="proposal-patch"]')?.textContent).toContain('packages/agent/src/capabilities/x.ts');
    expect(root.querySelector('[data-action="proposal-shadow"]')?.textContent).toContain('shadow CI passed (3/3)');
    expect(frames).toContainEqual({ type: 'selfmod.status' });

    const file = root.querySelector('[aria-label="Patch file"]') as HTMLInputElement;
    const source = root.querySelector('[aria-label="Patch source"]') as HTMLTextAreaElement;
    file.value = 'packages/agent/src/capabilities/y.ts';
    file.dispatchEvent(new Event('input'));
    source.value = 'export const y = 2;';
    source.dispatchEvent(new Event('input'));
    (root.querySelector('[data-action="selfmod-propose"]') as HTMLButtonElement).click();
    expect(frames).toContainEqual({
      type: 'selfmod.propose',
      patch: { file: 'packages/agent/src/capabilities/y.ts', contents: 'export const y = 2;' },
    });
    host.remove();
    stopFakeWs();
  });
});
