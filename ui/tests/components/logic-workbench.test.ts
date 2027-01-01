import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../src/client/components/instrument/logic-workbench';
import { applyServerMessage } from '../../src/client/core/store-bindings';
import { dispatchCommand } from '../../src/client/core/commands';
import { clearDocumentEntries, $documentEntries } from '../../src/client/core/document';
import { projectDocument } from '../../src/client/core/workspace-projection';
import { $logicEngines, $logicHistory, $logicResult } from '../../src/client/core/store';
import { frames, startFakeWs, stopFakeWs } from '../framework/utils/fake-ws';

const mount = async () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const el = document.createElement('s-logic-workbench') as HTMLElement & {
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

describe('P0 logic workbench surface', () => {
  beforeEach(() => {
    startFakeWs();
    $logicEngines.set([]);
    $logicHistory.set([]);
    $logicResult.set(null);
    clearDocumentEntries();
  });

  afterEach(() => {
    clearDocumentEntries();
    stopFakeWs();
  });

  it('mounts with operation tabs, examples, engines and an honest empty result', async () => {
    const { host, el } = await mount();
    expect(frames).toContainEqual({ type: 'logic.engines' });
    for (const operation of ['prove', 'model', 'counterexample', 'check', 'convert']) {
      expect(el.shadowRoot?.querySelector(`[data-operation="${operation}"]`)).toBeTruthy();
    }
    expect(el.shadowRoot?.querySelector('[data-action="load-example"]')).toBeTruthy();
    expect(el.shadowRoot?.querySelector('s-empty-state')?.getAttribute('heading')).toContain('deterministic logic');
    host.remove();
  });

  it('submits prove with bounded limits and persists the proved result as a workspace block', async () => {
    const { host, el } = await mount();
    input(el, '[data-limit="maxDepth"]', '25');
    await el.updateComplete;
    (el.shadowRoot?.querySelector('[data-action="run-logic"]') as HTMLButtonElement).click();
    const request = frames.find((frame) => frame.type === 'logic.prove') as Record<string, any>;
    expect(request).toBeTruthy();
    expect(request.program).toContain('ancestor(X, Y)');
    expect(request.goal).toBe('ancestor(john, ann)');
    expect(request.limits).toEqual({ maxDepth: 25 });
    expect(request.id).toBeTruthy();

    const certificate = { theorem: { predicate: 'ancestor', args: [], negated: false }, proof: [], engine: 'sld', timestamp: 1, verified: true };
    applyServerMessage({
      type: 'logic.result',
      id: request.id,
      operation: 'prove',
      engine: 'axiomatic',
      ok: true,
      verdict: { status: 'proved', certificate },
      durationMs: 3,
      limits: { maxDepth: 25 },
    });
    await el.updateComplete;

    expect($logicResult.get()?.verdict?.status).toBe('proved');
    expect($logicHistory.get()).toHaveLength(1);
    expect(el.shadowRoot?.querySelector('[data-action="logic-certificate"]')?.textContent).toContain('ancestor');
    expect(el.shadowRoot?.querySelector('[data-action="logic-limits"]')?.textContent).toContain('maxDepth=25');

    const block = projectDocument($documentEntries.get()).blocks.find((item) => item.id === `logic:${request.id}`);
    expect(block?.kind).toBe('code');
    expect(block?.title).toContain('Logic prove');
    expect(block?.text).toContain('ancestor');
    expect(block?.createdBy).toBe('reasoner');

    frames.length = 0;
    (el.shadowRoot?.querySelector('[data-action="logic-check"]') as HTMLButtonElement).click();
    const check = frames.find((frame) => frame.type === 'logic.check') as Record<string, any>;
    expect(check.certificate).toContain('ancestor');
    host.remove();
  });

  it('switches operations, loads examples and sends model/counterexample/convert frames', async () => {
    const { host, el } = await mount();
    (el.shadowRoot?.querySelector('[data-operation="model"]') as HTMLButtonElement).click();
    await el.updateComplete;
    input(el, '[data-limit="maxDomainSize"]', '4');
    await el.updateComplete;
    (el.shadowRoot?.querySelector('[data-action="load-example"]') as HTMLButtonElement).click();
    await el.updateComplete;
    input(el, '[data-input="formula"]', '{"predicate":"Q","args":[],"negated":false}');
    await el.updateComplete;
    frames.length = 0;
    (el.shadowRoot?.querySelector('[data-action="run-logic"]') as HTMLButtonElement).click();
    const model = frames.find((frame) => frame.type === 'logic.model') as Record<string, any>;
    expect(model.formula).toContain('"Q"');
    expect(model.limits).toEqual({ maxDomainSize: 4 });
    applyServerMessage({
      type: 'logic.result',
      id: model.id,
      operation: 'model',
      engine: 'axiomatic',
      ok: true,
      output: '{"domain":["c0"],"interpretation":{}}',
      durationMs: 1,
    });
    await el.updateComplete;

    (el.shadowRoot?.querySelector('[data-operation="convert"]') as HTMLButtonElement).click();
    await el.updateComplete;
    input(el, '[data-input="convert-input"]', 'parent(john, X)');
    input(el, '[data-input="convert-to"]', 'prolog');
    await el.updateComplete;
    (el.shadowRoot?.querySelector('[data-action="run-logic"]') as HTMLButtonElement).click();
    const convert = frames.find((frame) => frame.type === 'logic.convert') as Record<string, any>;
    expect(convert.input).toBe('parent(john, X)');
    expect(convert.to).toBe('prolog');
    host.remove();
  });

  it('shows honest engine availability and disables unavailable runs', async () => {
    const { host, el } = await mount();
    applyServerMessage({
      type: 'logic.enginesListed',
      engines: [
        { engine: 'axiomatic', label: 'Axiomatic SLD', kind: 'deterministic', status: 'available', available: true },
        { engine: 'engine.z3', label: 'Z3', kind: 'oracle', status: 'unavailable', available: false, reason: 'z3 binary missing' },
      ],
    });
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-engine="axiomatic"]')?.getAttribute('data-status')).toBe('available');
    expect(el.shadowRoot?.querySelector('[data-engine="engine.z3"]')?.textContent).toContain('z3 binary missing');

    input(el, '[data-input="engine"]', 'engine.z3');
    await el.updateComplete;
    const run = el.shadowRoot?.querySelector('[data-action="run-logic"]') as HTMLButtonElement;
    expect(run.disabled).toBe(true);
    expect(el.shadowRoot?.querySelector('[data-action="engine-reason"]')?.textContent).toContain('z3 binary missing');
    host.remove();
  });

  it('wires palette commands with args and selects the tab without args', async () => {
    const { host, el } = await mount();
    frames.length = 0;
    expect(dispatchCommand('logic.convert', { input: 'cat --> animal', to: 'json' })).toBe(true);
    expect(frames.some((frame) => frame.type === 'logic.convert')).toBe(true);

    frames.length = 0;
    expect(dispatchCommand('logic.check', {})).toBe(true);
    expect(frames).toHaveLength(0);
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-operation="check"]')?.getAttribute('aria-selected')).toBe('true');
    host.remove();
  });
});
