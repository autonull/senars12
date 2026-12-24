import type { Task } from '@senars/types';
import { type Concept, taskFromBagItem } from './concept';
import type { Belief, Question } from './view';

type TaskKind = 'goal' | 'belief' | 'question';

const bagFor = (concept: Concept, kind: TaskKind) =>
  kind === 'goal' ? concept.goalBag : kind === 'belief' ? concept.beliefBag : concept.questionBag;

export function collectTasks(concepts: Iterable<Concept>, kind: TaskKind): Task[] {
  const tasks: Task[] = [];
  for (const concept of concepts) {
    for (const item of bagFor(concept, kind).all()) {
      tasks.push(taskFromBagItem(item, kind, concept.priority));
    }
  }
  return tasks;
}

export function* iterateTasks(concepts: Iterable<Concept>, kind: TaskKind): IterableIterator<Task> {
  for (const concept of concepts) {
    for (const item of bagFor(concept, kind).all()) {
      yield taskFromBagItem(item, kind, concept.priority);
    }
  }
}

export const collectGoals = (concepts: Iterable<Concept>): Task[] => collectTasks(concepts, 'goal');
export const collectBeliefs = (concepts: Iterable<Concept>): Belief[] =>
  collectTasks(concepts, 'belief') as Belief[];
export const collectQuestions = (concepts: Iterable<Concept>): Question[] =>
  collectTasks(concepts, 'question') as Question[];

export const iterateGoals = (concepts: Iterable<Concept>): IterableIterator<Task> =>
  iterateTasks(concepts, 'goal');
export const iterateBeliefs = (concepts: Iterable<Concept>): IterableIterator<Belief> =>
  iterateTasks(concepts, 'belief') as IterableIterator<Belief>;
export const iterateQuestions = (concepts: Iterable<Concept>): IterableIterator<Question> =>
  iterateTasks(concepts, 'question') as IterableIterator<Question>;
