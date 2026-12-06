/**
 * Tests for assertion evaluation logic.
 */

import { describe, expect, it, vi } from 'vitest';
import { TOUR_REGISTRY, type TourAssertion } from '../../src/bin/commands/demo/tours';

// Mock Playwright Page
const createMockPage = (
  overrides: Partial<{
    locator: (selector: string) => {
      count: () => Promise<number>;
      isVisible: () => Promise<boolean>;
      textContent: () => Promise<string | null>;
      filter: (options: { hasText: RegExp }) => { count: () => Promise<number> };
    };
  }> = {}
) => {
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

  describe('imagine assertions', () => {
    const tour = TOUR_REGISTRY.imagine;

    it('no-js-errors should pass when no JS errors', async () => {
      const assertion = tour.assertions.find((a) => a.id === 'no-js-errors');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, [], []);
      expect(result).toBe(true);
    });

    it('no-js-errors should fail when JS errors exist', async () => {
      const assertion = tour.assertions.find((a) => a.id === 'no-js-errors');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(
        mockPage as any,
        [],
        ['TypeError: cannot read property']
      );
      expect(result).toBe(false);
    });

    it('cli-completes should pass when no console or JS errors', async () => {
      const assertion = tour.assertions.find((a) => a.id === 'cli-completes');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, [], []);
      expect(result).toBe(true);
    });

    it('cli-completes should fail when console errors exist', async () => {
      const assertion = tour.assertions.find((a) => a.id === 'cli-completes');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, ['Error: something'], []);
      expect(result).toBe(false);
    });

    it('cli-completes should fail when JS errors exist', async () => {
      const assertion = tour.assertions.find((a) => a.id === 'cli-completes');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(
        mockPage as any,
        [],
        ['TypeError: cannot read property']
      );
      expect(result).toBe(false);
    });
  });

  describe('induction assertions', () => {
    const tour = TOUR_REGISTRY.induction;

    it('no-js-errors should pass when no JS errors', async () => {
      const assertion = tour.assertions.find((a) => a.id === 'no-js-errors');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, [], []);
      expect(result).toBe(true);
    });

    it('cli-completes should pass when no console or JS errors', async () => {
      const assertion = tour.assertions.find((a) => a.id === 'cli-completes');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, [], []);
      expect(result).toBe(true);
    });
  });

  describe('contradiction assertions', () => {
    const tour = TOUR_REGISTRY.contradiction;

    it('no-js-errors should pass when no JS errors', async () => {
      const assertion = tour.assertions.find((a) => a.id === 'no-js-errors');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, [], []);
      expect(result).toBe(true);
    });

    it('cli-completes should pass when no console or JS errors', async () => {
      const assertion = tour.assertions.find((a) => a.id === 'cli-completes');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, [], []);
      expect(result).toBe(true);
    });
  });

  describe('drift assertions', () => {
    const tour = TOUR_REGISTRY.drift;

    it('no-js-errors should pass when no JS errors', async () => {
      const assertion = tour.assertions.find((a) => a.id === 'no-js-errors');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, [], []);
      expect(result).toBe(true);
    });

    it('cli-completes should pass when no console or JS errors', async () => {
      const assertion = tour.assertions.find((a) => a.id === 'cli-completes');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, [], []);
      expect(result).toBe(true);
    });
  });

  describe('observe assertions', () => {
    const tour = TOUR_REGISTRY.observe;

    it('no-console-errors should pass when no errors', async () => {
      const assertion = tour.assertions.find((a) => a.id === 'no-console-errors');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, [], []);
      expect(result).toBe(true);
    });

    it('no-console-errors should fail when errors exist', async () => {
      const assertion = tour.assertions.find((a) => a.id === 'no-console-errors');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, ['Error: something'], []);
      expect(result).toBe(false);
    });

    it('cli-completes should pass when no console or JS errors', async () => {
      const assertion = tour.assertions.find((a) => a.id === 'cli-completes');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, [], []);
      expect(result).toBe(true);
    });

    it('cli-completes should fail when console errors exist', async () => {
      const assertion = tour.assertions.find((a) => a.id === 'cli-completes');
      expect(assertion).toBeDefined();

      const result = await assertion!.check(mockPage as any, ['Error: something'], []);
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
