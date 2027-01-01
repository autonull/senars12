import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../src/client/components/knowledge/metta';
import { applyServerMessage } from '../../src/client/core/store-bindings';
import { $mettaResult } from '../../src/client/core/store';
import { frames, startFakeWs, stopFakeWs } from '../framework/utils/fake-ws';

const mount = async () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const el = document.createElement('s-knowledge-metta') as HTMLElement & {
    updateComplete: Promise<boolean>;
    setSurfaceActivity?: (active: boolean, visible: boolean) => void;
  };
  host.appendChild(el);
  el.setSurfaceActivity?.(true, true);
  await new Promise((resolve) => setTimeout(resolve, 0));
  await el.updateComplete;
  return { host, el };
};

describe('P1 MeTTa space depth', () => {
  beforeEach(() => {
    startFakeWs();
    $mettaResult.set(null);
  });
  afterEach(() => stopFakeWs());

  it('sends explicit mode/space when chosen and renders format/space feedback', async () => {
    const { host, el } = await mount();
    const root = el.shadowRoot!;
    expect(frames).toContainEqual({ type: 'knowledge.metta.query', query: '' });
    const mode = root.querySelector('[data-action="metta-mode"]') as HTMLSelectElement;
    mode.value = 'eval';
    mode.dispatchEvent(new Event('change'));
    const space = root.querySelector('[data-action="metta-space"]') as HTMLInputElement;
    space.value = 'unknown-space';
    space.dispatchEvent(new Event('input'));
    const input = root.querySelector('[data-action="metta-input"]') as HTMLInputElement;
    input.value = '(= $x $x)';
    input.dispatchEvent(new Event('input'));
    frames.length = 0;
    (root.querySelector('[data-action="metta-query"]') as HTMLButtonElement).click();
    const request = frames.find((frame) => frame.type === 'knowledge.metta.query') as Record<string, any>;
    expect(request).toMatchObject({ query: '(= $x $x)', mode: 'eval', space: 'unknown-space' });

    applyServerMessage({
      type: 'knowledge.mettaResult',
      query: '(= $x $x)',
      atoms: [],
      error: 'Unknown MeTTa space "unknown-space". Available: nar-beliefs.',
      mode: 'eval',
      format: 'error',
      space: 'unknown-space',
      unavailable: false,
    });
    await el.updateComplete;
    expect(root.querySelector('[data-action="metta-error"]')?.textContent).toContain('Unknown MeTTa space');
    expect(root.querySelector('[data-action="metta-format"]')?.textContent).toContain('error');
    expect(root.querySelector('[data-action="metta-format"]')?.textContent).toContain('space unknown-space');
    host.remove();
  });

  it('shows an honest unavailable state and definition result label', async () => {
    const { host, el } = await mount();
    const root = el.shadowRoot!;
    applyServerMessage({
      type: 'knowledge.mettaResult',
      query: '(= $x $x)',
      atoms: [],
      result: 'defined',
      mode: 'eval',
      format: 'define',
      space: 'nar-beliefs',
    });
    await el.updateComplete;
    expect(root.querySelector('[data-action="metta-format"]')?.textContent).toContain('stateless');
    expect(root.querySelector('[data-action="metta-result"]')?.textContent).toBe('defined');

    applyServerMessage({
      type: 'knowledge.mettaResult',
      query: '',
      atoms: [],
      error: 'MeTTa is unavailable for the active backend.',
      mode: 'auto',
      format: 'error',
      unavailable: true,
    });
    await el.updateComplete;
    expect(root.querySelector('[data-action="metta-unavailable"]')?.textContent).toContain('MeTTa is unavailable');
    host.remove();
  });
});
