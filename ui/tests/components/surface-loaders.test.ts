import { describe, expect, it, vi } from 'vitest';
import { loadSurfaceModules, registerSurfaceLoader } from '../../src/client/core/surface-loaders';

describe('surface loaders', () => {
  it('loads each registered loader once per surface set', async () => {
    const loader = vi.fn(async () => {});
    registerSurfaceLoader(['lazy-surface-a', 'lazy-surface-b'], loader);
    await loadSurfaceModules(['lazy-surface-a', 'lazy-surface-b', 'unknown-surface']);
    expect(loader).toHaveBeenCalledTimes(1);
  });
});
