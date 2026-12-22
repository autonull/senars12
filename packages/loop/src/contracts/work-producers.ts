/**
 * Work Item Producers — factory functions for creating work items.
 */

import { makeId } from '@senars/util/id';
import { type WorkItem, WorkItemSchema } from './schemas';
import { now } from './helpers';

export interface CreateWorkItemOptions {
  type: WorkItem['type'];
  candidateId?: string;
  priority?: number;
  estimatedCost?: number;
  worker?: string;
  parentId?: string;
}

/** Create a new work item. */
export function createWorkItem(options: CreateWorkItemOptions): WorkItem {
  return {
    id: makeId(),
    type: options.type,
    candidateId: options.candidateId,
    priority: options.priority ?? 0.5,
    estimatedCost: options.estimatedCost ?? 1.0,
    status: 'queued',
    worker: options.worker,
    createdAt: now(),
    subgoalIds: [],
    parentId: options.parentId,
  };
}

/** Start a work item. */
export function startWorkItem(item: WorkItem, worker: string): WorkItem {
  return {
    ...item,
    status: 'in_progress',
    worker,
    startedAt: now(),
  };
}

/** Complete a work item. */
export function completeWorkItem(item: WorkItem, result: Record<string, unknown>): WorkItem {
  return {
    ...item,
    status: 'completed',
    actualCost: item.estimatedCost,
    completedAt: now(),
    result,
  };
}

/** Fail a work item. */
export function failWorkItem(item: WorkItem, error: string): WorkItem {
  return {
    ...item,
    status: 'failed',
    actualCost: item.estimatedCost,
    completedAt: now(),
    error,
  };
}

/** Create a subgoal work item. */
export function createSubgoalWorkItem(
  parent: WorkItem,
  type: WorkItem['type'],
  candidateId?: string
): WorkItem {
  const subgoal = createWorkItem({
    type,
    candidateId,
    priority: parent.priority * 0.8,
    estimatedCost: parent.estimatedCost * 0.5,
    parentId: parent.id,
  });
  // Also update parent's subgoalIds (mutates for convenience)
  parent.subgoalIds.push(subgoal.id);
  return subgoal;
}
