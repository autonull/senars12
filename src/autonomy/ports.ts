/**
 * Autonomy NAR port — the subset of NAR that AutonomyHeartbeat needs.
 * Extracted to break nar.ts <-> autonomy/wiring.ts cycle.
 */

import type { Clock } from '@senars/util/clock';
import type { Concept } from '@senars/memory/concept';
import type { Term } from '@senars/terms';
import type { TaskType, TruthType } from '@senars/types';
import type { NarEventBus } from '@senars/types/events';
import type { AutonomyConfigInput } from './config';

export interface AutonomyNAR {
  getCycleCount(): number;
  getConfig(): {
    autonomy?: AutonomyConfigInput;
    clock?: Clock;
  };
  step(signal?: AbortSignal, correlationId?: string): Promise<number>;
  memory: {
    capacityPressure(): number;
    consolidate(options?: { cycleCount?: number }): void;
    evictionReport(): { archived: number; forgotten: number } | undefined;
  };
  listConcepts(): Concept[];
  input(
    input: string | Term,
    type?: TaskType,
    truth?: TruthType,
    correlationId?: string
  ): Promise<void>;
  checkpointConsolidation(cycle: number): void;
  getEventBus(): NarEventBus;
}
