/**
 * TODO20 item 6 — `SENARS_ABLATE` grammar: the integration demo's arm
 * ladder reads one comma list at the composition root; unknown tokens are
 * dropped, never silently widened to a real subsystem.
 */

import { describe, expect, it } from 'vitest';
import { ABLATION_SUBSYSTEMS, ablatedSubsystems } from '@senars/bin/lib/ablate';

describe('ablatedSubsystems', () => {
  it('parses a comma list into the named subsystems', () => {
    expect([...ablatedSubsystems('memory,engine')]).toEqual(['memory', 'engine']);
    expect([...ablatedSubsystems('metta')]).toEqual(['metta']);
  });

  it('is absent for unset/empty values', () => {
    expect(ablatedSubsystems(undefined).size).toBe(0);
    expect(ablatedSubsystems('').size).toBe(0);
    expect(ablatedSubsystems('  , ').size).toBe(0);
  });

  it('trims, lowercases, and drops unknown tokens', () => {
    expect([...ablatedSubsystems(' Memory ,bogus, METTA ')]).toEqual(['memory', 'metta']);
    expect(ablatedSubsystems('gate,lm,cortex').size).toBe(0);
  });

  it('names exactly the ablatable seams', () => {
    expect([...ABLATION_SUBSYSTEMS]).toEqual(['memory', 'metta', 'engine']);
  });
});
