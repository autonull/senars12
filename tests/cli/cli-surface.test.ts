/**
 * N9 CLI surface pass (TODO19 Card A): bot `.help` is one command per line,
 * and unknown MCP transport errors enumerate the valid values from the same
 * registry the dispatch consults.
 */
import { describe, expect, it } from 'vitest';
import {
  createConversationTickPhase,
  installConversationTick,
  stepConversationTurn,
} from '@senars/bin/lib/conversation-tick';
import { DEFAULT_MACRO_PIPELINE } from '@senars/agent/phases';
import { connectionCommandsFor } from '@senars/bin/commands/connection';
import { GameFocus } from '@senars/focus';
import { ConversationGame } from '@senars/game/impls/ConversationGame';
import { createGateRegistry } from '@senars/governance/gates/GateRegistry';
import { ManifoldReflex } from '@senars/lm/system-one/manifold-reflex';
import { EpsilonGreedyReflex } from '@senars/reflex';
import { getTransportType, MCP_TRANSPORTS } from '@senars/bin/lib/mcp/transports';

describe('bot .help scanability', () => {
  it('puts every command on its own line and keeps the .connect irc needle', async () => {
    const help = connectionCommandsFor({} as Parameters<typeof connectionCommandsFor>[0])
      .find((c) => c.name === 'help')?.execute;
    expect(help).toBeDefined();
    const text = String(await help!());
    expect(text).toContain('.connect irc');
    const lines = text.split('\n');
    // No packed category lines: the longest intended line is `.connect irc ...`.
    expect(Math.max(...lines.map((l) => l.length))).toBeLessThan(100);
    for (const command of ['.stats', '.beliefs', '.lm-config', '.doctor', '.react', '.profile']) {
      expect(lines.some((l) => l.trim() === command || l.trim().startsWith(`${command} `))).toBe(
        true
      );
    }
    // Each command token leads its own line — no `|`-joined packs remain.
    expect(lines.some((l) => /^\s+\.\w+.*\|\s+\./.test(l) && !l.includes('[stdio|'))).toBe(false);
  });
});

describe('MCP transport validation', () => {
  const flagsWith = (transport: string) =>
    ({
      str: (_name: string, fallback?: string) => transport ?? fallback,
    }) as never;

  it('accepts every registered transport', () => {
    for (const transport of MCP_TRANSPORTS) {
      expect(getTransportType(flagsWith(transport))).toBe(transport);
    }
  });

  it('unknown transport error lists the valid values', () => {
    expect(() => getTransportType(flagsWith('carrier-pigeon'))).toThrow(
      `Unknown transport: carrier-pigeon (valid: ${MCP_TRANSPORTS.join('|')})`
    );
  });
});

const tickFixture = () => {
  const game = new ConversationGame();
  const reflex = new ManifoldReflex(
    new EpsilonGreedyReflex('incumbent', { numArms: 10, epsilon: 0.1 })
  );
  const focus = new GameFocus({
    gateRegistry: createGateRegistry(),
    focusId: 'conversation',
    game,
  });
  focus.bindReflex(reflex);
  return { game, reflex, focus, attached: { focus, game } };
};

describe('conversation tick (N13-S4 repair)', () => {
  it('seeds the exchange, ticks with real action names, and completes the pair', async () => {
    const { game, reflex, attached } = tickFixture();
    await stepConversationTurn(attached, 'What is 2+2?', '4');
    const decisions = reflex.decisionsSince(0);
    expect(decisions.length).toBeGreaterThan(0);
    expect(decisions.at(-1)!.proposed).toEqual(['acknowledge', 'clarify', 'answer', 'defer']);
    expect(game.state().history).toEqual([
      { role: 'user', content: 'What is 2+2?' },
      { role: 'assistant', content: '4' },
    ]);
    expect(game.state().pendingResponse).toBeUndefined();
  });

  it('the tick phase steps the game on the completed exchange and continues the pipeline', async () => {
    const { game, reflex, attached } = tickFixture();
    const phase = createConversationTickPhase(attached);
    let continued = false;
    const ctx = {
      stimulus: { text: 'What is 2+2?' },
      state: { narrativeText: '4' },
      host: { getLastResponse: () => '' },
    };
    await phase(ctx as never, async () => {
      continued = true;
    });
    expect(continued).toBe(true);
    expect(reflex.decisionsSince(0).length).toBeGreaterThan(0);
    expect(game.state().history).toEqual([
      { role: 'user', content: 'What is 2+2?' },
      { role: 'assistant', content: '4' },
    ]);
  });

  it('egress-rejected turns earn zero reward; signal-less turns keep base reward', async () => {
    const rejected = tickFixture();
    await expect(
      stepConversationTurn(rejected.attached, 'What is 2+2?', '4', { grounded: false })
    ).resolves.toBe(0);
    const scoredZero = tickFixture();
    await expect(
      stepConversationTurn(scoredZero.attached, 'What is 2+2?', '4', {
        grounded: true,
        score: 0,
      })
    ).resolves.toBe(0);
    const plain = tickFixture();
    const reward = await stepConversationTurn(plain.attached, 'What is 2+2?', '4');
    expect(reward).toBeGreaterThan(0);
    expect(plain.game.state().pendingEgress).toBeUndefined();
  });

  it('the tick phase threads ctx egress into the game step', async () => {
    const seen: unknown[] = [];
    class ProbeGame extends ConversationGame {
      override step(action: ConstructorParameters<ConversationGame['step']>[0]) {
        seen.push(this.state().pendingEgress);
        return super.step(action);
      }
    }
    const game = new ProbeGame();
    const reflex = new ManifoldReflex(
      new EpsilonGreedyReflex('incumbent', { numArms: 10, epsilon: 0.1 })
    );
    const focus = new GameFocus({
      gateRegistry: createGateRegistry(),
      focusId: 'conversation',
      game,
    });
    focus.bindReflex(reflex);
    const phase = createConversationTickPhase({ focus, game });
    await phase(
      {
        stimulus: { text: 'What is 2+2?' },
        state: { narrativeText: '4', egress: { grounded: false } },
        host: { getLastResponse: () => '' },
      } as never,
      async () => {}
    );
    expect(seen).toContainEqual({ grounded: false });
    expect(game.state().pendingEgress).toBeUndefined();
  });

  it('installConversationTick appends the tick phase after the default pipeline; null game installs nothing', async () => {
    const { game, attached } = tickFixture();
    let installed: unknown[] | undefined;
    const agent = {
      setMacroPipeline: (phases: unknown[]) => {
        installed = phases;
      },
    };
    installConversationTick(agent, attached);
    expect(installed).toHaveLength(DEFAULT_MACRO_PIPELINE.length + 1);
    expect(installed!.slice(0, -1)).toEqual([...DEFAULT_MACRO_PIPELINE]);

    let continued = false;
    const tick = installed!.at(-1) as (
      ctx: never,
      next: () => Promise<void>
    ) => Promise<void>;
    await tick(
      {
        stimulus: { text: 'hi' },
        state: { narrativeText: 'hello' },
        host: { getLastResponse: () => '' },
      } as never,
      async () => {
        continued = true;
      }
    );
    expect(continued).toBe(true);
    expect(game.state().history).toHaveLength(2);

    installed = undefined;
    installConversationTick(agent, null);
    expect(installed).toBeUndefined();
  });
});
