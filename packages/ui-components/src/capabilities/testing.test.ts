import { describe, expect, it } from 'vitest';
import { ActionComponent } from '../components/action.js';
import { TestingCapability } from './testing.js';

const api = TestingCapability.defaultImpl(TestingCapability.defaultConfig, () => {});

describe('testing capability', () => {
  describe('property', () => {
    it('passes a property across deterministic runs', () => {
      const result = api.property(
        'sum is commutative',
        (random) => [Math.floor(random() * 100), Math.floor(random() * 100)] as const,
        ([a, b]) => a + b === b + a,
        { runs: 25, seed: 7 }
      );
      expect(result.passed).toBe(true);
      expect(result.runs).toBe(25);
      expect(result.seed).toBe(7);
      expect(result.failures).toEqual([]);
    });

    it('reports the first counterexample with its run index', () => {
      const result = api.property(
        'always fails on the third run',
        (random) => Math.floor(random() * 100),
        () => false,
        { runs: 10, seed: 3 }
      );
      expect(result.passed).toBe(false);
      expect(result.failures).toHaveLength(1);
      expect(result.failures[0]?.run).toBe(0);
    });
  });

  describe('snapshot', () => {
    it('is stable across key order', () => {
      const a = api.snapshot('value', { a: 1, b: [2, 3] });
      const b = api.snapshot('value', { b: [2, 3], a: 1 });
      expect(a).toBe(b);
      expect(a).toHaveLength(8);
    });

    it('changes when the value changes', () => {
      expect(api.snapshot('value', { a: 1 })).not.toBe(api.snapshot('value', { a: 2 }));
    });
  });

  describe('a11y', () => {
    it('accepts a labelled element', () => {
      const element = document.createElement('div');
      element.setAttribute('role', 'button');
      element.setAttribute('aria-label', 'Save');
      expect(api.a11y(element).passed).toBe(true);
    });

    it('reports a missing accessible name', () => {
      const element = document.createElement('div');
      const check = api.a11y(element);
      expect(check.passed).toBe(false);
      expect(check.violations[0]?.rule).toBe('missing-accessible-name');
    });
  });

  describe('contract', () => {
    it('accepts a well-formed component', () => {
      expect(api.contract(ActionComponent).passed).toBe(true);
    });
  });
});
