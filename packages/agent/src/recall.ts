import { unique } from '@senars/util/collections';
import { flooredRatio } from '@senars/util/numeric';
import { filterFolded } from '@senars/util/text';

interface EpisodeLike {
  id?: string;
  type?: string;
  content: string;
  timestamp?: number;
}

interface EpisodeSource {
  getEpisodes(o: { limit: number }): Promise<EpisodeLike[]>;
}

/** Episodes matching a free-text query, newest first; empty without episodic memory. */
export const recallEpisodes = async (
  config: {
    episodicMemory?: EpisodeSource;
  },
  query?: string,
  limit = 50
): Promise<{ content: string }[]> => {
  if (!config.episodicMemory) return [];
  const episodes = await config.episodicMemory.getEpisodes({ limit });
  return query ? filterFolded(episodes, query, (e) => e.content) : episodes;
};

/** Query terms salient enough to search stored episodes for (short words match everything). */
const salientTerms = (query: string): string[] =>
  unique((query.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((t) => t.length >= 4)).slice(0, 8);

/**
 * Persistent-episode recall for a stimulus: episodes from the durable
 * episodic ledger (survives process restarts, unlike the per-process
 * event log) whose content carries a salient query term, newest last.
 * The window is the whole retention-bounded ledger, not a shallow
 * recent slice — a codename taught long ago must still be findable.
 * Any store failure degrades to no stored recall, never a broken cycle.
 */
export const storedEpisodesForQuery = async (
  episodic: EpisodeSource,
  query: string,
  limit = 10
): Promise<EpisodeLike[]> => {
  const terms = salientTerms(query);
  if (!terms.length) return [];
  try {
    const episodes = await episodic.getEpisodes({ limit: 10_000 });
    // Rank by inverse-frequency-weighted term hits: a generic term
    // ('what') matches legions of recent episodes and must not crowd
    // out the older episode matching every specific term. Episodes
    // that merely echo the query (logged by earlier recall attempts)
    // are excluded outright — they carry no answer.
    const termSet = new Set(terms);
    const df = new Map<string, number>(terms.map((t) => [t, 0]));
    const tokenSets = episodes.map(
      (e) => new Set((e.content.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((t) => t.length >= 4))
    );
    for (const tokens of tokenSets)
      for (const t of terms) if (tokens.has(t)) df.set(t, (df.get(t) ?? 0) + 1);
    const weight = (t: string): number => flooredRatio(episodes.length, df.get(t) ?? 1);
    const scored = episodes
      .map((e, index) => {
        const tokens = tokenSets[index]!;
        const matched = terms.filter((t) => tokens.has(t));
        const overlap = [...tokens].filter((t) => termSet.has(t)).length;
        const union = new Set([...tokens, ...termSet]).size;
        return {
          e,
          index,
          echo: union > 0 && overlap / union >= 0.9,
          score: matched.reduce((sum, t) => sum + weight(t), 0),
        };
      })
      .filter((s) => s.score > 0 && !s.echo);
    const best = Math.max(0, ...scored.map((s) => s.score));
    return scored
      .filter((s) => s.score >= best / 2)
      .sort((a, b) => b.score - a.score || b.index - a.index)
      .slice(0, limit)
      .sort((a, b) => a.index - b.index)
      .map((s) => s.e);
  } catch {
    return [];
  }
};
