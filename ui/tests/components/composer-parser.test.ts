import { WORKSPACE_STATE_STORAGE_KEY } from '../../src/client/core/workspace-state';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../src/client/components/composer';
import { setCapability } from '../../src/client/core/capabilities';
import {
  clearDocumentEntries,
  $documentEntries,
} from '../../src/client/core/document';
import { clearActivity, latestOutcomes } from '../../src/client/core/outcome';
import { registerParser, resetParsers } from '../../src/client/core/parser';
import { $chatMessages } from '../../src/client/core/store';

type ComposerEl = HTMLElement & {
  updateComplete: Promise<unknown>;
  placement: 'docked' | 'floating';
};

const mount = async (): Promise<ComposerEl> => {
  const el = document.createElement('senars-composer') as ComposerEl;
  el.placement = 'docked';
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
};

const type = async (el: ComposerEl, value: string): Promise<void> => {
  const textarea = el.shadowRoot?.querySelector<HTMLTextAreaElement>('textarea');
  if (!textarea) throw new Error('missing textarea');
  textarea.value = value;
  textarea.dispatchEvent(new Event('input'));
  await el.updateComplete;
};

const settle = async (el: ComposerEl): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await el.updateComplete;
};

beforeEach(() => {
  clearActivity();
  clearDocumentEntries();
  localStorage.removeItem(WORKSPACE_STATE_STORAGE_KEY);
  $chatMessages.set([]);
  setCapability('reasoning', false);
});

afterEach(() => {
  document.body.innerHTML = '';
  clearActivity();
  clearDocumentEntries();
  localStorage.removeItem(WORKSPACE_STATE_STORAGE_KEY);
  setCapability('reasoning', false);
});

describe('composer parser chain integration', () => {
  it('records an explicit unparsed turn and outcome instead of sending plain text', async () => {
    const el = await mount();
    await type(el, 'hello there');
    el.shadowRoot?.querySelector<HTMLButtonElement>('.send-btn')?.click();
    await settle(el);

    const entries = $documentEntries.get();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      kind: 'unparsed',
      text: 'hello there',
      template: '<hello --> there>.',
    });
    expect(latestOutcomes()[0]).toMatchObject({ status: 'unparsed', intent: 'parser.parse' });
    expect(el.shadowRoot?.querySelector('[data-action="outcome"]')?.getAttribute('data-status')).toBe(
      'unparsed'
    );
    expect(
      el.shadowRoot?.querySelector('[data-action="gate-verdict"]')?.getAttribute('data-verdict')
    ).toBe('unparsed');
    expect($chatMessages.get()).toHaveLength(0);
  });

  it('surfaces candidate alternatives and an explicit ambiguity flag', async () => {
    resetParsers();
    registerParser({
      id: 'multi',
      label: 'Multi',
      capabilities: ['test'],
      priority: 60,
      available: () => true,
      parse: () => [
        {
          parserId: 'multi',
          text: '<one --> two>.',
          taskType: 'belief',
          confidence: 0.6,
          provenance: { parserId: 'multi', parserLabel: 'Multi' },
        },
        {
          parserId: 'multi',
          text: '<one --> thing>.',
          taskType: 'belief',
          confidence: 0.4,
          provenance: { parserId: 'multi', parserLabel: 'Multi' },
        },
      ],
    });
    try {
      const el = await mount();
      await type(el, 'ambiguous words');
      el.shadowRoot?.querySelector<HTMLButtonElement>('.send-btn')?.click();
      await settle(el);

      const proposal = el.shadowRoot?.querySelector('[data-action="parser-proposal"]');
      expect(proposal?.getAttribute('data-ambiguous')).toBe('true');
      expect(
        el.shadowRoot?.querySelectorAll('[data-action="proposal-candidate"]')
      ).toHaveLength(2);
      expect(el.shadowRoot?.querySelector('[data-action="proposal-alternatives"]')?.textContent).toContain(
        '2 candidates'
      );
    } finally {
      resetParsers();
    }
  });

  it('offers inline confirmation for a below-threshold proposal', async () => {
    const el = await mount();
    await type(el, 'Robins are birds.');
    el.shadowRoot?.querySelector<HTMLButtonElement>('.send-btn')?.click();
    await settle(el);

    const proposal = el.shadowRoot?.querySelector('[data-action="parser-proposal"]');
    expect(proposal?.textContent).toContain('Heuristic');
    expect(proposal?.textContent).toContain('<robins --> birds>.');
    expect(el.shadowRoot?.querySelector<HTMLTextAreaElement>('textarea')?.value).toBe(
      'Robins are birds.'
    );
    expect(latestOutcomes()).toHaveLength(0);
  });

  it('accepts Narsese immediately and records a refusal outcome when reasoning is unavailable', async () => {
    const el = await mount();
    await type(el, '<bird --> animal>.');
    el.shadowRoot?.querySelector<HTMLButtonElement>('.send-btn')?.click();
    await settle(el);

    expect(latestOutcomes()[0]).toMatchObject({
      intent: 'reasoning.submit',
      status: 'refused',
    });
    expect(
      $documentEntries.get().find((entry) => entry.kind === 'task')
    ).toMatchObject({ status: 'refused', correlationId: latestOutcomes()[0]?.id });
    expect(
      el.shadowRoot?.querySelector('[data-action="gate-verdict"]')?.getAttribute('data-verdict')
    ).toBe('refused');
    expect(el.shadowRoot?.querySelector<HTMLTextAreaElement>('textarea')?.value).toBe('');
  });
});
