/**
 * NAL Codec Types — shared types for belief serialization.
 */

import type { Stamp } from '@senars/kernel/stamp';
import type { Term } from '@senars/terms/kernel-terms/intern';
import type { TruthValue } from '@senars/kernel/types';

/** Belief with truth and stamp. */
export interface Belief {
  readonly term: Term;
  readonly truth: TruthValue;
  readonly stamp: Stamp;
}

/** NAL codec interface for Belief serialization. */
export interface NalCodec {
  readonly name: string;
  readonly encode: (belief: Belief) => string;
  readonly decode: (input: string) => Belief | null;
  readonly encodeBatch: (beliefs: readonly Belief[]) => string;
  readonly decodeBatch: (input: string) => Belief[];
}
