/**
 * Lesson Producers — factory functions for creating lessons.
 */

import { makeId } from '@senars/util/id';
import { type Lesson, LessonSchema } from './schemas';
import { now } from './helpers';

export interface CreateLessonOptions {
  outcomeId: string;
  type: Lesson['type'];
  content: Lesson['content'];
  supportingOutcomes?: string[];
  contradictingOutcomes?: string[];
  strength?: number;
}

/** Create a new lesson. */
export function createLesson(options: CreateLessonOptions): Lesson {
  const nowTs = now();
  return {
    id: makeId(),
    outcomeId: options.outcomeId,
    type: options.type,
    content: options.content,
    supportingOutcomes: options.supportingOutcomes ?? [],
    contradictingOutcomes: options.contradictingOutcomes ?? [],
    strength: options.strength ?? 0.5,
    createdAt: nowTs,
    lastReinforced: nowTs,
    active: true,
  };
}

/** Reinforce a lesson with new outcome. */
export function reinforceLesson(lesson: Lesson, outcomeId: string, contradicts = false): Lesson {
  return {
    ...lesson,
    supportingOutcomes: contradicts
      ? lesson.supportingOutcomes
      : [...lesson.supportingOutcomes, outcomeId],
    contradictingOutcomes: contradicts
      ? [...lesson.contradictingOutcomes, outcomeId]
      : lesson.contradictingOutcomes,
    strength: contradicts
      ? Math.max(0.1, lesson.strength - 0.1)
      : Math.min(1.0, lesson.strength + 0.05),
    lastReinforced: now(),
  };
}
