import { expect, test } from '../../framework/fixtures/senars-app';
import { waitConnected, waitConnectedDirect } from '../../framework/utils/interactions';

test('P8.4 — DOM-aware minimap, hover magnifier and lasso @golden', async ({
  page,
  testApi,
  testControl,
}) => {
  test.setTimeout(90_000);
  await testControl.resetAll();
  await waitConnected(testApi);
  await page.goto('/');
  await waitConnectedDirect(page);

  const canvas = page.locator('spacegraph-viewport #sg-container');
  await expect(canvas).toBeVisible();
  await expect(page.locator('graph-minimap canvas')).toBeHidden();

  // DOM-aware minimap: opt-in from the HUD, driven by real node/card snapshots.
  await page.locator('s-space-hud button[title="Toggle minimap"]').click();
  const minimap = page.locator('graph-minimap canvas');
  await expect(minimap).toBeVisible();
  const mapBox = await minimap.boundingBox();
  expect(mapBox?.width).toBeGreaterThan(0);
  await page.mouse.move(mapBox!.x + 40, mapBox!.y + 40);
  await page.mouse.down();
  await page.mouse.move(mapBox!.x + 90, mapBox!.y + 90, { steps: 3 });
  await page.mouse.up();

  // Hover magnifier: opt-in and renders magnified DOM cards near the pointer.
  const peekToggle = page.locator('s-space-hud [data-action="peek-toggle"]');
  await peekToggle.click();
  await expect(peekToggle).toHaveAttribute('aria-pressed', 'true');
  const box = await canvas.boundingBox();
  await page.mouse.move(box!.x + box!.width * 0.5, box!.y + box!.height * 0.5);
  await expect(page.locator('spacegraph-viewport .peek-lens')).toBeVisible();
  await peekToggle.click();
  await expect(page.locator('spacegraph-viewport .peek-lens')).toBeHidden();

  // Lasso scope: drag a selection region over the canvas.
  const lassoToggle = page.locator('s-space-hud [data-action="lasso-toggle"]');
  await lassoToggle.click();
  await expect(lassoToggle).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(box!.x + box!.width * 0.3, box!.y + box!.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width * 0.7, box!.y + box!.height * 0.3, { steps: 4 });
  await page.mouse.move(box!.x + box!.width * 0.7, box!.y + box!.height * 0.7, { steps: 4 });
  await expect(page.locator('spacegraph-viewport svg.lasso path')).toBeVisible();
  await page.mouse.up();
  await expect(page.locator('spacegraph-viewport svg.lasso path')).toBeHidden();
  await lassoToggle.click();
});
