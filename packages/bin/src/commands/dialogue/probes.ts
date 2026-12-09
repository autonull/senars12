/** Show curriculum probes selected from flywheel-graded data */

import { cmdFactory } from '@senars/cli';
import type { BotRuntime } from '../context';
import { systemOneOf } from '../context';

export const probesCommand = cmdFactory(
  'probes',
  'Show curriculum probes selected from flywheel-graded data (corrections + low grades)',
  (rt: BotRuntime) => async () => {
    const { selectProbes } = await import('@senars/dialogue/index');
    const probes = await selectProbes(
      {
        reactions: () => rt.wired.episodicMemory.getEpisodes({ type: 'reaction', limit: 1000 }),
        grades: () => systemOneOf(rt)?.traceGradeHistory ?? new Map<string, number>(),
      },
      // The curriculum trains on the least-reliable sources first.
      {
        sourceReputation: {
          multiplier: (key) => rt.wired.nar.getSourceReputation?.()?.multiplier(key) ?? 1,
        },
      }
    );
    if (probes.length === 0) return 'No probes yet (requires corrected or low-graded turns).';
    return probes.map((p) => `  ${p.kind} ${p.id} score=${p.score.toFixed(2)}`).join('\n');
  }
);
