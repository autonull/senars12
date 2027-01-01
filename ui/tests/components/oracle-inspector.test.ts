import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../src/client/components/instrument/oracle-inspector';
import { applyServerMessage } from '../../src/client/core/store-bindings';
import { $oracleEngines, $oracleHistory, $oracleOperations, $oracleResult } from '../../src/client/core/store';
import { frames, startFakeWs, stopFakeWs } from '../framework/utils/fake-ws';

const mount = async () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const el = document.createElement('s-oracle-inspector') as HTMLElement & {
    updateComplete: Promise<boolean>;
    surfaceApi?: () => Record<string, (...args: unknown[]) => unknown>;
  };
  host.appendChild(el);
  await el.updateComplete;
  return { host, el };
};

const input = (el: HTMLElement, selector: string, value: string) => {
  const node = el.shadowRoot?.querySelector(selector) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
  if (!node) throw new Error(`missing ${selector}`);
  node.value = value;
  node.dispatchEvent(new Event('input', { bubbles: true }));
  node.dispatchEvent(new Event('change', { bubbles: true }));
};

describe('P1 oracle inspector surface', () => {
  beforeEach(() => {
    startFakeWs();
    $oracleEngines.set([]);
    $oracleOperations.set([]);
    $oracleResult.set(null);
    $oracleHistory.set([]);
  });

  afterEach(() => stopFakeWs());

  it('mounts, requests engine probes and renders honest availability plus catalog', async () => {
    const { host, el } = await mount();
    expect(frames).toContainEqual({ type: 'oracle.engines' });
    expect(el.shadowRoot?.querySelector('s-empty-state')).toBeTruthy();

    applyServerMessage({
      type: 'oracle.enginesListed',
      engines: [
        {
          engine: 'engine.z3',
          label: 'Z3 SMT',
          provider: 'z3-wasm',
          status: 'available',
          available: true,
          specs: [{ key: 'engine.z3', operation: 'engine.z3', provider: 'z3', name: 'Z3', description: 'solve', requiredEnv: [], costMilli: 0, maxLatencyMs: 30000, offlineCapable: true }],
        },
        {
          engine: 'engine.custom',
          label: 'Custom engine',
          provider: 'custom',
          status: 'unavailable',
          available: false,
          reason: 'No custom oracle adapter configured.',
          required: 'SENARS_ORACLE_CUSTOM',
          specs: [],
        },
      ],
      operations: [
        { key: 'engine.z3', operation: 'engine.z3', provider: 'z3', name: 'Z3', description: 'solve', requiredEnv: [], runnable: true, engine: 'engine.z3' },
        { key: 'lm.generateText', operation: 'lm.generateText', provider: 'openai', name: 'LM', description: 'text', requiredEnv: ['OPENAI_API_KEY'], costMilli: 500, maxLatencyMs: 30000, offlineCapable: false, runnable: false },
      ],
    });
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-engine="engine.z3"]')?.getAttribute('data-status')).toBe('available');
    expect(el.shadowRoot?.querySelector('[data-operation="lm.generateText"]')?.textContent).toContain('OPENAI_API_KEY');
    expect(el.shadowRoot?.querySelector('[data-engine="engine.custom"]')?.textContent).toContain('No custom oracle adapter configured.');
    host.remove();
  });

  it('disables unavailable runs and sends bounded oracle.run for available engines', async () => {
    const { host, el } = await mount();
    applyServerMessage({
      type: 'oracle.enginesListed',
      engines: [
        { engine: 'engine.metta', label: 'MeTTa', provider: 'metta', status: 'available', available: true, specs: [] },
        { engine: 'engine.custom', label: 'Custom engine', provider: 'custom', status: 'unavailable', available: false, reason: 'missing adapter', specs: [] },
      ],
      operations: [],
    });
    await el.updateComplete;
    input(el, '[data-input="oracle-engine"]', 'engine.custom');
    await el.updateComplete;
    expect((el.shadowRoot?.querySelector('[data-action="run-oracle"]') as HTMLButtonElement).disabled).toBe(true);
    expect(el.shadowRoot?.querySelector('[data-action="oracle-unavailable-reason"]')?.textContent).toContain('missing adapter');

    input(el, '[data-input="oracle-engine"]', 'engine.metta');
    input(el, '[data-input="oracle-input"]', '(+ 2 3)');
    input(el, '[data-limit="maxSteps"]', '50');
    await el.updateComplete;
    frames.length = 0;
    (el.shadowRoot?.querySelector('[data-action="run-oracle"]') as HTMLButtonElement).click();
    const request = frames.find((frame) => frame.type === 'oracle.run') as Record<string, any>;
    expect(request).toBeTruthy();
    expect(request.engine).toBe('engine.metta');
    expect(request.input).toBe('(+ 2 3)');
    expect(request.limits).toEqual({ maxSteps: 50 });
    expect(request.id).toBeTruthy();

    applyServerMessage({
      type: 'oracle.result',
      id: request.id,
      engine: 'engine.metta',
      ok: true,
      output: '{\n  "value": "5"\n}',
      durationMs: 2,
      provider: 'metta',
      limits: { maxSteps: 50 },
    });
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-action="oracle-output"]')?.textContent).toContain('"value": "5"');
    expect(el.shadowRoot?.querySelector('[data-action="oracle-limits"]')?.textContent).toContain('maxSteps=50');
    expect($oracleResult.get()?.ok).toBe(true);
    expect($oracleHistory.get()).toHaveLength(1);
    host.remove();
  });

  it('shows structured errors and history for failed runs', async () => {
    const { host, el } = await mount();
    applyServerMessage({
      type: 'oracle.enginesListed',
      engines: [{ engine: 'engine.metta', label: 'MeTTa', provider: 'metta', status: 'available', available: true, specs: [] }],
      operations: [],
    });
    await el.updateComplete;
    input(el, '[data-input="oracle-engine"]', 'engine.metta');
    await el.updateComplete;
    (el.shadowRoot?.querySelector('[data-action="run-oracle"]') as HTMLButtonElement).click();
    const request = frames.find((frame) => frame.type === 'oracle.run') as Record<string, any>;
    applyServerMessage({
      type: 'oracle.result',
      id: request.id,
      engine: 'engine.metta',
      ok: false,
      error: { code: 'invalid_input', message: 'MeTTa requires an expression.', remedy: 'Provide an expression.' },
      durationMs: 1,
    });
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-action="oracle-error"]')?.textContent).toContain('invalid_input');
    expect(el.shadowRoot?.querySelector('[data-action="oracle-error"]')?.textContent).toContain('Provide an expression.');
    expect(el.shadowRoot?.querySelector('[data-oracle-history]')?.textContent).toContain('invalid_input');
    host.remove();
  });
});
