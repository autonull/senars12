/**
 * Codec registry and round-trip testing utilities.
 */

import { CODECS_CODECS, CODEC_NAMES } from './registry';
import type { Belief, NalCodec } from './types';

export { CODECS_CODECS as CODECS, CODEC_NAMES } from './registry';
export type { Belief, NalCodec } from './types';
export { NARSESE_CODEC, JSON_CODEC } from './native';
export { TPTP_CODEC } from './tptp';
export { SMTLIB_CODEC } from './smtlib';
export { DIMACS_CODEC } from './dimacs';

/** Get codec by name. */
export function getCodec(name: keyof typeof CODECS_CODECS): NalCodec {
  return CODECS_CODECS[name];
}

/** Test round-trip property for a codec. */
export function testRoundTrip(
  codec: NalCodec,
  beliefs: readonly Belief[]
): { passed: number; failed: number; errors: string[] } {
  let passed = 0;
  let failed = 0;
  const errors: string[] = [];

  for (const belief of beliefs) {
    try {
      const encoded = codec.encode(belief);
      const decoded = codec.decode(encoded);

      if (!decoded) {
        failed++;
        errors.push(`Decode returned null for ${codec.name}: ${encoded}`);
        continue;
      }

      // Check term equality (interned)
      const termEqual = belief.term === decoded.term;
      // Check truth equality within epsilon
      const truthEqual =
        Math.abs(belief.truth.f - decoded.truth.f) < 1e-9 &&
        Math.abs(belief.truth.c - decoded.truth.c) < 1e-9;

      if (termEqual && truthEqual) {
        passed++;
      } else {
        failed++;
        errors.push(
          `Round-trip mismatch for ${codec.name}: termEqual=${termEqual}, truthEqual=${truthEqual}`
        );
      }
    } catch (e) {
      failed++;
      errors.push(`Round-trip error for ${codec.name}: ${e}`);
    }
  }

  return { passed, failed, errors };
}

/** Test all codecs round-trip. */
export function testAllCodecs(
  beliefs: readonly Belief[]
): Record<string, { passed: number; failed: number; errors: string[] }> {
  const results: Record<string, { passed: number; failed: number; errors: string[] }> = {};

  for (const [name, codec] of Object.entries(CODECS_CODECS)) {
    if (name === 'dimacs') continue; // DIMACS doesn't support full round-trip
    results[name] = testRoundTrip(codec, beliefs);
  }

  return results;
}
