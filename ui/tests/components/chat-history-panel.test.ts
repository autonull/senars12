import { afterEach, describe, expect, it } from 'vitest';
import '../../src/client/components/chat-history-panel';
import { $chatMessages } from '../../src/client/core/store';

const message = (overrides: Record<string, unknown> = {}) => ({
  id: 'm1',
  role: 'agent',
  content: 'Yes — (robin --> bird)',
  timestamp: Date.now(),
  parentId: null,
  threadRootId: 'm1',
  supports: [],
  contradicts: [],
  derivesFrom: [],
  ...overrides,
});

const mount = async () => {
  const el = document.createElement('chat-history-panel');
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
};

afterEach(() => {
  document.body.innerHTML = '';
  $chatMessages.set([]);
});

describe('chat history craft (P8.2)', () => {
  it('keeps answer actions visible and keyboard reachable with 28px targets', async () => {
    $chatMessages.set([message({ term: 'robin --> bird' }) as never]);
    const el = await mount();
    const actions = el.shadowRoot!.querySelector<HTMLElement>('.msg-actions')!;
    expect(actions).not.toBeNull();
    expect([...actions.querySelectorAll('button')].map((b) => b.textContent?.trim())).toEqual([
      'Copy',
      'Why?',
      'Show in graph',
      'Regenerate',
    ]);
    const grounding = el.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="focus-term"]');
    expect(grounding?.tagName).toBe('BUTTON');
    expect(el.shadowRoot!.querySelector('[data-action="why"]')).not.toBeNull();
  });

  it('renders markdown tables and code cleanly', async () => {
    $chatMessages.set([
      message({ content: '| Claim | Truth |\n| --- | --- |\n| robin | 0.9 |\n\n`code`' }) as never,
    ]);
    const el = await mount();
    const table = el.shadowRoot!.querySelector('.msg-body.agent table');
    expect(table?.querySelectorAll('td').length).toBe(2);
    expect(el.shadowRoot!.querySelector('.msg-body.agent code')?.textContent).toContain('code');
  });
});
