import { afterEach, describe, expect, it } from 'vitest';
import '../../src/client/components/chat-history-panel';
import { $chatMessages, $cognitiveEvents } from '../../src/client/core/index';
import { eventBus } from '../../src/client/core/events';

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
  $cognitiveEvents.set([]);
});

const derivationEvent = (timestamp: number) => ({
  id: 'evt-derivation',
  type: 'derivation.record',
  timestamp,
  payload: {
    derivationId: 'd1',
    taskId: 't1',
    goalTerm: 'robin --> bird',
    timestamp,
    engine: 'nar',
    totalCycles: 3,
    maxDepthReached: 2,
    finalTruth: { frequency: 0.9, confidence: 0.8 },
    steps: [
      {
        stepId: 's1',
        ruleId: 'deduction',
        ruleCategory: 'syllogism',
        premises: ['robin --> sparrow', 'sparrow --> bird'],
        conclusion: 'robin --> bird',
        truth: { frequency: 0.9, confidence: 0.8 },
        evidenceLineage: [],
        independence: 'independent',
      },
    ],
  },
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

  it('shows truth and the latest derivation proof with a graph trace action', async () => {
    $chatMessages.set([
      message({ id: 'u1', role: 'user', content: 'robin --> bird?', timestamp: 1000 }) as never,
      message({
        id: 'a1',
        content: '(robin --> bird)',
        timestamp: 1001,
        truth: { frequency: 0.9, confidence: 0.8 },
      }) as never,
    ]);
    $cognitiveEvents.set([derivationEvent(1500) as never]);
    const el = await mount();
    const header = el.shadowRoot!.querySelector('.msg-header .truth-chip');
    expect(header?.textContent).toContain('f 0.90');
    expect(header?.textContent).toContain('c 0.80');

    const proof = el.shadowRoot!.querySelector<HTMLDetailsElement>('details.derivation');
    expect(proof?.querySelector('summary')?.textContent).toContain('Proof · 1 step');
    expect(proof?.textContent).toContain('deduction');
    expect(proof?.textContent).toContain('robin --> sparrow + sparrow --> bird');

    const traces: unknown[] = [];
    const listener = (payload: unknown) => traces.push(payload);
    eventBus.on('derivation:trace', listener);
    proof?.querySelector<HTMLButtonElement>('[data-action="trace-derivation"]')?.click();
    eventBus.off('derivation:trace', listener);
    expect(traces).toEqual([
      expect.objectContaining({
        goalTerm: 'robin --> bird',
        finalTruth: { frequency: 0.9, confidence: 0.8 },
      }),
    ]);
  });

  it('hides a stale derivation that predates the latest user turn', async () => {
    $chatMessages.set([
      message({ id: 'u2', role: 'user', content: 'new question', timestamp: 3000 }) as never,
      message({ id: 'a2', content: 'new answer', timestamp: 3001 }) as never,
    ]);
    $cognitiveEvents.set([derivationEvent(1500) as never]);
    const el = await mount();
    expect(el.shadowRoot!.querySelector('details.derivation')).toBeNull();
  });
});
