/**
 * Tests for tour step execution logic.
 */

import { describe, it, expect } from 'vitest';
import { TOUR_REGISTRY, getTour, getAllTourIds, validateTour, type TourDefinition } from '../../src/bin/commands/demo/tours';

describe('Tour Registry', () => {
  it('should have all four tours defined', () => {
    const ids = getAllTourIds();
    expect(ids).toContain('arcade');
    expect(ids).toContain('repl');
    expect(ids).toContain('observe');
    expect(ids).toContain('dashboard');
    expect(ids).toHaveLength(4);
  });

  it('should have valid tour definitions', () => {
    for (const id of getAllTourIds()) {
      const tour = getTour(id);
      expect(tour.id).toBe(id);
      expect(tour.name).toBeTruthy();
      // dashboard has no CLI command (UI only)
      if (id !== 'dashboard') {
        expect(tour.cliCommand).toBeTruthy();
      }
      expect(tour.uiUrl).toBeTruthy();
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
        expect(['mark', 'click', 'type', 'wait', 'navigate']).toContain(step.action);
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
    const tour = getTour('arcade');
    const errors = validateTour(tour);
    expect(errors).toHaveLength(0);
  });

  it('should fail for missing id', () => {
    const tour: TourDefinition = {
      ...getTour('arcade'),
      id: '',
    };
    const errors = validateTour(tour);
    expect(errors).toContain('Tour must have id and name');
  });

  it('should fail for missing name', () => {
    const tour: TourDefinition = {
      ...getTour('arcade'),
      name: '',
    };
    const errors = validateTour(tour);
    expect(errors).toContain('Tour must have id and name');
  });

  it('should fail for empty steps', () => {
    const tour: TourDefinition = {
      ...getTour('arcade'),
      steps: [],
    };
    const errors = validateTour(tour);
    expect(errors).toContain('Tour must have at least one step');
  });

  it('should fail for step with missing id', () => {
    const baseTour = getTour('arcade');
    const tour: TourDefinition = {
      ...baseTour,
      steps: [{ ...baseTour.steps[0], id: '' }],
    };
    const errors = validateTour(tour);
    expect(errors.some(e => e.includes('Step missing id or label'))).toBe(true);
  });

  it('should fail for step with negative duration', () => {
    const baseTour = getTour('arcade');
    const tour: TourDefinition = {
      ...baseTour,
      steps: [{ ...baseTour.steps[0], durationSec: -1 }],
    };
    const errors = validateTour(tour);
    expect(errors.some(e => e.includes('duration must be positive'))).toBe(true);
  });

  it('should fail for assertion with missing id', () => {
    const baseTour = getTour('arcade');
    const tour: TourDefinition = {
      ...baseTour,
      assertions: [{ ...baseTour.assertions[0], id: '' }],
    };
    const errors = validateTour(tour);
    expect(errors.some(e => e.includes('Assertion missing id or check'))).toBe(true);
  });
});

describe('Tour-specific assertions', () => {
  it('arcade should have leaderboard assertion', () => {
    const tour = getTour('arcade');
    const assertion = tour.assertions.find(a => a.id === 'leaderboard-all-arms');
    expect(assertion).toBeDefined();
    expect(assertion?.severity).toBe('error');
  });

  it('arcade should have decision overlay assertion', () => {
    const tour = getTour('arcade');
    const assertion = tour.assertions.find(a => a.id === 'decision-overlay-visible');
    expect(assertion).toBeDefined();
    expect(assertion?.severity).toBe('error');
  });

  it('repl should have graph updates assertion', () => {
    const tour = getTour('repl');
    const assertion = tour.assertions.find(a => a.id === 'graph-updates');
    expect(assertion).toBeDefined();
    expect(assertion?.severity).toBe('error');
  });

  it('repl should have inspector truth values assertion', () => {
    const tour = getTour('repl');
    const assertion = tour.assertions.find(a => a.id === 'inspector-truth-values');
    expect(assertion).toBeDefined();
    expect(assertion?.severity).toBe('error');
  });

  it('observe should have verdict displayed assertion', () => {
    const tour = getTour('observe');
    const assertion = tour.assertions.find(a => a.id === 'verdict-displayed');
    expect(assertion).toBeDefined();
    expect(assertion?.severity).toBe('error');
  });

  it('dashboard should have widgets update assertion', () => {
    const tour = getTour('dashboard');
    const assertion = tour.assertions.find(a => a.id === 'widgets-update');
    expect(assertion).toBeDefined();
    expect(assertion?.severity).toBe('error');
  });
});