import { afterEach, describe, expect, it } from 'vitest';
import '../../src/client/components/turn-map';
import { toTurnViewData } from '../../src/client/components/turn-map';
import { addAgentMessage, addUserMessage } from '../../src/client/core/index';
import { $chatMessages, $workspaceGraph } from '../../src/client/core/store';
import { mountWorkspaceProjection } from '../../src/client/core/workspace-bindings';

let unmount: (() => void) | undefined;

afterEach(() => {
  unmount?.();
  unmount = undefined;
  document.body.innerHTML = '';
  $chatMessages.set([]);
  $workspaceGraph.set({
    blocks: new Map(),
    links: new Map(),
    roots: [],
    selection: new Set(),
  });
});

const seed = () => {
  unmount = mountWorkspaceProjection();
  addUserMessage('<bird --> animal>.', 'believe');
  addAgentMessage('(bird-->animal) — admitted.', 'believe');
  return $workspaceGraph.get();
};

describe('toTurnViewData', () => {
  it('projects a chat turn and its discourse link', () => {
    const graph = seed();
    const view = toTurnViewData(graph);

    expect(view.turns).toHaveLength(2);
    expect(view.activeTurn).toBe(view.turns?.at(-1));
    expect(view.nodes.length).toBeGreaterThan(1);
    expect(view.edges.some((edge) => edge.kind === 'responds-to')).toBe(true);
  });
});

describe('s-turn-map', () => {
  it('renders the focused turn as static SVG', async () => {
    seed();
    const el = document.createElement('s-turn-map');
    document.body.appendChild(el);
    await el.updateComplete;

    const svg = el.shadowRoot?.querySelector('.canvas svg');
    expect(svg).toBeTruthy();
    expect(svg?.querySelectorAll('g').length).toBeGreaterThan(0);
  });
});
