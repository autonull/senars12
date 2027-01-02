import type { FocusStatus, RlStatus, SystemsAvailability } from '@senars/protocol/index';
import { BASELINE_ARM_CONFIGS } from '@senars/rl';
import type { SystemsRuntime } from './types';
import { reasonOf, unavailable } from './helpers';

export function rlStatus(): RlStatus {
  return {
    availability: { available: true },
    algorithms: Object.entries(BASELINE_ARM_CONFIGS).map(([id, arm]) => ({
      id,
      name: arm.name,
      algorithm: arm.algorithm,
      habitatType: arm.habitatType,
      config: { ...arm.config } as Record<string, number | string | boolean>,
      available: true,
    })),
    parityHarness: unavailable(
      'RL parity harness is a CLI/test runner; no live harness is attached to this runtime.'
    ),
  };
}

const emptyFocus = (reason: string): FocusStatus => ({
  availability: unavailable(reason),
  focus: unavailable(reason),
  bag: { availability: unavailable(reason), capacity: null, totalWeight: 0, items: [] },
  games: { availability: unavailable(reason), attached: [], selfMetaGame: unavailable(reason) },
  scheduler: unavailable(reason),
  tree: unavailable(reason),
  metaFocus: unavailable(reason),
  nalAb: unavailable(reason),
  schemaStore: unavailable(reason),
  beliefSeeding: unavailable(reason),
  episodeSchemas: unavailable(reason),
});

export function focusStatus(runtime?: SystemsRuntime): FocusStatus {
  if (!runtime) return emptyFocus('No NAR runtime is active.');
  try {
    const bag = runtime.getFocusBag?.();
    const weights = bag?.getFocusWeights?.();
    const items = (bag?.all?.() ?? []).map((item) => ({
      id: item.id,
      weight: item.weight ?? weights?.get(item.id) ?? 0,
      tasks: item.tasks?.size ?? 0,
      memory: item.memory?.size ?? 0,
    }));
    const bagAvailability: SystemsAvailability = bag
      ? { available: true }
      : unavailable('No focus bag is attached to this runtime.');
    const gamesAvailability: SystemsAvailability = runtime.getAttachedGames
      ? { available: true }
      : unavailable('No game focus registry is attached to this runtime.');
    const selfMetaGame: SystemsAvailability = runtime.getSelfMetaGame
      ? { available: true }
      : unavailable('No self meta-game is attached to this runtime.');
    const library = (reason: string): SystemsAvailability => ({ available: true, reason });
    return {
      availability: { available: true },
      focus: bagAvailability,
      bag: {
        availability: bagAvailability,
        capacity: bag?.capacity ?? null,
        totalWeight: bag?.getTotalWeight?.() ?? 0,
        items,
      },
      games: {
        availability: gamesAvailability,
        attached: runtime.getAttachedGames?.() ?? [],
        selfMetaGame,
      },
      scheduler: unavailable('No live FocusScheduler is attached to this runtime.'),
      tree: unavailable('No live FocusTree is attached to this runtime.'),
      metaFocus: unavailable('No live MetaFocus is attached to this runtime.'),
      nalAb: unavailable('NAL A/B testing is a CLI/test harness; no live run is attached.'),
      schemaStore: unavailable('No live SchemaStore is attached to this runtime.'),
      beliefSeeding: library('Pure focus library function; invoked during focus steps.'),
      episodeSchemas: library('Pure focus library function; invoked during episode consolidation.'),
    };
  } catch (error) {
    return emptyFocus(`Focus inspection failed: ${reasonOf(error)}`);
  }
}

