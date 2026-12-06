/**
 * Task type definition — extracted to break reduce-task.ts <-> types/core.ts cycle.
 */

import type { Budget, TaskType } from '@senars/schemas';
import type { Stamp } from '../terms/impls/Stamp';
import type { Truth } from '../terms/impls/Truth';
import type { Term } from '../terms/types';
import type { Timestamp } from './primitives';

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
