import { WORKSPACE_STATE_STORAGE_KEY } from '../../src/client/core/workspace-state';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../src/client/components/composer';
import {
  $documentEntries,
  clearDocumentEntries,
  COMPOSER_DRAFT_ID,
  draftEntryFor,
} from '../../src/client/core/document';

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

beforeEach(() => {
  clearDocumentEntries();
  localStorage.removeItem(WORKSPACE_STATE_STORAGE_KEY);
});

afterEach(() => {
  document.body.innerHTML = '';
  clearDocumentEntries();
  localStorage.removeItem(WORKSPACE_STATE_STORAGE_KEY);
});

describe('composer draft replay', () => {
  it('persists the draft and restores it into a remounted docked composer', async () => {
    const first = await mount();
    await type(first, 'Robins are birds.');
    expect(draftEntryFor(COMPOSER_DRAFT_ID)?.text).toBe('Robins are birds.');
    expect($documentEntries.get()).toHaveLength(1);
    first.remove();

    const second = await mount();
    expect(second.shadowRoot?.querySelector<HTMLTextAreaElement>('textarea')?.value).toBe(
      'Robins are birds.'
    );
  });

  it('clears a persisted draft when the input is cleared or sent', async () => {
    const el = await mount();
    await type(el, 'draft text');
    await type(el, '');
    expect(draftEntryFor(COMPOSER_DRAFT_ID)).toBeUndefined();
  });
});
