/**
 * Tests for assertion evaluation logic.
 */

import { describe, it, expect, vi } from 'vitest';
import { TOUR_REGISTRY, type TourAssertion } from '../../src/bin/commands/demo/tours';

// Mock Playwright Page
const createMockPage = (overrides: Partial<{
  locator: (selector: string) => { count: () => Promise<number>; isVisible: () => Promise<boolean>; textContent: () => Promise<string | null>; filter: (options: { hasText: RegExp }) => { count: () => Promise<number> } };
}> = {}) => {
  const defaultLocator = (selector: string) => ({
    count: vi.fn().mockResolvedValue(3),
    isVisible: vi.fn().mockResolvedValue(true),
    textContent: vi.fn().mockResolvedValue('50%'),
    filter: vi.fn().mockReturnValue({
      count: vi.fn().mockResolvedValue(2),
    }),
  });

  return {
    locator: vi.fn((selector: string) => overrides.locator?.(selector) ?? defaultLocator(selector)),
    goto: vi.fn(),
    click: vi.fn(),
    fill: vi.fn(),
    press: vi.fn(),
    waitForTimeout: vi.fn(),
    waitForSelector: vi.fn(),
  };
};

describe('Assertion Evaluation', () => {
  const mockPage = createMockPage();

  describe('arcade assertions', () => {
    const tour = TOUR_REGISTRY.arcade;

    it('leaderboard-all-arms should pass when 3+ rows', async () => {
      const assertion = tour.assertions.find(a => a.id === 'leaderboard-all-arms');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, [], []);
      expect(result).toBe(true);
    });

    it('leaderboard-all-arms should fail when < 3 rows', async () => {
      const assertion = tour.assertions.find(a => a.id === 'leaderboard-all-arms');
      const page = createMockPage({
        locator: () => ({ count: vi.fn().mockResolvedValue(2) }),
      });

      const result = await assertion!.check(page as any, [], []);
      expect(result).toBe(false);
    });

    it('decision-overlay-visible should pass when visible', async () => {
      const assertion = tour.assertions.find(a => a.id === 'decision-overlay-visible');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, [], []);
      expect(result).toBe(true);
    });

    it('decision-overlay-visible should fail when not visible', async () => {
      const assertion = tour.assertions.find(a => a.id === 'decision-overlay-visible');
      const page = createMockPage({
        locator: () => ({ isVisible: vi.fn().mockResolvedValue(false) }),
      });

      const result = await assertion!.check(page as any, [], []);
      expect(result).toBe(false);
    });

    it('no-console-errors should pass when no errors', async () => {
      const assertion = tour.assertions.find(a => a.id === 'no-console-errors');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, [], []);
      expect(result).toBe(true);
    });

    it('no-console-errors should fail when errors exist', async () => {
      const assertion = tour.assertions.find(a => a.id === 'no-console-errors');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, ['Error: something'], []);
      expect(result).toBe(false);
    });
  });

  describe('repl assertions', () => {
    const tour = TOUR_REGISTRY.repl;

    it('graph-updates should pass when canvas visible', async () => {
      const assertion = tour.assertions.find(a => a.id === 'graph-updates');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, [], []);
      expect(result).toBe(true);
    });

    it('inspector-truth-values should pass when percentage in text', async () => {
      const assertion = tour.assertions.find(a => a.id === 'inspector-truth-values');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, [], []);
      expect(result).toBe(true);
    });

    it('inspector-truth-values should fail when no percentage', async () => {
      const assertion = tour.assertions.find(a => a.id === 'inspector-truth-values');
      const page = createMockPage({
        locator: () => ({ textContent: vi.fn().mockResolvedValue('no percentage here') }),
      });

      const result = await assertion!.check(page as any, [], []);
      expect(result).toBe(false);
    });

    it('no-js-errors should pass when no JS errors', async () => {
      const assertion = tour.assertions.find(a => a.id === 'no-js-errors');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, [], []);
      expect(result).toBe(true);
    });

    it('no-js-errors should fail when JS errors exist', async () => {
      const assertion = tour.assertions.find(a => a.id === 'no-js-errors');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, [], ['TypeError: cannot read property']);
      expect(result).toBe(false);
    });
  });

  describe('observe assertions', () => {
    const tour = TOUR_REGISTRY.observe;

    it('verdict-displayed should pass when visible', async () => {
      const assertion = tour.assertions.find(a => a.id === 'verdict-displayed');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, [], []);
      expect(result).toBe(true);
    });

    it('tour-generated should pass when steps > 0', async () => {
      const assertion = tour.assertions.find(a => a.id === 'tour-generated');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, [], []);
      expect(result).toBe(true);
    });

    it('tour-generated should fail when no steps', async () => {
      const assertion = tour.assertions.find(a => a.id === 'tour-generated');
      const page = createMockPage({
        locator: () => ({ count: vi.fn().mockResolvedValue(0) }),
      });

      const result = await assertion!.check(page as any, [], []);
      expect(result).toBe(false);
    });
  });

  describe('dashboard assertions', () => {
    const tour = TOUR_REGISTRY.dashboard;

    it('widgets-update should pass when widgets have numbers', async () => {
      const assertion = tour.assertions.find(a => a.id === 'widgets-update');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, [], []);
      expect(result).toBe(true);
    });

    it('widgets-update should fail when no numeric widgets', async () => {
      const assertion = tour.assertions.find(a => a.id === 'widgets-update');
      const page = createMockPage({
        locator: () => ({ filter: () => ({ count: vi.fn().mockResolvedValue(0) }) }),
      });

      const result = await assertion!.check(page as any, [], []);
      expect(result).toBe(false);
    });
  });
});

describe('Assertion Severity', () => {
  it('all assertions should have severity', () => {
    for (const tour of Object.values(TOUR_REGISTRY)) {
      for (const assertion of tour.assertions) {
        expect(assertion.severity).toBeDefined();
        expect(['error', 'warning']).toContain(assertion.severity);
      }
    }
  });

  it('error assertions should be majority', () => {
    let errorCount = 0;
    let warningCount = 0;

    for (const tour of Object.values(TOUR_REGISTRY)) {
      for (const assertion of tour.assertions) {
        if (assertion.severity === 'error') errorCount++;
        else warningCount++;
      }
    }

    expect(errorCount).toBeGreaterThan(warningCount);
  });
});