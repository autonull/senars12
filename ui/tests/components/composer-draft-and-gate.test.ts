import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../src/client/components/knowledge-panel';
import { $activity, clearActivity, recordOutcome, resolveOutcome } from '../../src/client/core/outcome';
import { $workspaceGraph, emptyWorkspaceGraph } from '../../src/client/core/store';

beforeEach(() => {
  clearActivity();
  $workspaceGraph.set(emptyWorkspaceGraph());
});

afterEach(() => {
  clearActivity();
  $workspaceGraph.set(emptyWorkspaceGraph());
});

describe('inspector gate refusals', () => {
  it('shows refused outcomes with intent, reason, cause and remedy', async () => {
    recordOutcome({ id: 'gate-1', intent: 'reasoning.submit', status: 'pending', message: 'pending' });
    resolveOutcome('gate-1', {
      status: 'refused',
      message: 'Contradicts existing belief',
      cause: 'noContradiction gate',
      remedy: 'Revise the premise or add evidence.',
      retry: 'reasoning.submit',
    });

    const el = document.createElement('s-knowledge-panel') as HTMLElement & { toggle(): void };
    document.body.appendChild(el);
    await el.updateComplete;
    el.toggle();
    await el.updateComplete;

    const refusal = el.shadowRoot?.querySelector('[data-action="gate-refusal"]');
    expect(refusal?.textContent).toContain('reasoning.submit');
    expect(refusal?.textContent).toContain('Contradicts existing belief');
    expect(refusal?.textContent).toContain('noContradiction gate');
    expect(refusal?.textContent).toContain('Revise the premise');
    expect($activity.get().length).toBeGreaterThan(0);
    el.remove();
  });
});
