/**
 * Successor Helpers — task factory and term analysis helpers for successor generation.
 */

import type { Clock } from '@senars/kernel/env';
import { createDefaultClock } from '@senars/kernel/env';
import type { Term } from '@senars/terms/kernel-terms';
import { TermOp } from '@senars/terms/kernel-terms';
import type { Truth } from '@senars/kernel/truth';
import type { TaskType } from '@senars/kernel/types';
import type { EconomyTask } from '../types';

/** Create a task factory with optional clock. */
export function createTaskFactory(clock?: Clock) {
  const c = clock ?? createDefaultClock();
  return (
    id: string,
    term: Term,
    kind: EconomyTask['kind'],
    truth: Truth,
    weight: number,
    source: EconomyTask['source']
  ): EconomyTask => ({
    id,
    term,
    type: 'belief' as TaskType,
    priority: weight,
    kind,
    truth,
    weight,
    source,
    activation: 1.0,
    createdAt: c.now(),
    lastAccessed: c.now(),
    accessCount: 0,
    dependencies: [],
    derived: false,
    tags: [],
  });
}

/** Decompose a goal term into subgoals. */
export function decomposeGoal(term: Term): Term[] {
  if (term.op === TermOp.CONJUNCTION || term.op === TermOp.SEQUENTIAL) {
    return [...(term.args ?? [])];
  }
  return [term];
}

/** Find beliefs related to a task. */
export function findRelatedBeliefs(task: EconomyTask, tasks: EconomyTask[]): EconomyTask[] {
  return tasks.filter(
    (t) =>
      t.kind === 'belief' &&
      t.id !== task.id &&
      (t.term.toString().includes(task.term.toString()) ||
        task.term.toString().includes(t.term.toString()))
  );
}

/** Find contradictions for a task. */
export function findContradictions(task: EconomyTask, tasks: EconomyTask[]): EconomyTask[] {
  return tasks.filter(
    (t) =>
      t.kind === 'belief' && t.id !== task.id && t.term.toString() === `¬${task.term.toString()}`
  );
}

/** Find applicable rules for a task. */
export function findApplicableRules(
  task: EconomyTask,
  tasks: EconomyTask[]
): Array<{ conclusion: Term; truth: Truth }> {
  return tasks
    .filter((t) => t.kind === 'rule')
    .map((t) => ({
      conclusion: t.term,
      truth: t.truth,
    }))
    .slice(0, 5);
}

/** Extract plan steps from a plan term. */
export function extractPlanSteps(
  term: Term
): Array<{ action: string; term: Term; args: Record<string, unknown> }> {
  if (term.op === TermOp.SEQUENTIAL) {
    return term.args.map((arg, i) => ({
      action: `step${i}`,
      term: arg,
      args: {},
    }));
  }
  return [{ action: 'execute', term, args: {} }];
}

/** Jaccard similarity for string comparison. */
export function jaccardSimilarity(a: string, b: string): number {
  const setA = new Set(a.split(''));
  const setB = new Set(b.split(''));
  const intersection = new Set([...setA].filter((x) => setB.has(x)));
  const union = new Set([...setA, ...setB]);
  return union.size > 0 ? intersection.size / union.size : 0;
}
