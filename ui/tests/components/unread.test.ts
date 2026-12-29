import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../src/client/components/outcome-markers';
import { clearActivity, recordOutcome, resolveOutcome } from '../../src/client/core/outcome';
import {
  $unreadByPane,
  markPaneRead,
  resetUnread,
  setPaneVisible,
  unreadCountFor,
  unreadOutcomes,
} from '../../src/client/core/unread';

beforeEach(() => {
  clearActivity();
  resetUnread();
});

afterEach(() => {
  clearActivity();
  resetUnread();
});

describe('hidden-pane unread outcomes', () => {
  it('counts terminal outcomes for a hidden pane and clears them when read', () => {
    recordOutcome({ id: 'o1', intent: 'reasoning.submit', status: 'pending', pane: 'console', message: 'pending' });
    expect(unreadCountFor('console')).toBe(0);

    resolveOutcome('o1', { status: 'refused', message: 'Gate refused' });
    expect(unreadCountFor('console')).toBe(1);
    expect(unreadOutcomes('console')[0]).toMatchObject({ id: 'o1', status: 'refused' });

    markPaneRead('console');
    expect(unreadCountFor('console')).toBe(0);
  });

  it('does not count outcomes while the owning pane is visible', () => {
    setPaneVisible('console', true);
    recordOutcome({ id: 'o2', intent: 'x', status: 'error', pane: 'console', message: 'bad' });
    expect(unreadCountFor('console')).toBe(0);

    setPaneVisible('console', false);
    recordOutcome({ id: 'o3', intent: 'x', status: 'error', pane: 'console', message: 'bad again' });
    expect(unreadCountFor('console')).toBe(1);
  });

  it('renders a marker for hidden-pane outcomes and acknowledges it on click', async () => {
    recordOutcome({ id: 'o4', intent: 'x', status: 'error', pane: 'console', message: 'boom' });
    expect($unreadByPane.get().console).toBe(1);

    const el = document.createElement('s-outcome-markers');
    document.body.appendChild(el);
    await el.updateComplete;
    const marker = el.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="unread-pane"]');
    expect(marker?.getAttribute('data-pane')).toBe('console');
    expect(marker?.textContent).toContain('console');

    marker?.click();
    await el.updateComplete;
    expect(unreadCountFor('console')).toBe(0);
    expect(el.shadowRoot?.querySelector('[data-action="unread-pane"]')).toBeNull();
    el.remove();
  });
});
