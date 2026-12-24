import type { Game, Perception } from '@senars/game/Game';
import type { GateRegistry } from '@senars/governance/gates/GateRegistry';
import type { Negotiator } from '@senars/reflex/Negotiator';
import type { Clock } from '@senars/util/clock';
import type { Focus } from './Focus';
import type { EpisodeTracker } from './game-focus-episode';
import type { PanelLog } from './game-focus-panel';
import type { ReflexPrefetcher } from './game-focus-prefetch';
import type { GameTraceLog } from './game-focus-trace';
import { legalActionString, type GameFocusOptions } from './game-focus-types';
import type { VetoTracker } from './game-focus-veto';

/** Mutable per-instance state and collaborators threaded through the tick stages. */
export interface GameFocusContext {
  readonly focus: Focus;
  readonly game: Game;
  readonly gates: GateRegistry;
  readonly negotiator: Negotiator;
  readonly handover: GameFocusOptions['handover'];
  readonly cognitive: boolean;
  readonly schemaInduction: boolean;
  readonly clock: Clock;
  readonly trace: GameTraceLog;
  readonly veto: VetoTracker;
  readonly panel: PanelLog;
  readonly episode: EpisodeTracker;
  readonly prefetch: ReflexPrefetcher;
  cycle: number;
  previousPerception: Perception | null;
  handoverCount: number;
  lastTickHandover: boolean;
}

/** Refresh this focus's scoped autonomy + allowlist from the current legal actions. */
export function syncFocusScope(ctx: GameFocusContext): void {
  const actionGate = ctx.gates.getActionGate();
  actionGate.removeScope(ctx.focus.id);
  actionGate.setScopeAutonomy(ctx.focus.id, 'sandbox-execute');
  for (const a of ctx.game.legalActions(ctx.game.state()))
    actionGate.addScopedOperation(ctx.focus.id, legalActionString(a));
}
