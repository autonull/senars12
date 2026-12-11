import { expect, test } from '../framework/fixtures/senars-app';

type GraphProbe = {
  graph?: {
    getNodeCount?: () => number;
    setLayout?: (name: string, opts?: { fit?: boolean }) => void;
    setZoom?: (level: number) => void;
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

  // N5 chrome truth (TODO19): the toolbar must name the model state it
  // displays — zoom-% equals the settled cy zoom, and the layout select names
  // the layout forced above. Poll: the zoom publish is trailing-throttled, so
  // the label lands a beat after the zoom itself (S5 stale-10% class). The
  // burst below manufactures that class deterministically: three zooms inside
  // one throttle window ending far from the leading value — a leading-only
  // publish strands the label on the first value and this poll goes red.
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    const graph = (window as unknown as { __testApi?: GraphProbe }).__testApi?.graph;
    graph?.setZoom?.(0.5);
    graph?.setZoom?.(0.9);
    graph?.setZoom?.(0.3);
  });
  await expect
    .poll(
      async () => {
        const zoom = await page.evaluate(
          () =>
            (
              window as unknown as { __testApi?: GraphProbe }
            ).__testApi?.graph?.getViewport?.()?.zoom ?? 0
        );
        const pct = (
          await page.locator('graph-toolbar').locator('.zoom-pct').first().innerText()
        ).trim();
        return pct === `${Math.round(zoom * 100)}%` ? pct : `mismatch:${pct} vs ${zoom}`;
      },
      { timeout: 15000 }
    )
    .toMatch(/^\d+%$/);
  await expect
    .poll(
      async () =>
        page.locator('graph-toolbar').locator('select.layout-select').inputValue(),
      { timeout: 15000 }
    )
    .toBe('breadthfirst');
});
