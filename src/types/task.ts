/**
 * Task type definition — extracted to break reduce-task.ts <-> types/core.ts cycle.
 */

import type { Budget, TaskType } from '@senars/schemas';
import type { Stamp } from '@senars/terms/impls/Stamp';
import type { Truth } from '@senars/terms/impls/Truth';
import type { Term } from '@senars/terms/types';
import type { Timestamp } from '@senars/util/primitives';

// Core Task interface
export interface Task {
  readonly term: Term;
  readonly type: TaskType;
  readonly truth: Truth;
  readonly budget: Budget;
  readonly stamp: Stamp;
  readonly occurrenceTime: Timestamp;
  readonly derived: boolean;
}
