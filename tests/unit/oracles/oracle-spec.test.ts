/**
 * OracleSpec table (TODO17 P6 wiring) — declarative oracle configurations:
 * every spec names a declared operation, config validation parses through
 * the spec's input schema, and unknown specs fail loud.
 */
import {
  ORACLE_SPECS,
  createOracleConfig,
  getSpecsByProvider,
  validateOracleConfig,
} from '@senars/oracles/OracleSpec';
import { ORACLE_OPERATIONS } from '@senars/oracles/oracle';
import { describe, expect, it } from 'vitest';

describe('OracleSpec table', () => {
  it('every spec operation is a declared gateway operation (one vocabulary)', () => {
    const ops = new Set<string>(ORACLE_OPERATIONS);
    const extras = Object.entries(ORACLE_SPECS)
      .filter(([, s]) => !ops.has(s.operation))
      .map(([, s]) => s.operation)
      .sort();
    // TODO17 S3: the S2-pinned legacy extras were remapped to declared ops
    // (lm.embed→embedding.generate, retrieval.*→retrieval.query,
    // formalization.*→formalization.nlToFormal,
    // distillation.train→distillation.fitCalibration,
    // distillation.predict/learned-head.predict→learnedHead.evaluate,
    // gbnf.generate→gbnf.generateGrammar,
    // credit-assignment.evaluate→creditAssignment.mcReturn,
    // cascade-gates.execute→cascade.groundedness,
    // imagination.simulate→imagination.run) and the fictional
    // lemma-promotion.score spec deleted (no declared operation exists).
    expect(extras).toEqual([]);
    for (const declared of ['lm.generateText', 'engine.z3', 'engine.clingo', 'engine.minisat', 'engine.tau-prolog']) {
      expect(ops.has(declared)).toBe(true);
      expect(ORACLE_SPECS[declared]).toBeDefined();
    }
  });

  it('validateOracleConfig accepts conforming input and rejects the rest', () => {
    expect(() => validateOracleConfig('lm.generateText', { prompt: 'hello' })).not.toThrow();
    expect(() => validateOracleConfig('lm.generateText', {})).toThrow();
    expect(() => validateOracleConfig('lm.generateText', { bogus: true })).toThrow();
    expect(() => validateOracleConfig('no.such.op', {})).toThrow(/Unknown oracle spec/);
  });

  it('createOracleConfig merges overrides over defaults', () => {
    const config = createOracleConfig('lm.generateText', { temperature: 0.1 });
    expect(config.operation).toBe('lm.generateText');
    expect(config.config['temperature']).toBe(0.1);
    expect(() => createOracleConfig('no.such.op')).toThrow(/Unknown oracle spec/);
  });

  it('getSpecsByProvider groups specs by provider', () => {
    const openai = getSpecsByProvider('openai');
    expect(openai.length).toBeGreaterThan(0);
    expect(openai.every((s) => s.provider === 'openai')).toBe(true);
  });
});
