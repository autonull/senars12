/** Lazy module loaders for non-default surfaces, keyed by composition surface id/tag. */
const loaders = new Map<string, () => Promise<unknown>>();

export const registerSurfaceLoader = (
  surfaces: readonly string[],
  loader: () => Promise<unknown>
): void => {
  for (const surface of surfaces) loaders.set(surface, loader);
};

export const loadSurfaceModules = async (surfaces: Iterable<string>): Promise<void> => {
  const pending = new Set<() => Promise<unknown>>();
  for (const surface of surfaces) {
    const loader = loaders.get(surface);
    if (loader) pending.add(loader);
  }
  await Promise.all([...pending].map((loader) => loader()));
};
