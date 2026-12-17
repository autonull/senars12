/**
 * Conversation reflex tick — shared by every composition root (bot, serve).
 *
 * Attaching the ConversationGame and stepping it once per completed exchange
 * was bot-entry-only (TODO19 S11); the lifecycle root now installs it for all
 * entries so serve traffic produces reflex decisions too, not just bot chat.
 * Callers that install their own pipeline (bot) replace this wholesale via
 * `setMacroPipeline`, so the tick never runs twice.
 */

import { DEFAULT_MACRO_PIPELINE } from '@senars/agent/phases';
import type { MacroPhase } from '@senars/agent/pipeline';
import type { AttachedGame } from '@senars/cli/conversation-game';
import { ConversationGame, type EgressSignal } from '@senars/game/impls/ConversationGame';
import type { EpisodicMemory } from '@senars/memory/episodic';
import { createLogger } from '@senars/util/logger';

const logger = createLogger({ scope: 'conversation-tick' });

interface ConversationNar {
  isSystemOneEnabled?: () => boolean;
  attachConversationGame: (opts: { id: string; lmReflex: boolean }) => AttachedGame | null;
  refreshSystemOneContrastive?: (episodicMemory?: EpisodicMemory) => Promise<void>;
}

/** Attach ConversationGameFocus for System One reflexes. */
export async function attachConversationGame(
  nar: ConversationNar,
  episodicMemory: EpisodicMemory
): Promise<AttachedGame | null> {
  if (!nar.isSystemOneEnabled?.()) return null;

  try {
    const conversationGame = nar.attachConversationGame({
      id: 'conversation',
      lmReflex: true,
    });

    if (conversationGame) logger.info('ConversationGameFocus attached (stepped per turn)');

    // Seed CLM contrastive exemplars from live state
    nar
      .refreshSystemOneContrastive?.(episodicMemory)
      .catch((e) =>
        logger.warn('Contrastive refresh failed at startup', { error: (e as Error).message })
      );

    return conversationGame;
  } catch (e) {
    logger.warn('Failed to attach ConversationGameFocus', { error: (e as Error).message });
    return null;
  }
}

/** Bounded per-turn GameFocus budget for the conversation tick (AIKR). */
const CONVERSATION_TICK_BUDGET = 10;

/**
 * Step the attached conversation game once on a completed exchange: seed the
 * pair, tick the reflexes (manifold + LM prefetch under their shared System One
 * budget), and record the outcome. Best-effort — a tick fault never disrupts chat.
 */
export async function stepConversationTurn(
  game: AttachedGame,
  input: string,
  response: string,
  egress?: EgressSignal,
  episodicMemory?: EpisodicMemory,
  correlationId?: string
): Promise<number> {
  const conversation = game.game instanceof ConversationGame ? game.game : undefined;
  conversation?.addUserMessage(input);
  conversation?.setPendingResponse(response);
  if (egress) conversation?.setPendingEgress(egress);
  let reward = 0;
  try {
    const { gameOutcome } = await game.focus.step(CONVERSATION_TICK_BUDGET);
    reward = gameOutcome?.reward ?? 0;
    logger.info('ConversationGame tick', {
      action: gameOutcome?.info?.actionType,
      reward,
    });
    
    // Persist reflex reward as episode for EC-1 training data
    if (episodicMemory && correlationId && reward !== 0) {
      await episodicMemory.log(
        'reaction',
        JSON.stringify({
          correlationId,
          action: gameOutcome?.info?.actionType,
          reward,
        }),
        {
          correlationId,
          sessionId: correlationId,
          turnId: correlationId,
          id: `${correlationId}:reward`,
          context: [correlationId],
          sourceKey: 'user',
        }
      ).catch(() => {});
    }
  } catch (e) {
    logger.warn('ConversationGame tick failed', { error: (e as Error).message });
  } finally {
    conversation?.clearPendingResponse();
    conversation?.clearPendingEgress();
    conversation?.addAssistantMessage(response);
  }
  return reward;
}

/** Macro phase: step the conversation game on the completed exchange, before capture joins its decisions. */
export function createConversationTickPhase(
  game: AttachedGame | null,
  episodicMemory?: EpisodicMemory
): MacroPhase {
  return async (ctx, next) => {
    if (game)
      await stepConversationTurn(
        game,
        ctx.stimulus.text,
        ctx.state.narrativeText || ctx.host.getLastResponse(),
        ctx.state.egress,
        episodicMemory,
        ctx.stimulus.correlationId
      );
    await next();
  };
}

/**
 * Install the tick after the default phases on a freshly built agent.
 * No-op when no game attached (System One disabled) — the default pipeline
 * already installed by the builder then applies unchanged.
 * Appends to existing macroPipeline instead of replacing to preserve
 * custom phases (e.g., dialogue capture) added by the builder.
 */
export function installConversationTick(
  agent: { 
    setMacroPipeline(phases: MacroPhase[]): void; 
    getMacroPipeline?(): readonly MacroPhase[];
    episodicMemory?: EpisodicMemory;
  },
  game: AttachedGame | null
): void {
  if (!game) return;
  const existing = agent.getMacroPipeline?.() ?? DEFAULT_MACRO_PIPELINE;
  agent.setMacroPipeline([...existing, createConversationTickPhase(game, agent.episodicMemory)]);
}
