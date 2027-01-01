import { expect, test } from '../framework/fixtures/senars-app';
import { VISUAL_CELLS, type VisualContext } from './matrix';

/**
 * Renders every matrix cell through the real boot path, forces a deterministic
 * graph layout, and snapshots the page. Baselines live in `baselines/<project>/`;
 * the custom reporter turns the run into `visual-report.json` for the gallery.
 */
const seedFor = (id: string): number => {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

for (const cell of VISUAL_CELLS) {
  test(cell.id, { annotation: { type: 'group', description: cell.group } }, async ({
    page,
    testControl,
  }) => {
    if (cell.viewport) await page.setViewportSize(cell.viewport);
    await page.addInitScript((seed) => {
      let state = seed || 1;
      Math.random = () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
      };
    }, seedFor(cell.id));

    // Isolation: force the baseline scenario, then load this cell's scenario.
    await testControl.resetAll();
    if (cell.scenario) await testControl.loadScenario(cell.scenario);
    // Freeze the engine before the client boots: the self-analyzer derives on a
    // timer, so pausing only after `settle()` let the graph grow by an amount
    // that depended on how warm the long-lived server was — the same cell drifted
    // between a fresh and a full-suite run. Paused first, a cell captures exactly
    // the scenario's own cycles.
    await testControl.pause();

    await page.goto(`/${cell.hash ?? ''}`);
    await page.reload();

    // Node-count stability does not imply rendered stability: HTML bodies,
    // LoD tiers and fit zoom settle after the count (graph-narrow's pan
    // drifted run-to-run). Wait until sizes + viewport + body budget stop
    // changing; callers re-fit after this so bounds are final.
    const waitViewStable = async () => {
      await page.waitForFunction(
        () => {
          const api = (window as Record<string, unknown>).__testApi as {
            graph?: {
              getRenderedNodeSizes?: () => Array<{ id: string; size: number }>;
              getViewport?: () => { zoom: number; pan: { x: number; y: number } } | null;
              getHtmlBodyBudget?: () => { mounted: number; hidden: number };
            };
          };
          const w = window as unknown as { __viewHash?: string; __viewStable?: number };
          const sizes = api?.graph?.getRenderedNodeSizes?.();
          const view = api?.graph?.getViewport?.();
          const hash = JSON.stringify([
            sizes?.map((s) => [s.id, Math.round(s.size * 100) / 100]) ?? null,
            view
              ? [
                  Math.round(view.zoom * 1000) / 1000,
                  Math.round(view.pan.x * 10) / 10,
                  Math.round(view.pan.y * 10) / 10,
                ]
              : null,
            api?.graph?.getHtmlBodyBudget?.() ?? null,
          ]);
          w.__viewStable = w.__viewHash === hash ? (w.__viewStable ?? 0) + 1 : 0;
          w.__viewHash = hash;
          return (w.__viewStable ?? 0) >= 4;
        },
        { polling: 100, timeout: 15000 }
      );
    };

    const settle = async (layout?: string) => {
      // Ready when the active renderer has data: graph renderers expose a node
      // count, notebook/document views expose projected workspace blocks.
      await page.waitForFunction(
        () => {
          const api = (window as Record<string, unknown>).__testApi as {
            graph?: { getNodeCount?: () => number };
            store?: {
              getState?: (path: string) => { size?: number; blocks?: { size?: number } } | undefined;
            };
          };
          if (Number(api?.graph?.getNodeCount?.() ?? 0) > 0) return true;
          if (Number(api?.store?.getState?.('graphNodes')?.size ?? 0) > 0) return true;
          return Number(api?.store?.getState?.('workspaceGraph')?.blocks?.size ?? 0) > 0;
        },
        { timeout: 15000 }
      );
      // The engine nodes land first; the workspace projection (conversation and
      // derived blocks) arrives after, and a late topology change re-runs the
      // scope's own layout over the one we force below — the source of the
      // `graph-conflict-lens` drift. Wait until the count stops changing.
      await page.waitForFunction(
        () => {
          const api = (window as Record<string, unknown>).__testApi as {
            graph?: { getNodeCount?: () => number };
            store?: {
              getState?: (path: string) => { size?: number; blocks?: { size?: number } } | undefined;
            };
          };
          const w = window as unknown as { __settleCount?: number; __settleStable?: number };
          const count = Math.max(
            Number(api?.graph?.getNodeCount?.() ?? 0),
            Number(api?.store?.getState?.('graphNodes')?.size ?? 0),
            Number(api?.store?.getState?.('workspaceGraph')?.blocks?.size ?? 0)
          );
          w.__settleStable = w.__settleCount === count ? (w.__settleStable ?? 0) + 1 : 0;
          w.__settleCount = count;
          return count > 0 && (w.__settleStable ?? 0) >= 4;
        },
        { polling: 100, timeout: 15000 }
      );
      // Text metrics (and therefore node sizing / layout bounds) must not race
      // font loading, or the fit shifts between runs.
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(
        (name) =>
          (
            (window as Record<string, unknown>).__testApi as {
              graph?: { setLayout?: (n: string) => void };
            }
          )?.graph?.setLayout?.(name),
        layout ?? cell.layout ?? 'cose'
      );
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(null))));
      await page.waitForTimeout(500);
      // Re-fit once at settled bounds: the first fit can precede late HTML
      // body measurement, shifting pan between runs (graph-narrow).
      await waitViewStable();
      await page.evaluate(
        (name) =>
          (
            (window as Record<string, unknown>).__testApi as {
              graph?: { setLayout?: (n: string) => void };
            }
          )?.graph?.setLayout?.(name),
        layout ?? cell.layout ?? 'cose'
      );
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(null))));
      await page.waitForTimeout(500);
      await waitViewStable();
    };

    const ctx: VisualContext = { page, control: testControl, settle };
    await settle();
    await cell.prepare?.(ctx);
    await page.waitForTimeout(500);

    await waitViewStable();

    // Flag a tile whose page rendered a view-host error, so the gallery can hold
    // it back instead of shipping a broken screenshot. `getByText` pierces shadow
    // DOM, so it sees the error even inside a surface.
    const renderErrors = await page.getByText('No view adapter for this shape').count();
    if (renderErrors > 0) {
      test.info().annotations.push({
        type: 'render-error',
        description: `${renderErrors} unrendered view(s)`,
      });
    }
    // A view-adapter miss is a rendering defect, never a baseline: fail here so
    // an error screenshot cannot be enshrined (or masked by the pixel budget).
    expect(renderErrors, 'unrendered view(s): No view adapter for this shape').toBe(0);

    // Pixel baselines are opt-in (VISUAL_PIXEL=1): semantic gates, the view-adapter
    // check above, legibility.spec.ts and the craft/design suites are authoritative;
    // exact screenshots stall intentional UI iteration (TODO.iter.1.md §8).
    if (process.env.VISUAL_PIXEL === '1') {
      await expect(page).toHaveScreenshot(`${cell.id}.png`, {
        mask: (cell.mask ?? []).map((selector) => page.locator(selector)),
        maskColor: '#12141a',
      });

    }
  });
}
