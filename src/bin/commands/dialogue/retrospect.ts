/** Run a retrospective */

import { cmdFactory } from '@senars/cli';
import { unique } from '@senars/util/collections';
import type { BotRuntime } from '../context';
import { runSessionRetrospective } from './retrospective';

export const retrospectCommand = cmdFactory(
  'retrospect',
  'Run a retrospective: [session-id]',
  (rt: BotRuntime) =>
    async (args = '') => {
      const explicit = args.trim();
      const sid =
        explicit ||
        unique(
          (await rt.wired.episodicMemory.getEpisodes({ type: 'dialogue', limit: 500 })).map(
            (e) => (e.metadata as { sessionId?: string }).sessionId
          )
        ).at(-1);
      if (!sid) return 'No captured sessions.';
      return runSessionRetrospective(rt, sid);
    }
);
