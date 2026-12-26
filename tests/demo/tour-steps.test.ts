/**
 * Tests for tour step execution logic.
 */

import { describe, expect, it } from 'vitest';
import {
  getAllTourIds,
  getTour,
  TOUR_REGISTRY,
  type TourDefinition,
  validateTour,
} from '@senars/bin/commands/demo/tours';

describe('Tour Registry', () => {
  it('should have all seven tours defined', () => {
    const ids = getAllTourIds();
    expect(ids).toContain('imagine');
    expect(ids).toContain('induction');
    expect(ids).toContain('contradiction');
    expect(ids).toContain('drift');
    expect(ids).toContain('observe');
    expect(ids).toContain('coprocessor');
    expect(ids).toContain('adaptive-flows');
    expect(ids).toHaveLength(7);
  });

  it('unknown tour error lists the valid tour ids from the registry', () => {
    expect(() => getTour('bogus-tour' as never)).toThrow(
      `Unknown tour: bogus-tour (valid: ${getAllTourIds().join('|')})`
    );
  });

  it('should have valid tour definitions', () => {
    for (const id of getAllTourIds()) {
      const tour = getTour(id);
      expect(tour.id).toBe(id);
      expect(tour.name).toBeTruthy();
      expect(tour.cliCommand).toBeTruthy();
      // uiUrl can be empty for CLI-only tours
      expect(typeof tour.uiUrl).toBe('string');
      expect(tour.steps.length).toBeGreaterThan(0);
      expect(tour.assertions.length).toBeGreaterThan(0);
      expect(tour.defaultDurationSec).toBeGreaterThan(0);
      expect(tour.resolution.width).toBeGreaterThan(0);
      expect(tour.resolution.height).toBeGreaterThan(0);
      expect(tour.fps).toBeGreaterThan(0);
    }
  });

  it('should have valid steps for each tour', () => {
    for (const id of getAllTourIds()) {
      const tour = getTour(id);
      for (const step of tour.steps) {
        expect(step.id).toBeTruthy();
        expect(step.label).toBeTruthy();
        expect(step.durationSec).toBeGreaterThan(0);
        expect(['mark', 'click', 'type', 'wait', 'navigate', 'evaluate']).toContain(step.action);
        if (step.action === 'evaluate') expect(step.expression).toBeTruthy();
      }
    }
  });

  it('should have valid assertions for each tour', () => {
    for (const id of getAllTourIds()) {
      const tour = getTour(id);
      for (const assertion of tour.assertions) {
        expect(assertion.id).toBeTruthy();
        expect(assertion.check).toBeInstanceOf(Function);
        expect(['error', 'warning']).toContain(assertion.severity);
        expect(assertion.description).toBeTruthy();
      }
    }
  });
});

describe('validateTour', () => {
  it('should pass for valid tour', () => {
    const tour = getTour('imagine');
    const errors = validateTour(tour);
    expect(errors).toHaveLength(0);
  });

  it('should fail for missing id', () => {
    const tour: TourDefinition = {
      ...getTour('imagine'),
      id: '',
    };
    const errors = validateTour(tour);
    expect(errors).toContain('Tour must have id and name');
  });

  it('should fail for missing name', () => {
    const tour: TourDefinition = {
      ...getTour('imagine'),
      name: '',
    };
    const errors = validateTour(tour);
    expect(errors).toContain('Tour must have id and name');
  });

  it('should fail for empty steps', () => {
    const tour: TourDefinition = {
      ...getTour('imagine'),
      steps: [],
    };
    const errors = validateTour(tour);
    expect(errors).toContain('Tour must have at least one step');
  });

  it('should fail for step with missing id', () => {
    const baseTour = getTour('imagine');
    const tour: TourDefinition = {
      ...baseTour,
      steps: [{ ...baseTour.steps[0], id: '' }],
    };
    const errors = validateTour(tour);
    expect(errors.some((e) => e.includes('Step missing id or label'))).toBe(true);
  });

  it('should fail for step with negative duration', () => {
    const baseTour = getTour('imagine');
    const tour: TourDefinition = {
      ...baseTour,
      steps: [{ ...baseTour.steps[0], durationSec: -1 }],
    };
    const errors = validateTour(tour);
    expect(errors.some((e) => e.includes('duration must be positive'))).toBe(true);
  });

  it('should fail for assertion with missing id', () => {
    const baseTour = getTour('imagine');
    const tour: TourDefinition = {
      ...baseTour,
      assertions: [{ ...baseTour.assertions[0], id: '' }],
    };
    const errors = validateTour(tour);
    expect(errors.some((e) => e.includes('Assertion missing id or check'))).toBe(true);
  });
});

describe('Tour-specific assertions', () => {
  it('imagine should have no-js-errors assertion', () => {
    const tour = getTour('imagine');
    const assertion = tour.assertions.find((a) => a.id === 'no-js-errors');
    expect(assertion).toBeDefined();
    expect(assertion?.severity).toBe('error');
  });

  it('imagine should have cli-completes assertion', () => {
    const tour = getTour('imagine');
    const assertion = tour.assertions.find((a) => a.id === 'cli-completes');
    expect(assertion).toBeDefined();
    expect(assertion?.severity).toBe('error');
  });

  it('induction should have no-js-errors assertion', () => {
    const tour = getTour('induction');
    const assertion = tour.assertions.find((a) => a.id === 'no-js-errors');
    expect(assertion).toBeDefined();
    expect(assertion?.severity).toBe('error');
  });

  it('induction should have cli-completes assertion', () => {
    const tour = getTour('induction');
    const assertion = tour.assertions.find((a) => a.id === 'cli-completes');
    expect(assertion).toBeDefined();
    expect(assertion?.severity).toBe('error');
  });

  it('contradiction should have no-js-errors assertion', () => {
    const tour = getTour('contradiction');
    const assertion = tour.assertions.find((a) => a.id === 'no-js-errors');
    expect(assertion).toBeDefined();
    expect(assertion?.severity).toBe('error');
  });

  it('contradiction should have cli-completes assertion', () => {
    const tour = getTour('contradiction');
    const assertion = tour.assertions.find((a) => a.id === 'cli-completes');
    expect(assertion).toBeDefined();
    expect(assertion?.severity).toBe('error');
  });

  it('drift should have no-js-errors assertion', () => {
    const tour = getTour('drift');
    const assertion = tour.assertions.find((a) => a.id === 'no-js-errors');
    expect(assertion).toBeDefined();
    expect(assertion?.severity).toBe('error');
  });

  it('drift should have cli-completes assertion', () => {
    const tour = getTour('drift');
    const assertion = tour.assertions.find((a) => a.id === 'cli-completes');
    expect(assertion).toBeDefined();
    expect(assertion?.severity).toBe('error');
  });

  it('observe should have no-console-errors assertion', () => {
    const tour = getTour('observe');
    const assertion = tour.assertions.find((a) => a.id === 'no-console-errors');
    expect(assertion).toBeDefined();
    expect(assertion?.severity).toBe('warning');
  });

  it('observe should have cli-completes assertion', () => {
    const tour = getTour('observe');
    const assertion = tour.assertions.find((a) => a.id === 'cli-completes');
    expect(assertion).toBeDefined();
    expect(assertion?.severity).toBe('error');
  });
});
