import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../src/client/components/instrument/arcade-workbench';
import '../../src/client/components/instrument/lazy-arcade-workbench';
import { applyServerMessage } from '../../src/client/core/store-bindings';
import { $arcadeCatalog, $arcadeHistory, $arcadeResult } from '../../src/client/core/store';
import { frames, startFakeWs, stopFakeWs } from '../framework/utils/fake-ws';

const mount = async (tag = 's-arcade-workbench') => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const el = document.createElement(tag) as HTMLElement & {
    updateComplete: Promise<boolean>;
    surfaceApi?: () => Record<string, (...args: unknown[]) => unknown>;
  };
  host.appendChild(el);
  await el.updateComplete;
  return { host, el };
};

const input = (el: HTMLElement, selector: string, value: string) => {
  const node = el.shadowRoot?.querySelector(selector) as
    | HTMLInputElement
    | HTMLTextAreaElement
    | HTMLSelectElement
    | null;
  if (!node) throw new Error(`missing ${selector}`);
  node.value = value;
  node.dispatchEvent(new Event('input', { bubbles: true }));
  node.dispatchEvent(new Event('change', { bubbles: true }));
};

const catalog = {
  type: 'arcade.catalogListed' as const,
  games: [
    {
      name: 'snake',
      description: 'Snake on a bounded grid.',
      actionLegend: 'Actions: 0=up, 1=right, 2=down, 3=left.',
      heuristic: true,
    },
    {
      name: 'bandit',
      description: 'Multi-armed bandit.',
      actionLegend: 'Actions: arm index.',
      heuristic: false,
    },
  ],
  arms: [
    { id: 'random' as const, label: 'Random (seeded)', available: true },
    {
      id: 'heuristic' as const,
      label: 'Heuristic baseline',
      available: true,
      supportedGames: ['snake'],
    },
    { id: 'nal' as const, label: 'Cognitive (GameFocus NAL)', available: true },
    {
      id: 'manifold' as const,
      label: 'Manifold',
      available: false,
      reason: 'Requires local embedding model.',
    },
    { id: 'lm' as const, label: 'Local LM', available: false, reason: 'LM arm is CLI-only.' },
  ],
};

const result = {
  type: 'arcade.result' as const,
  id: 'arcade-1',
  game: 'snake',
  arm: 'random' as const,
  seed: 7,
  ok: true,
  episodes: [
    {
      index: 0,
      seed: 7,
      steps: 2,
      totalReward: 1,
      terminal: false,
      reason: 'maxSteps',
      board: 'board-final',
      frames: [
        { step: 0, action: 'start', reward: 0, terminal: false, board: 'board-start' },
        { step: 1, action: '1', reward: 1, terminal: false, board: 'board-mid' },
        { step: 2, action: '2', reward: 0, terminal: false, board: 'board-final' },
      ],
    },
    {
      index: 1,
      seed: 8,
      steps: 1,
      totalReward: 0,
      terminal: true,
      reason: 'terminal',
      board: 'board-two',
      frames: [{ step: 0, action: 'start', reward: 0, terminal: true, board: 'board-two' }],
    },
  ],
  scorecard: {
    episodes: 2,
    meanReward: 0.5,
    stdReward: 0.5,
    totalReward: 1,
    minReward: 0,
    maxReward: 1,
    meanSteps: 1.5,
    successRate: 0.5,
    terminationReasons: { maxSteps: 1, terminal: 1 },
  },
  durationMs: 12,
};

describe('P3 arcade workbench surface', () => {
  beforeEach(() => {
    startFakeWs();
    $arcadeCatalog.set({ games: [], arms: [] });
    $arcadeResult.set(null);
    $arcadeHistory.set([]);
  });

  afterEach(() => stopFakeWs());

  it('requests the catalog, shows honest arm availability and sends bounded runs', async () => {
    const { host, el } = await mount();
    expect(frames).toContainEqual({ type: 'arcade.catalog' });
    expect(el.shadowRoot?.querySelector('s-empty-state')).toBeTruthy();

    applyServerMessage(catalog);
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-action="arcade-game-description"]')?.textContent).toContain(
      'Snake'
    );

    input(el, '[data-action="arcade-arm"]', 'manifold');
    await el.updateComplete;
    expect((el.shadowRoot?.querySelector('[data-action="arcade-run"]') as HTMLButtonElement).disabled).toBe(true);
    expect(el.shadowRoot?.querySelector('[data-action="arcade-arm-reason"]')?.textContent).toContain(
      'embedding'
    );

    input(el, '[data-action="arcade-arm"]', 'random');
    input(el, '[data-action="arcade-seed"]', '42');
    input(el, '[data-action="arcade-episodes"]', '2');
    await el.updateComplete;
    frames.length = 0;
    (el.shadowRoot?.querySelector('[data-action="arcade-run"]') as HTMLButtonElement).click();
    const request = frames.find((frame) => frame.type === 'arcade.run') as Record<string, any>;
    expect(request).toBeTruthy();
    expect(request.id).toBeTruthy();
    expect(request.game).toBe('snake');
    expect(request.arm).toBe('random');
    expect(request.seed).toBe(42);
    expect(request.episodes).toBe(2);
    host.remove();
  });

  it('renders board frames, episode selector and scorecard', async () => {
    const { host, el } = await mount();
    applyServerMessage(catalog);
    applyServerMessage(result);
    await el.updateComplete;

    expect(el.shadowRoot?.querySelector('[data-action="arcade-score-mean"]')?.textContent).toContain('0.500');
    expect(el.shadowRoot?.querySelector('[data-action="arcade-board"]')?.textContent).toBe('board-final');
    expect($arcadeHistory.get()).toHaveLength(1);

    (el.shadowRoot?.querySelector('[data-action="arcade-prev-frame"]') as HTMLButtonElement).click();
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-action="arcade-board"]')?.textContent).toBe('board-mid');

    (el.shadowRoot?.querySelector('[data-episode="1"]') as HTMLButtonElement).click();
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-action="arcade-board"]')?.textContent).toBe('board-two');
    expect(el.shadowRoot?.querySelector('[data-action="arcade-episode-meta"]')?.textContent).toContain(
      'terminal'
    );
    host.remove();
  });

  it('renders cognitive veto justifications, advisories and proposals', async () => {
    const { host, el } = await mount();
    applyServerMessage(catalog);
    applyServerMessage({
      ...result,
      arm: 'nal',
      cognitive: {
        mode: 'nal',
        reasonerOnly: true,
        vetoStats: { totalVetos: 2, vetoRate: 0.25, episodeVetoCounts: [2] },
        vetoJustifications: [
          {
            derivationId: 'd1',
            goalTerm: 'veto(0)',
            action: '0',
            ruleId: 'deduction',
            premise: 'wall_bump',
            conclusion: 'veto(0)',
            truth: { frequency: 0.1, confidence: 0.9025 },
          },
        ],
        actionProposals: [
          { episode: 0, cycle: 1, action: '0', value: 0.8, confidence: 0.5, source: 'arcade-nal', selected: false },
        ],
        schemaAdvisories: [{ episode: 0, action: '1', kind: 'bad', meanReward: -0.5 }],
        panel: [
          {
            episode: 0,
            cycle: 1,
            proposalActions: ['0', '1'],
            selected: '0',
            executed: '1',
            vetoedBy: 'nal-focus-memory',
            source: 'nal',
            handover: false,
            reward: 1,
            terminal: false,
          },
        ],
      },
    });
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-action="arcade-reasoner-only"]')?.textContent).toContain(
      'reasoner-only'
    );
    expect(el.shadowRoot?.querySelector('[data-action="arcade-veto-total"]')?.textContent).toContain('2');
    expect(el.shadowRoot?.querySelector('[data-action="arcade-veto-row"]')?.textContent).toContain(
      'wall_bump'
    );
    expect(el.shadowRoot?.querySelector('[data-action="arcade-advisory"]')?.textContent).toContain(
      '1 → bad'
    );
    expect(el.shadowRoot?.querySelector('[data-action="arcade-panel-row"]')?.textContent).toContain(
      'nal-focus-memory'
    );
    host.remove();
  });

  it('renders structured errors honestly', async () => {
    const { host, el } = await mount();
    applyServerMessage(catalog);
    applyServerMessage({
      type: 'arcade.result',
      id: 'arcade-err',
      game: 'bandit',
      arm: 'heuristic',
      seed: 3,
      ok: false,
      error: {
        code: 'arm_unavailable',
        message: "Heuristic arm has no baseline for game 'bandit'.",
        remedy: 'Choose random, heuristic or nal.',
      },
      episodes: [],
      durationMs: 1,
    });
    await el.updateComplete;
    const error = el.shadowRoot?.querySelector('[data-action="arcade-error"]');
    expect(error?.getAttribute('data-error-code')).toBe('arm_unavailable');
    expect(error?.textContent).toContain('no baseline');
    host.remove();
  });

  it('lazy wrapper loads the workbench on demand', async () => {
    const { host, el } = await mount('lazy-arcade-workbench');
    await new Promise((resolve) => setTimeout(resolve, 0));
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('s-arcade-workbench')).toBeTruthy();
    host.remove();
  });
});
