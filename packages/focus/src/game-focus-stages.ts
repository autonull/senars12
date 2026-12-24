import type { GameOutcome, Perception } from '@senars/game/Game';
import {
  pressureToNumber,
  recordBagPressure,
  recordHandover,
} from '@senars/governance/telemetry';
import type { ActionProposal, Reflex } from '@senars/reflex/Reflex';
import { maxBy } from '@senars/util/collections';
import { makeId } from '@senars/util/id';
import { clampSigned } from '@senars/util/numeric';
import { syncFocusScope, type GameFocusContext } from './game-focus-context';
import { buildPanelEntry } from './game-focus-panel';
import { legalActionString, type TickState } from './game-focus-types';
import { outcomeTasks, proposalTasks } from './task';

/** Shared per-tick state threaded through the stage methods (G1). */
function tickState(): TickState {
  return {
    focusReport: null,
    reflexProposals: [],
    proposals: [],
    proposalActions: [],
    nalDerivations: [],
    bestReflexProposal: null,
    decision: {
      action: null,
      actionExecuted: null,
      vetoedBy: null,
      confidence: 0,
      source: 'none',
      arbitration: 'nal-veto',
    },
    legalActions: [],
    legalActionStrings: [],
    observation: { stateId: '', features: {} } as Perception,
    prevWeight: 0,
    deliveringReflexes: new Set(),
    gameOutcome: null,
    yielded: false,
    suppressPanel: false,
    proposed: false,
    perceptionPair: null,
  };
}

/** BUDGET: renew the per-focus scope and check the `nal-step` budget. */
function beginTick(
  ctx: GameFocusContext
): { granted: true } | { granted: false; terminationReason: unknown } {
  // Game loops budget per step (the `step(budget)` contract), not per focus
  // lifetime — renew the scope so long-running training isn't starved.
  ctx.gates.getBudgetGate().createScope(ctx.focus.id);
  const budgetCheck = ctx.gates
    .getBudgetGate()
    .check({ operation: 'nal-step', estimatedCost: 1, scopeId: ctx.focus.id });
  return budgetCheck.granted
    ? { granted: true }
    : { granted: false, terminationReason: budgetCheck.terminationReason };
}

/** PERCEPTION: the Focus step admits game observations as tasks, then ATTEND prefetch (C1). */
async function perceiveStage(ctx: GameFocusContext, budget: number): Promise<TickState> {
  const t = tickState();
  t.observation = ctx.game.observe();
  t.legalActions = ctx.game.legalActions(ctx.game.state()) as Array<string | number>;
  t.legalActionStrings = t.legalActions.map(legalActionString);
  t.focusReport = await ctx.focus.step(budget);
  await ctx.prefetch.prefetch(ctx.focus, t);
  return t;
}

/** PROPOSAL: collect from every bound reflex and merge best-of (A2). Returns false when no reflex proposed. */
function proposeStage(ctx: GameFocusContext, t: TickState): boolean {
  t.reflexProposals = ctx.focus.reflexes
    .map((reflex) => ({
      reflex,
      proposals: reflex.propose(t.observation, t.legalActionStrings),
    }))
    .filter((entry) => entry.proposals.length > 0);
  if (t.reflexProposals.length === 0) return false;
  t.proposed = true;

  // Merge per action as max(value × confidence) with per-reflex provenance;
  // over a single reflex the merge is the identity (behavior unchanged).
  const merged = new Map<string, ActionProposal>();
  for (const { proposals } of t.reflexProposals) {
    for (const p of proposals) {
      const incumbent = merged.get(p.action);
      if (!incumbent || p.value * p.confidence > incumbent.value * incumbent.confidence)
        merged.set(p.action, p);
    }
  }
  t.proposals = [...merged.values()];
  t.proposalActions = t.proposals.map((p) => p.action);

  // Convert proposals to goals and add to focus tasks
  const goals = proposalTasks(t.proposals, ctx.clock);
  for (const goal of goals) {
    ctx.focus.tasks.add(goal);
  }
  t.focusReport.projected.actions += goals.length;
  return true;
}

/** NEGOTIATION: NAL derivations, resolution, and the E2 handover (may yield the tick). */
function negotiateStage(ctx: GameFocusContext, t: TickState): void {
  for (const proposal of t.proposals) {
    t.nalDerivations.push(...ctx.focus.getNALDerivations(proposal.action));
  }
  t.bestReflexProposal = maxBy(t.proposals, (p) => p.value * p.confidence) ?? null;
  const decision = ctx.negotiator.resolve(t.proposals, t.nalDerivations);
  recordBagPressure('focus.tasks', pressureToNumber(ctx.focus.tasks.pressure()));
  recordBagPressure('focus.memory', pressureToNumber(ctx.focus.memory.pressure()));

  // HANDOVER (E2): review-band decisions escalate to the heuristic baseline
  // (PlayJev handover pattern); block band yields the tick (AIKR), never a
  // forced bad move.
  ctx.lastTickHandover = false;
  t.decision = decision;
  if (ctx.handover && t.decision.actionExecuted) {
    const band = ctx.handover.router.route({ top: { p: t.decision.confidence } });
    const reviewAction = ctx.handover.reviewAction ?? 'escalate-baseline';
    if (band === 'block' || (band === 'review' && reviewAction === 'abstain')) {
      ctx.panel.record(
        ctx.cognitive,
        buildPanelEntry(ctx.cycle, ctx.focus.weight, t, false, 0, false)
      );
      t.yielded = true;
      return;
    }
    if (band === 'review') {
      const baseline = ctx.handover.baseline(ctx.game, t.legalActionStrings);
      if (baseline && t.legalActionStrings.includes(baseline)) {
        t.decision = {
          ...t.decision,
          action: baseline,
          actionExecuted: baseline,
          vetoedBy: null,
        };
        ctx.handoverCount++;
        ctx.lastTickHandover = true;
        recordHandover();
      }
    }
  }

  // Weight snapshot and the delivering set for learning fan-out.
  t.prevWeight = ctx.focus.weight;
  t.deliveringReflexes =
    t.decision.action != null
      ? new Set(t.reflexProposals.map((entry) => entry.reflex))
      : new Set<Reflex>();
}

/** AUTHORIZE/ACT/VALIDATE: kernel gate → world mutation → reward firewall. */
function actStage(ctx: GameFocusContext, t: TickState): void {
  if (t.decision.actionExecuted) {
    const auth = ctx.gates.getActionGate().authorize({
      proposalId: makeId(),
      operation: `game:${ctx.focus.id}:${t.decision.actionExecuted}`,
      args: {},
    });
    if (!auth.authorized) {
      const learningEvent = ctx.negotiator.createLearningEvent(
        ctx.focus,
        { ...t.decision, actionExecuted: null, vetoedBy: auth.vetoReason ?? 'kernel-gate' },
        {
          reward: 0,
          terminal: false,
          // The gate refused before `game.step`, so the world is the one the
          // tick opened with — reading it back from the game rebuilt the grid
          // to produce the value `t.observation` already holds, and the
          // re-read assigned `previousPerception` its own unchanged value.
          perception: t.observation,
          previousPerception: ctx.previousPerception,
        }
      );
      for (const reflex of t.deliveringReflexes) reflex.learn(learningEvent);
      t.suppressPanel = true;
      return;
    }
    const previousPerception = ctx.game.observe();
    const action = parseAction(t.decision.actionExecuted);
    // Fallback-after-veto (nal arm): the trap was still vetoed — book it.
    if (t.decision.vetoedBy) ctx.veto.track(ctx.cycle, t.decision, t.nalDerivations);
    t.gameOutcome = ctx.game.step(action);
    const nextPerception = ctx.game.observe();
    syncFocusScope(ctx);
    t.perceptionPair = { previousPerception, nextPerception };

    // REWARD: epistemic firewall — reward may only tune policy, never truth
    const firewall = ctx.gates.getRewardGate().process({
      eventId: makeId(),
      rewardSignal: clampSigned(t.gameOutcome.reward),
      rewardType: 'extrinsic',
      targetType: 'policy-weights',
      targetId: ctx.focus.id,
      domain: 'external-reflex',
    });
    if (!firewall.accepted) t.suppressPanel = true;
  } else if (t.decision.action) {
    ctx.veto.track(ctx.cycle, t.decision, t.nalDerivations);
  }
}

/** LEARN: fan learning events to every proposing reflex; trace + panel close the tick. */
function learnStage(ctx: GameFocusContext, t: TickState): void {
  if (t.suppressPanel || !t.proposed) return;
  if (t.decision.actionExecuted && t.gameOutcome && t.perceptionPair) {
    // REWARD: Convert outcome to beliefs
    const rewardBeliefs = outcomeTasks(t.gameOutcome, ctx.clock);
    for (const belief of rewardBeliefs) {
      ctx.focus.tasks.add(belief);
    }
    t.focusReport.projected.rewards += rewardBeliefs.length;

    // LEARNING: every reflex that proposed the executed action learns (A2 fan-out)
    const learningEvent = ctx.negotiator.createLearningEvent(ctx.focus, t.decision, {
      reward: t.gameOutcome.reward,
      terminal: t.gameOutcome.terminal,
      perception: t.perceptionPair.nextPerception,
      previousPerception: t.perceptionPair.previousPerception,
    });
    for (const reflex of t.deliveringReflexes) reflex.learn(learningEvent);
    ctx.episode.record({ action: t.decision.action!, reward: t.gameOutcome.reward });

    ctx.trace.log({
      cycle: ctx.cycle,
      legalActions: t.legalActions as number[],
      reflexProposal: t.bestReflexProposal,
      nalDerivations: t.nalDerivations,
      negotiatedAction: t.decision,
      reward: t.gameOutcome.reward,
      terminal: t.gameOutcome.terminal,
      focusWeightDelta: ctx.focus.weight - t.prevWeight,
    });
  } else if (t.decision.action) {
    const learningEvent = ctx.negotiator.createLearningEvent(ctx.focus, t.decision, {
      reward: 0,
      terminal: false,
      perception: t.perceptionPair?.nextPerception ?? t.observation,
      previousPerception: ctx.previousPerception,
    });
    for (const reflex of t.deliveringReflexes) reflex.learn(learningEvent);

    ctx.trace.log({
      cycle: ctx.cycle,
      legalActions: t.legalActions as number[],
      reflexProposal: t.bestReflexProposal,
      nalDerivations: t.nalDerivations,
      negotiatedAction: t.decision,
      reward: 0,
      terminal: false,
      focusWeightDelta: ctx.focus.weight - t.prevWeight,
    });
  }
}

/** PANEL/consolidate: thought-stream entry + perception advance for completed ticks. */
function endTick(
  ctx: GameFocusContext,
  t: TickState
): { focusReport: any; gameOutcome: GameOutcome | null } {
  if (t.proposed && !t.suppressPanel) {
    ctx.panel.record(
      ctx.cognitive,
      buildPanelEntry(
        ctx.cycle,
        ctx.focus.weight,
        t,
        ctx.lastTickHandover,
        t.gameOutcome?.reward ?? 0,
        t.gameOutcome?.terminal ?? false
      )
    );
    ctx.previousPerception = t.perceptionPair?.nextPerception ?? t.observation;
  }
  return { focusReport: { ...t.focusReport, cycle: ctx.cycle }, gameOutcome: t.gameOutcome };
}

function parseAction(actionStr: string): any {
  // Try to parse as number for GridWorld
  const num = parseInt(actionStr, 10);
  if (!isNaN(num)) return num;
  // Return as-is for string actions
  return actionStr;
}

export async function stepGameFocus(
  ctx: GameFocusContext,
  budget: number
): Promise<{
  focusReport: any;
  gameOutcome: GameOutcome | null;
}> {
  ctx.cycle++;
  const gate = beginTick(ctx);
  if (!gate.granted)
    return { focusReport: { terminated: gate.terminationReason }, gameOutcome: null };

  const t = await perceiveStage(ctx, budget);
  if (!proposeStage(ctx, t)) return endTick(ctx, t);

  negotiateStage(ctx, t);
  if (!t.yielded) actStage(ctx, t);
  learnStage(ctx, t);
  return endTick(ctx, t);
}
