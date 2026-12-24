import { actionRuleBelief, seedBelief } from './belief-seeding';
import {
  induceEpisodeSchemas,
  type EpisodeTick,
  type PromotedSchema,
} from './episode-schemas';
import type { Focus } from './Focus';

/** G2: tracks episode history and promotes action patterns into advisory beliefs. */
export class EpisodeTracker {
  private history: EpisodeTick[] = [];
  private promoted: PromotedSchema[] = [];

  record(tick: EpisodeTick): void {
    this.history.push(tick);
  }

  consolidate(focus: Focus, schemaInduction: boolean): void {
    if (!schemaInduction) {
      this.history = [];
      return;
    }
    const schemas = induceEpisodeSchemas(this.history);
    for (const schema of schemas) {
      if (this.promoted.some((p) => p.action === schema.action && p.kind === schema.kind)) continue;
      this.promoted.push(schema);
      seedBelief(
        focus,
        actionRuleBelief(
          schema.action,
          schema.kind === 'bad' ? 'bad_outcome' : 'good_outcome',
          schema.kind === 'bad' ? { f: 0.1, c: 0.9 } : { f: 0.9, c: 0.9 }
        )
      );
    }
    this.history = [];
  }

  /** G2: schemas promoted so far (advisory beliefs the Negotiator weighs next episode). */
  getPromoted(): readonly PromotedSchema[] {
    return this.promoted;
  }
}
