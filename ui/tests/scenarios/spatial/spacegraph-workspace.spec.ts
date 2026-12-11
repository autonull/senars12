import { expect, test } from '../../framework/fixtures/senars-app';
import { waitConnected } from '../../framework/utils/interactions';

interface WorkspaceCard {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * N3 residual (ii) live probe: on the SpaceGraph surface the workspace layer
 * must sit on the shared grid with no rect overlaps >15% of the smaller card
 * (the S12 Cytoscape metric, 38 → 0 pairs). SG boot population is
 * intermittently late at baseline, so population polls generously; card
 * positions are then required stable across two reads before measuring.
 */
test('spacegraph workspace cards sit on the grid without overlap', async ({
  page,
  testApi,
  testControl,
}) => {
  await testControl.loadScenario('basic-derivation');
  await waitConnected(testApi);
  await expect.poll(() => testApi.getAllNodeIds(), { timeout: 15_000 }).not.toEqual([]);

  // Renderer switch seam: URL hash (toolbar 3D button removed, modeless paradigm).
  await page.evaluate(() => {
    location.hash = 'renderer=graph-3d';
  });
  await testApi.waitForComponentApi('spacegraph');
  await expect(page.locator('spacegraph-viewport')).toBeVisible({ timeout: 5_000 });

  const readWorkspace = (): Promise<WorkspaceCard[]> =>
    page.evaluate(() => {
      const api = (
        window as unknown as {
          __testApi?: {
            spacegraph?: {
              getAllNodeIds(): string[];
              getNodeData(id: string): Record<string, unknown> | null;
              getNodePosition(id: string): unknown;
            };
          };
        }
      ).__testApi?.spacegraph;
      if (!api) return [];
      const cards: WorkspaceCard[] = [];
      for (const id of api.getAllNodeIds()) {
        const data = api.getNodeData(id);
        if (data?.workspace !== true) continue;
        const p = api.getNodePosition(id) as
          | [number, number, number]
          | { x?: number; y?: number; z?: number }
          | null;
        const x = Array.isArray(p) ? p[0] : (p?.x ?? 0);
        const y = Array.isArray(p) ? p[1] : (p?.y ?? 0);
        cards.push({
          id,
          x,
          y,
          w: Number(data.width ?? 192),
          h: Number(data.height ?? 64),
        });
      }
      return cards;
    });

  await expect
    .poll(async () => (await readWorkspace()).length, { timeout: 30_000 })
    .toBeGreaterThan(0);

  // Settle: two reads 1s apart must agree before measuring (layout may tick).
  let cards = await readWorkspace();
  await expect
    .poll(async () => {
      await page.waitForTimeout(1_000);
      const next = await readWorkspace();
      const stable = JSON.stringify(next) === JSON.stringify(cards);
      cards = next;
      return stable;
    })
    .toBe(true);

  const overlapping: string[] = [];
  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) {
      const a = cards[i]!;
      const b = cards[j]!;
      const overlapW = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
      const overlapH = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
      const area = overlapW * overlapH;
      const smaller = Math.min(a.w * a.h, b.w * b.h);
      if (smaller > 0 && area / smaller > 0.15) overlapping.push(`${a.id}~${b.id}`);
    }
  }
  expect(
    overlapping,
    `${overlapping.length} workspace pairs overlap >15% of ${cards.length} SG cards`
  ).toEqual([]);
});
