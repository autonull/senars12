/**
 * Arcade service — deterministic seeded game episodes over the shared
 * `@senars/game` registry, with scorecards and reasoner-only cognitive
 * explanations (GameFocus NAL vetoes, action proposals, schema advisories).
 */
import {
  createArcadeRegistry,
  HEURISTIC_GAMES,
  heuristicForGame,
  renderGame,
  SeededRNG,
  type Game,
} from '@senars/game';
import { GameFocus } from '@senars/focus/GameFocus';
import { createGateRegistry } from '@senars/governance/gates/GateRegistry';
import { recordedProposals, recordingReflex, vetoAwareReflex, wrapReflex } from '@senars/reflex/adapters';
import { EpsilonGreedyReflex } from '@senars/reflex/EpsilonGreedyReflex';
import type {
  ArcadeAdvisory,
  ArcadeArm,
  ArcadeArmId,
  ArcadeCognitive,
  ArcadeEpisode,
  ArcadeErrorFrame,
  ArcadeFrame,
  ArcadeGame,
  ArcadePanelEntry,
  ArcadeProposal,
  ArcadeResultFrame,
  ArcadeRunRequest,
  ArcadeScorecard,
  ArcadeVetoJustification,
} from '@senars/protocol/index';

const DEFAULT_SEED = 7;
const DEFAULT_EPISODES = 1;
const DEFAULT_MAX_STEPS = 150;
const MAX_EPISODES = 5;
const MAX_STEPS = 300;
const MAX_PROPOSALS_PER_TICK = 8;
const MAX_TRACE_ENTRIES = 200;

const registry = createArcadeRegistry();

const cognitiveRules: Partial<Record<string, Array<[string, string, { f: number; c: number }]>>> = {
  gridworld: [['0', 'wall_bump', { f: 0.1, c: 0.95 }]],
  bandit: [['0', 'low_reward', { f: 0.1, c: 0.95 }]],
};

const actionText = (action: unknown): string => {
  if (typeof action === 'string' || typeof action === 'number') return String(action);
  try {
    return JSON.stringify(action);
  } catch {
    return String(action);
  }
};

const errorFrame = (
  code: ArcadeErrorFrame['code'],
  message: string,
  remedy?: string
): ArcadeErrorFrame => ({ code, message, ...(remedy ? { remedy } : {}) });

const failure = (
  request: Pick<ArcadeRunRequest, 'id' | 'game' | 'arm'>,
  seed: number,
  error: ArcadeErrorFrame,
  durationMs: number
): ArcadeResultFrame => ({
  type: 'arcade.result',
  ...(request.id ? { id: request.id } : {}),
  game: request.game,
  arm: request.arm,
  seed,
  ok: false,
  error,
  episodes: [],
  durationMs,
});

const arms = (): ArcadeArm[] => [
  {
    id: 'random',
    label: 'Random (seeded)',
    available: true,
  },
  {
    id: 'heuristic',
    label: 'Heuristic baseline',
    available: true,
    supportedGames: [...HEURISTIC_GAMES],
  },
  {
    id: 'nal',
    label: 'Cognitive (GameFocus NAL)',
    available: true,
  },
  {
    id: 'manifold',
    label: 'Manifold',
    available: false,
    reason: 'Manifold arm requires the local embedding model; it is not enabled in the browser-safe Workspace arcade.',
  },
  {
    id: 'lm',
    label: 'Local LM',
    available: false,
    reason: process.env.LM_LLAMACPP_MODEL
      ? 'LM arm is CLI-only; use the CLI arcade for local LM decisions.'
      : 'LM arm requires LM_LLAMACPP_MODEL and is CLI-only in the Workspace.',
  },
];

export const arcadeCatalog = (): { games: ArcadeGame[]; arms: ArcadeArm[] } => ({
  games: registry.names().map((name) => {
    const spec = registry.get(name)!;
    return {
      name,
      description: spec.description,
      actionLegend: spec.actionLegend,
      heuristic: heuristicForGame(name) !== undefined,
    };
  }),
  arms: arms(),
});

const intInRange = (value: number | undefined, fallback: number): number | undefined => {
  const resolved = value ?? fallback;
  if (!Number.isInteger(resolved) || resolved < 0) return undefined;
  return resolved;
};

const runPureEpisode = (
  gameName: string,
  arm: 'random' | 'heuristic',
  seed: number,
  index: number,
  maxSteps: number
): ArcadeEpisode => {
  const game = registry.create(gameName, seed) as Game<unknown, unknown>;
  const rng = new SeededRNG(seed);
  const heuristic = arm === 'heuristic' ? heuristicForGame(gameName) : undefined;
  const frames: ArcadeFrame[] = [
    { step: 0, action: 'start', reward: 0, terminal: false, board: renderGame(game) },
  ];
  let totalReward = 0;
  let steps = 0;
  let terminal = false;
  let reason = 'maxSteps';
  while (steps < maxSteps) {
    const perception = game.observe();
    if (perception.terminal) {
      terminal = true;
      reason = 'terminal';
      break;
    }
    const legal = game.legalActions(game.state());
    if (legal.length === 0) {
      terminal = true;
      reason = 'no_legal_actions';
      break;
    }
    const action =
      arm === 'random' ? legal[rng.nextInt(legal.length)]! : heuristic!(game);
    const outcome = game.step(action as never);
    steps++;
    totalReward += outcome.reward;
    terminal = outcome.terminal;
    reason = outcome.terminal ? String(outcome.info?.reason ?? 'terminal') : 'maxSteps';
    frames.push({
      step: steps,
      action: actionText(action),
      reward: outcome.reward,
      terminal: outcome.terminal,
      board: renderGame(game),
    });
    if (outcome.terminal) break;
  }
  return {
    index,
    seed,
    steps,
    totalReward,
    terminal,
    reason,
    board: renderGame(game),
    frames,
  };
};

const mapJustification = (record: {
  derivationId: string;
  goalTerm: string;
  steps?: Array<{
    ruleId?: string;
    premises?: string[];
    conclusion?: string;
    truth?: { frequency?: number; confidence?: number };
  }>;
  timestamp?: number;
}): ArcadeVetoJustification => {
  const step = record.steps?.[0];
  const goal = /^veto\((.*)\)$/.exec(record.goalTerm)?.[1] ?? record.goalTerm;
  const truth =
    step?.truth && typeof step.truth.frequency === 'number' && typeof step.truth.confidence === 'number'
      ? { frequency: step.truth.frequency, confidence: step.truth.confidence }
      : undefined;
  return {
    derivationId: record.derivationId,
    goalTerm: record.goalTerm,
    action: goal,
    ...(step?.ruleId ? { ruleId: step.ruleId } : {}),
    ...(step?.premises?.[0] ? { premise: step.premises[0] } : {}),
    ...(step?.conclusion ? { conclusion: step.conclusion } : {}),
    ...(truth ? { truth } : {}),
    ...(typeof record.timestamp === 'number' ? { timestamp: record.timestamp } : {}),
  };
};

const runCognitiveEpisode = async (
  gameName: string,
  seed: number,
  index: number,
  maxSteps: number
): Promise<{
  episode: ArcadeEpisode;
  vetoJustifications: ArcadeVetoJustification[];
  vetoCount: number;
  proposals: ArcadeProposal[];
  advisories: ArcadeAdvisory[];
  panel: ArcadePanelEntry[];
}> => {
  const game = registry.create(gameName, seed) as Game<unknown, unknown>;
  const rng = new SeededRNG(seed);
  const focus = new GameFocus({
    focusId: `arcade-nal-${gameName}-${seed}-${index}`,
    game,
    cognitive: true,
    schemaInduction: true,
    gateRegistry: createGateRegistry(),
    focusOptions: { rng: rng.source },
  });
  const baseReflex = new EpsilonGreedyReflex('arcade-nal', {
    numArms: 10,
    epsilon: 0.1,
    rng: rng.source,
  });
  const recording = wrapReflex(baseReflex, recordingReflex(), vetoAwareReflex());
  focus.bindReflex(recording);
  for (const [action, consequence, truth] of cognitiveRules[gameName] ?? [])
    focus.seedRule(action, consequence, truth);

  const frames: ArcadeFrame[] = [
    { step: 0, action: 'start', reward: 0, terminal: false, board: renderGame(game) },
  ];
  const proposals: ArcadeProposal[] = [];
  const panel: ArcadePanelEntry[] = [];
  let totalReward = 0;
  let steps = 0;
  let terminal = false;
  let reason = 'maxSteps';
  let panelSeen = 0;

  while (steps < maxSteps) {
    const perception = game.observe();
    if (perception.terminal) {
      terminal = true;
      reason = 'terminal';
      break;
    }
    const { gameOutcome } = await focus.step(10);
    steps++;
    const panelLog = focus.getPanelLog();
    const latest = panelLog.length > panelSeen ? panelLog[panelLog.length - 1] : undefined;
    panelSeen = panelLog.length;
    if (latest) {
      panel.push({
        episode: index,
        cycle: latest.cycle,
        proposalActions: [...latest.proposalActions],
        selected: latest.decision.action,
        executed: latest.decision.actionExecuted,
        vetoedBy: latest.decision.vetoedBy,
        source: latest.decision.source,
        handover: latest.handover,
        reward: latest.reward,
        terminal: latest.terminal,
      });
    }
    if (!gameOutcome) continue;
    totalReward += gameOutcome.reward;
    terminal = gameOutcome.terminal;
    reason = gameOutcome.terminal ? String(gameOutcome.info?.reason ?? 'terminal') : 'maxSteps';
    const topProposals = [...recordedProposals(recording)]
      .sort((a, b) => b.value * b.confidence - a.value * a.confidence)
      .slice(0, MAX_PROPOSALS_PER_TICK);
    for (const proposal of topProposals) {
      proposals.push({
        episode: index,
        cycle: latest?.cycle ?? steps,
        action: proposal.action,
        value: proposal.value,
        confidence: proposal.confidence,
        source: proposal.source,
        selected: latest?.decision.actionExecuted === proposal.action,
      });
    }
    frames.push({
      step: steps,
      action: latest?.decision.actionExecuted ?? latest?.decision.action ?? '',
      reward: gameOutcome.reward,
      terminal: gameOutcome.terminal,
      board: renderGame(game),
    });
    if (gameOutcome.terminal) break;
  }

  focus.markEpisodeEnd();
  focus.releaseScope();
  const vetoStats = focus.getVetoStats();
  const vetoJustifications = focus.getVetoJustifications().map((record) => mapJustification(record));
  const advisories: ArcadeAdvisory[] = focus.getPromotedSchemas().map((schema) => ({
    episode: index,
    action: schema.action,
    kind: schema.kind,
    meanReward: schema.meanReward,
  }));
  return {
    episode: {
      index,
      seed,
      steps,
      totalReward,
      terminal,
      reason,
      board: renderGame(game),
      frames,
    },
    vetoJustifications,
    vetoCount: vetoStats.totalVetos,
    proposals,
    advisories,
    panel,
  };
};

const scorecardFor = (episodes: ArcadeEpisode[]): ArcadeScorecard => {
  const count = episodes.length;
  const rewards = episodes.map((episode) => episode.totalReward);
  const steps = episodes.map((episode) => episode.steps);
  const totalReward = rewards.reduce((sum, value) => sum + value, 0);
  const meanReward = count > 0 ? totalReward / count : 0;
  const stdReward =
    count > 0
      ? Math.sqrt(rewards.reduce((sum, value) => sum + (value - meanReward) ** 2, 0) / count)
      : 0;
  const meanSteps = count > 0 ? steps.reduce((sum, value) => sum + value, 0) / count : 0;
  const terminationReasons: Record<string, number> = {};
  for (const episode of episodes)
    terminationReasons[episode.reason] = (terminationReasons[episode.reason] ?? 0) + 1;
  return {
    episodes: count,
    meanReward,
    stdReward,
    totalReward,
    minReward: count > 0 ? Math.min(...rewards) : 0,
    maxReward: count > 0 ? Math.max(...rewards) : 0,
    meanSteps,
    successRate: count > 0 ? rewards.filter((value) => value > 0).length / count : 0,
    terminationReasons,
  };
};

export interface ArcadeService {
  catalog(): { games: ArcadeGame[]; arms: ArcadeArm[] };
  run(request: ArcadeRunRequest): Promise<ArcadeResultFrame>;
}

export const createArcadeService = (): ArcadeService => ({
  catalog: arcadeCatalog,
  async run(request) {
    const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const duration = () =>
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) - started;
    const seed = intInRange(request.seed, DEFAULT_SEED);
    const episodes = intInRange(request.episodes, DEFAULT_EPISODES);
    const maxSteps = intInRange(request.maxSteps, DEFAULT_MAX_STEPS);
    if (seed === undefined || episodes === undefined || maxSteps === undefined)
      return failure(
        request,
        seed ?? DEFAULT_SEED,
        errorFrame('invalid_input', 'seed, episodes and maxSteps must be non-negative integers.'),
        duration()
      );
    if (episodes < 1 || episodes > MAX_EPISODES)
      return failure(
        request,
        seed,
        errorFrame('invalid_input', `episodes must be between 1 and ${MAX_EPISODES}.`),
        duration()
      );
    if (maxSteps < 1 || maxSteps > MAX_STEPS)
      return failure(
        request,
        seed,
        errorFrame('invalid_input', `maxSteps must be between 1 and ${MAX_STEPS}.`),
        duration()
      );
    if (!registry.has(request.game))
      return failure(
        request,
        seed,
        errorFrame(
          'unknown_game',
          `Unknown game '${request.game}'.`,
          `Available games: ${registry.names().join(', ')}.`
        ),
        duration()
      );
    const arm = arms().find((entry) => entry.id === request.arm);
    if (!arm?.available)
      return failure(
        request,
        seed,
        errorFrame(
          'arm_unavailable',
          arm?.reason ?? `Arm '${request.arm}' is unavailable.`,
          'Choose random, heuristic or nal.'
        ),
        duration()
      );
    if (request.arm === 'heuristic' && heuristicForGame(request.game) === undefined)
      return failure(
        request,
        seed,
        errorFrame(
          'arm_unavailable',
          `Heuristic arm has no baseline for game '${request.game}'.`,
          `Heuristic games: ${HEURISTIC_GAMES.join(', ')}.`
        ),
        duration()
      );

    try {
      const resultEpisodes: ArcadeEpisode[] = [];
      const cognitive: ArcadeCognitive = {
        mode: 'nal',
        reasonerOnly: true,
        vetoStats: { totalVetos: 0, vetoRate: 0, episodeVetoCounts: [] },
        vetoJustifications: [],
        actionProposals: [],
        schemaAdvisories: [],
        panel: [],
      };
      let cognitiveVetoes = 0;
      let cognitiveSteps = 0;
      for (let index = 0; index < episodes; index++) {
        const episodeSeed = seed + index;
        if (request.arm === 'nal') {
          const outcome = await runCognitiveEpisode(request.game, episodeSeed, index, maxSteps);
          resultEpisodes.push(outcome.episode);
          cognitiveVetoes += outcome.vetoCount;
          cognitiveSteps += outcome.episode.steps;
          cognitive.vetoStats.episodeVetoCounts.push(outcome.vetoCount);
          cognitive.vetoJustifications.push(...outcome.vetoJustifications);
          cognitive.actionProposals.push(...outcome.proposals);
          cognitive.schemaAdvisories.push(...outcome.advisories);
          cognitive.panel.push(...outcome.panel);
        } else {
          resultEpisodes.push(
            runPureEpisode(
              request.game,
              request.arm as 'random' | 'heuristic',
              episodeSeed,
              index,
              maxSteps
            )
          );
        }
      }
      if (request.arm === 'nal')
        cognitive.vetoStats = {
          totalVetos: cognitiveVetoes,
          vetoRate: cognitiveSteps > 0 ? cognitiveVetoes / cognitiveSteps : 0,
          episodeVetoCounts: cognitive.vetoStats.episodeVetoCounts,
        };
      return {
        type: 'arcade.result',
        ...(request.id ? { id: request.id } : {}),
        game: request.game,
        arm: request.arm as ArcadeArmId,
        seed,
        ok: true,
        episodes: resultEpisodes,
        scorecard: scorecardFor(resultEpisodes),
        ...(request.arm === 'nal'
          ? {
              cognitive: {
                ...cognitive,
                vetoJustifications: cognitive.vetoJustifications.slice(-MAX_TRACE_ENTRIES),
                actionProposals: cognitive.actionProposals.slice(-MAX_TRACE_ENTRIES),
                panel: cognitive.panel.slice(-MAX_TRACE_ENTRIES),
              },
            }
          : {}),
        durationMs: duration(),
      };
    } catch (error) {
      return failure(
        request,
        seed,
        errorFrame(
          'internal',
          `Arcade run failed: ${error instanceof Error ? error.message : String(error)}`
        ),
        duration()
      );
    }
  },
});

export const arcadeService = createArcadeService();
