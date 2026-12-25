/**
 * Kernel Types — shared type definitions and utilities.
 *
 * Kernel-owned primitives and truth representations (TODO15 §1.1 D12):
 * `UUID`/`TimestampMs` are defined here (structurally identical to the
 * generated-schema aliases, so assignability is preserved in both
 * directions) — kernel code never imports generated schemas for them.
 * - Generated schemas use `frequency`/`confidence`
 * - Internal code uses `f`/`c` for brevity
 * This module provides both interfaces.
 */

import type { Term } from '@senars/terms/kernel-terms';

/** Timestamp in milliseconds since epoch. */
export type TimestampMs = number;

/** Frequency in [0, 1]. */
export type Frequency = number;

/** Confidence in [0, 1]. */
export type Confidence = number;

/** Truth-like input for normalization (matches generated schema). */
export interface TruthLike {
  frequency: number;
  confidence: number;
}

/** Truth value (internal representation with short properties). */
export interface TruthValue {
  readonly f: Frequency;
  readonly c: Confidence;
}

/** Truth value (generated schema representation). */
export interface TruthValueSchema {
  readonly frequency: Frequency;
  readonly confidence: Confidence;
}

/** Convert internal TruthValue to schema TruthValue. */
export function toSchemaTruth(t: TruthValue): TruthValueSchema {
  return { frequency: t.f, confidence: t.c };
}

/** Convert schema TruthValue to internal TruthValue. */
export function fromSchemaTruth(t: TruthValueSchema): TruthValue {
  return { f: t.frequency, c: t.confidence };
}

/** UUID type (matches generated schema uuid() output). */
export type UUID = string;

/** A typed evidence lineage reference carried by stamps (TODO15 §1.4).
 *  `kind` is loaded vocabulary (kernel treats it as opaque data). */
export interface EvidenceRef {
  readonly kind: string;
  readonly originId: UUID;
  readonly via?: string;
}

/** Stamp for temporal/causal tracking. */
export interface Stamp {
  /** Content-addressed identifier (hash of parents/derivation/evidenceRefs/height). */
  readonly id: UUID;
  /** Creation timestamp (milliseconds since epoch; informational, not hashed). */
  readonly ts: TimestampMs;
  /** Parent stamp IDs (causal parents). */
  readonly parents: readonly UUID[];
  /** Rule IDs used in derivation. */
  readonly derivation: readonly string[];
  /** Lamport height: 0 for roots, else 1 + max(parent heights). */
  readonly height: number;
  /** Typed evidence lineage inherited from ancestors (deduplicated). */
  readonly evidenceRefs: readonly EvidenceRef[];
}

/** Task type enumeration. */
export enum TaskType {
  BELIEF = 'belief',
  GOAL = 'goal',
  QUESTION = 'question',
}

/** Task punctuation. */
export enum TaskPunctuation {
  STATEMENT = '.',
  QUESTION = '?',
  GOAL = '!',
}

/** Task bag kind. */
export enum TaskBagKind {
  DERIVATION = 'derivation',
  INPUT = 'input',
  OUTPUT = 'output',
}

/** Task representation. */
export interface Task {
  readonly term: Term;
  readonly type: TaskType;
  readonly truth: TruthValue;
  readonly priority: number;
  readonly stamp?: Stamp;
  readonly createdAt?: number;
  readonly id?: string;
}

/** Create a task. */
export function createTask(
  term: Term,
  type: TaskType,
  truth: TruthValue,
  priority: number,
  stamp?: Stamp
): Task {
  return { term, type, truth, priority, stamp };
}
