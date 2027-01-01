import { expect, test } from '../../framework/fixtures/senars-app';
import { waitConnectedDirect } from '../../framework/utils/interactions';

// TODO34 P1 acceptance Q1 flow on the new default screen: `/` opens Overview,
// the docked composer admits a belief, and it lands on the graph.
test('mission control: docked composer admits a belief into the graph @golden', async ({
  page,
  testApi,
  testControl,
}) => {
  test.setTimeout(90_000);
  await testControl.resetAll();
  await page.goto('/');
  await waitConnectedDirect(page);

  await expect(page.locator('s-status-rail')).toBeVisible();
  await expect(page.locator('s-status-rail')).toContainText('Cycles');
  await expect(page.locator('s-glyph-rail [data-rail-toggle]')).toBeVisible();
  await page.locator('s-glyph-rail [data-rail-toggle]').click();
  // TODO35 P2: the rail echoes the lens; the graph pane toolbar owns it.
  await expect(page.locator('s-glyph-rail [data-active-lens="belief"]')).toBeVisible();
  await expect(page.locator('s-glyph-rail [data-lens]')).toHaveCount(0);

  const composer = page.locator('senars-composer[placement="docked"]');
  await expect(composer.locator('textarea')).toBeVisible();
  await composer.locator('.modes button[data-mode="believe"]').click();
  await composer.locator('textarea').fill('<robin --> bird>.');
  await composer.locator('.send-btn').click();

  // The Overview graph shows derivation claims; belief admission is proven by
  // the engine's concept store gaining the term.
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const api = (window as Record<string, unknown>).__testApi as {
            store?: { getState?: (path: string) => Map<string, unknown> | undefined };
          };
          return api.store?.getState?.('graphNodes')?.has('(robin-->bird)') ?? false;
        }),
      { timeout: 30000 }
    )
    .toBe(true);
});
