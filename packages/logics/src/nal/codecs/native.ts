/**
 * Native codecs — Narsese (native format) and JSON.
 */

import { termInterner } from '@senars/terms/kernel-terms/intern';
import type { TruthValue } from '@senars/kernel/types';
import { emptyStamp } from './stamp';
import type { Belief, NalCodec } from './types';

/** Narsese codec (native format). */
export const NARSESE_CODEC: NalCodec = {
  name: 'narsese',

  encode(belief) {
    const termStr = termInterner.format(belief.term);
    const truthStr = `%${belief.truth.f.toFixed(4)};${belief.truth.c.toFixed(4)}%`;
    return `${termStr} ${truthStr}`;
  },

  decode(input) {
    const trimmed = input.trim();
    if (!trimmed) return null;

    // Split on truth value pattern
    const match = /^(.+?)\s*(%[\d.]+;[\d.]+%)\s*$/.exec(trimmed);
    if (!match) return null;

    const termStr = match[1]!.trim();
    const truthStr = match[2]!;

    const term = termInterner.parse(termStr);
    if (!term) return null;

    const truthMatch = /%([\d.]+);([\d.]+)%/.exec(truthStr);
    if (!truthMatch) return null;

    const truth: TruthValue = {
      f: parseFloat(truthMatch[1]!),
      c: parseFloat(truthMatch[2]!),
    };

    return {
      term,
      truth,
      stamp: emptyStamp(),
    };
  },

  encodeBatch(beliefs) {
    return beliefs.map((b) => this.encode(b)).join('\n');
  },

  decodeBatch(input) {
    return input
      .trim()
      .split('\n')
      .map((l) => this.decode(l))
      .filter((b): b is Belief => b !== null);
  },
};

/** JSON codec. */
export const JSON_CODEC: NalCodec = {
  name: 'json',

  encode(belief) {
    return JSON.stringify({
      term: termInterner.format(belief.term),
      truth: belief.truth,
      stamp: {
        id: belief.stamp.id,
        ts: belief.stamp.ts,
        parents: belief.stamp.parents,
        derivation: belief.stamp.derivation,
        height: belief.stamp.height,
        evidenceRefs: belief.stamp.evidenceRefs,
      },
    });
  },

  decode(input) {
    try {
      const data = JSON.parse(input);
      const term = termInterner.parse(data.term);
      if (!term) return null;

      return {
        term,
        truth: data.truth,
        stamp: data.stamp ?? emptyStamp(),
      };
    } catch {
      return null;
    }
  },

  encodeBatch(beliefs) {
    return JSON.stringify(
      beliefs.map((b) => ({
        term: termInterner.format(b.term),
        truth: b.truth,
        stamp: b.stamp,
      }))
    );
  },

  decodeBatch(input) {
    try {
      const data = JSON.parse(input);
      if (!Array.isArray(data)) return [];
      return data.map((d) => this.decode(JSON.stringify(d))).filter((b): b is Belief => b !== null);
    } catch {
      return [];
    }
  },
};
