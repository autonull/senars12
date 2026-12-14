/**
 * Bounded-concurrency worker pool shared by the script runners
 * (`verify.ts` step lanes, `examples-check.ts` golden fixtures): `jobs`
 * workers drain the item queue, results land in declaration order so
 * consumers replay deterministically regardless of completion order.
 * One pool, measured identically — a script-local copy drifts on
 * ordering/edge semantics (empty input, jobs > items).
 */
export const runBounded = async <T, R>(
  items: readonly T[],
  jobs: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> => {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(Math.max(1, jobs), items.length) }, async () => {
    for (;;) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await fn(items[index]!, index);
    }
  });
  await Promise.all(workers);
  return results;
};
