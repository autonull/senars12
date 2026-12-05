import '@testing-library/jest-dom';
import { cleanup } from '@testing-library/dom';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, value: 100 });
Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 100 });
Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', {
  configurable: true,
  value: vi.fn(() => ({ width: 100, height: 100, top: 0, left: 0, right: 100, bottom: 100 })),
});