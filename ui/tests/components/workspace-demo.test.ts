import { WORKSPACE_STATE_STORAGE_KEY } from '../../src/client/core/workspace-state';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../src/client/components/composer';
import { clearDocumentEntries } from '../../src/client/core/document';
import { DEMO_ANSWER, DEMO_QUESTION, exitOfflineDemo } from '../../src/client/core/demo';
import { $chatMessages, $demoMode } from '../../src/client/core/store';

type ComposerEl = HTMLElement & { updateComplete: Promise<unknown>; placement: 'docked' | 'floating' };

beforeEach(() => {
  $chatMessages.set([]);
  $demoMode.set(false);
  clearDocumentEntries();
  localStorage.removeItem(WORKSPACE_STATE_STORAGE_KEY);
});

afterEach(() => {
  $chatMessages.set([]);
  $demoMode.set(false);
  clearDocumentEntries();
  localStorage.removeItem(WORKSPACE_STATE_STORAGE_KEY);
  document.body.innerHTML = '';
});

describe('workspace offline demo', () => {
  it('starts the labeled guided demo in one click from the composer', async () => {
    const el = document.createElement('senars-composer') as ComposerEl;
    el.placement = 'docked';
    document.body.appendChild(el);
    await el.updateComplete;

    const button = el.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="offline-demo"]');
    expect(button).not.toBeNull();
    button?.click();
    await el.updateComplete;

    expect($demoMode.get()).toBe(true);
    const contents = $chatMessages.get().map((message) => message.content);
    expect(contents).toContain(DEMO_QUESTION);
    expect(contents).toContain(DEMO_ANSWER);

    exitOfflineDemo();
    expect($demoMode.get()).toBe(false);
    el.remove();
  });
});
