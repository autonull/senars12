import { BoundedRing } from '@senars/util/collections';
import {
  FOCUS_LOG_CAPACITY,
  type TickPanelEntry,
  type TickState,
} from './game-focus-types';

/** E7: per-tick cognition snapshots for the thought-stream panel. */
export class PanelLog {
  private readonly entries = new BoundedRing<TickPanelEntry>(FOCUS_LOG_CAPACITY);

  record(enabled: boolean, entry: TickPanelEntry): void {
    if (enabled) this.entries.push(entry);
  }

  toArray(): readonly TickPanelEntry[] {
    return this.entries.toArray();
  }
}

export function buildPanelEntry(
  cycle: number,
  focusWeight: number,
  t: TickState,
  handover: boolean,
  reward: number,
  terminal: boolean
): TickPanelEntry {
  return {
    cycle,
    proposalActions: t.proposalActions,
    nalDerivations: t.nalDerivations,
    decision: t.decision,
    handover,
    reward,
    terminal,
    focusWeight,
  };
}
