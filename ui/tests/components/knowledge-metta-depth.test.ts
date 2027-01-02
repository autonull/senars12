import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../src/client/components/knowledge/metta';
import { applyServerMessage } from '../../src/client/core/store-bindings';
import { $mettaResult, $mettaStatus } from '../../src/client/core/store';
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

const status = (overrides: Record<string, unknown> = {}) => ({
  type: 'knowledge.mettaStatus',
  status: {
    availability: { available: true },
    engine: { id: 'engine.metta', provider: '@senars/metta', status: 'available' },
    spaces: [
      {
        id: 'nar-beliefs',
        source: 'nar-beliefs',
        atomCount: 2,
        availability: { available: true },
      },
      {
        id: 'runtime-aux',
        source: 'runtime',
        atomCount: 1,
        availability: { available: true },
      },
    ],
    operations: [
      { id: 'filter', availability: { available: true } },
      { id: 'eval', availability: { available: true }, stateless: true },
      { id: 'define', availability: { available: true }, stateless: true },
      {
        id: 'rewrite',
        availability: { available: false, reason: 'Rewrite traces are not exposed.' },
        stateless: true,
      },
    ],
    rules: [],
    maxAtoms: 100,
    ...overrides,
  },
});

describe('P1 MeTTa space depth', () => {
  beforeEach(() => {
    startFakeWs();
    $mettaResult.set(null);
    $mettaStatus.set(null);
  });
  afterEach(() => stopFakeWs());

  it('requests status, renders health/spaces and sends explicit mode/space', async () => {
    const { host, el } = await mount();
    const root = el.shadowRoot!;
    expect(frames).toContainEqual({ type: 'knowledge.metta.status' });
    expect(frames).toContainEqual({ type: 'knowledge.metta.query', query: '' });

    applyServerMessage(status());
    await el.updateComplete;
    expect(root.querySelector('[data-action="metta-health"]')?.textContent).toContain('available');
    expect(root.querySelector('[data-action="metta-operations"]')?.textContent).toContain(
      'rewrite: unavailable'
    );
    const space = root.querySelector('[data-action="metta-space"]') as HTMLSelectElement;
    expect([...space.options].map((option) => option.value)).toEqual([
      'nar-beliefs',
      'runtime-aux',
    ]);

    const mode = root.querySelector('[data-action="metta-mode"]') as HTMLSelectElement;
    mode.value = 'eval';
    mode.dispatchEvent(new Event('change'));
    space.value = 'runtime-aux';
    space.dispatchEvent(new Event('change'));
    const input = root.querySelector('[data-action="metta-input"]') as HTMLInputElement;
    input.value = '(= $x $x)';
    input.dispatchEvent(new Event('input'));
    frames.length = 0;
    (root.querySelector('[data-action="metta-query"]') as HTMLButtonElement).click();
    const request = frames.find((frame) => frame.type === 'knowledge.metta.query') as Record<string, any>;
    expect(request).toMatchObject({ query: '(= $x $x)', mode: 'eval', space: 'runtime-aux' });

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

  it('offers a define form only when available and shows definition results honestly', async () => {
    const { host, el } = await mount();
    const root = el.shadowRoot!;
    applyServerMessage(status());
    await el.updateComplete;
    const defineInput = root.querySelector('[data-action="metta-define-input"]') as HTMLInputElement;
    expect(defineInput).toBeTruthy();
    defineInput.value = '(= (add $x 0) $x)';
    defineInput.dispatchEvent(new Event('input'));
    frames.length = 0;
    (root.querySelector('[data-action="metta-define"]') as HTMLButtonElement).click();
    expect(frames).toContainEqual({
      type: 'knowledge.metta.query',
      query: '(= (add $x 0) $x)',
      mode: 'define',
    });

    applyServerMessage({
      type: 'knowledge.mettaResult',
      query: '(= (add $x 0) $x)',
      atoms: [],
      result: 'Defined (add $x 0) -> $x',
      mode: 'define',
      format: 'define',
      space: 'nar-beliefs',
      trace: [],
    });
    await el.updateComplete;
    expect(root.querySelector('[data-action="metta-format"]')?.textContent).toContain('stored');
    expect(root.querySelector('[data-action="metta-result"]')?.textContent).toContain('Defined');

    applyServerMessage({
      type: 'knowledge.mettaResult',
      query: '(add 2 0)',
      atoms: [],
      result: '2',
      mode: 'eval',
      format: 'eval',
      space: 'nar-beliefs',
      trace: ['(add 2 0) -> 2'],
    });
    await el.updateComplete;
    expect(root.querySelector('[data-action="metta-trace"]')?.textContent).toContain('(add 2 0) -> 2');
    host.remove();
  });

  it('lists definitions and requests a reset', async () => {
    const { host, el } = await mount();
    const root = el.shadowRoot!;
    applyServerMessage(status({ rules: ['(= (add $x 0) $x)'] }));
    await el.updateComplete;
    expect(root.querySelectorAll('[data-metta-rule]')).toHaveLength(1);
    expect(root.querySelector('[data-metta-rule]')?.textContent).toContain('(= (add $x 0) $x)');

    frames.length = 0;
    (root.querySelector('[data-action="metta-reset"]') as HTMLButtonElement).click();
    expect(frames).toContainEqual({ type: 'knowledge.metta.query', query: '', mode: 'reset' });

    applyServerMessage({
      type: 'knowledge.mettaResult',
      query: '',
      atoms: [],
      result: 'Cleared definitions',
      mode: 'reset',
      format: 'reset',
      space: 'nar-beliefs',
    });
    await el.updateComplete;
    expect(root.querySelector('[data-action="metta-format"]')?.textContent).toContain(
      'Definitions cleared'
    );
    host.remove();
  });

  it('shows honest unavailable states for engine, operations and queries', async () => {
    const { host, el } = await mount();
    const root = el.shadowRoot!;
    applyServerMessage(
      status({
        availability: { available: false, reason: 'MeTTa runtime is unavailable.' },
        engine: {
          id: 'engine.metta',
          provider: '@senars/metta',
          status: 'unavailable',
          reason: 'MeTTa runtime is unavailable.',
        },
        spaces: [
          {
            id: 'nar-beliefs',
            source: 'nar-beliefs',
            atomCount: 0,
            availability: { available: false, reason: 'No NAR runtime is attached.' },
          },
        ],
        operations: [
          { id: 'filter', availability: { available: true } },
          {
            id: 'eval',
            availability: { available: false, reason: 'MeTTa runtime is unavailable.' },
            stateless: true,
          },
          {
            id: 'define',
            availability: {
              available: false,
              reason: 'Definitions are not persisted by the current stateless MeTTa runtime.',
            },
            stateless: true,
          },
          {
            id: 'rewrite',
            availability: { available: false, reason: 'Rewrite traces are not exposed.' },
            stateless: true,
          },
        ],
      })
    );
    await el.updateComplete;
    expect(root.querySelector('[data-action="metta-health"]')?.textContent).toContain('unavailable');
    expect(root.querySelector('[data-action="metta-define-note"]')?.textContent).toContain(
      'not persisted'
    );
    expect(root.querySelector('[data-action="metta-define"]')).toBeNull();
    const space = root.querySelector('[data-action="metta-space"] option') as HTMLOptionElement;
    expect(space.disabled).toBe(true);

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
    expect(root.querySelector('[data-action="metta-unavailable"]')?.textContent).toContain(
      'MeTTa is unavailable'
    );
    host.remove();
  });
});
