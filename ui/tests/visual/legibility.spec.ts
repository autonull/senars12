import { expect, test } from '../framework/fixtures/senars-app';

type GraphProbe = {
  graph?: {
    getNodeCount?: () => number;
    setLayout?: (name: string, opts?: { fit?: boolean }) => void;
    getViewport?: () => { zoom: number } | null;
    getRenderedNodeSizes?: () => Array<{ id: string; size: number }>;
  };
};

/**
 * T.4 — the rest-state legibility assertion (S14 overview contract). The default
 * graph view shows the WHOLE graph at rest: after the layout fit settles, the
 * zoom sits at the fit zoom (never a legible-lift crop that strands content
 * offscreen) and every rendered node is a visible glyph, not a speck. Detail
 * (labels, bodies) arrives on zoom via the LoD tiers + min-zoomed-font-size.
 */
test('default graph view is a readable overview', async ({ page, testControl }) => {
  await testControl.resetAll();
  await testControl.pause();
  await page.goto('/#panels=none');
  await page.reload();

  await page.waitForFunction(
    () =>
      Number(
        (window as unknown as { __testApi?: GraphProbe }).__testApi?.graph?.getNodeCount?.() ?? 0
      ) > 0,
    { timeout: 15000 }
  );
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() =>
    (window as unknown as { __testApi?: GraphProbe }).__testApi?.graph?.setLayout?.(
      'breadthfirst',
      { fit: true }
    )
  );

  // Wait for the fit to complete: RAF + timeout, then wait for zoom to stabilize
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(null))));
  await page.waitForTimeout(1000);

  // The fit settles at the overview zoom for this graph (measured 0.31 under
  // the seeded bootstrap scenario) — wait until it lands in that band.
  await page.waitForFunction(
    () => {
      const graph = (window as unknown as { __testApi?: GraphProbe }).__testApi?.graph;
      const vp = graph?.getViewport?.();
      return vp !== null && vp.zoom >= 0.25;
    },
    { timeout: 30000, polling: 200 }
  );

  const { viewport, sizes } = await page.evaluate(() => {
    const graph = (window as unknown as { __testApi?: GraphProbe }).__testApi?.graph;
    return {
      viewport: graph?.getViewport?.() ?? null,
      sizes: graph?.getRenderedNodeSizes?.() ?? [],
    };
  });

  expect(viewport).not.toBeNull();
  expect(viewport?.zoom ?? 0).toBeGreaterThanOrEqual(0.25);
  expect(sizes.length).toBeGreaterThan(0);
  for (const { id, size } of sizes) {
    expect(size, `node ${id} renders at ${size.toFixed(1)}px`).toBeGreaterThanOrEqual(8);
  }
});
