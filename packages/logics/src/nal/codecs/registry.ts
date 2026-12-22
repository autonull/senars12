/**
 * Codec registry — all available codecs.
 */

import { NARSESE_CODEC, JSON_CODEC } from './native';
import { TPTP_CODEC } from './tptp';
import { SMTLIB_CODEC } from './smtlib';
import { DIMACS_CODEC } from './dimacs';

/** All available codecs. */
export const CODECS_CODECS = {
  narsese: NARSESE_CODEC,
  json: JSON_CODEC,
  tptp: TPTP_CODEC,
  smtlib: SMTLIB_CODEC,
  dimacs: DIMACS_CODEC,
} as const;

/** Codec names. */
export const CODEC_NAMES = Object.keys(CODECS_CODECS) as Array<keyof typeof CODECS_CODECS>;
