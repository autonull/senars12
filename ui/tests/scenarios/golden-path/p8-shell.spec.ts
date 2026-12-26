import { expect, test } from '../../framework/fixtures/senars-app';
import { waitConnected, waitConnectedDirect } from '../../framework/utils/interactions';

test('P8.6 — configurable shell presets and classic workspace tabs @golden', async ({
  page,
  testApi,
  testControl,
}) => {
  test.setTimeout(90_000);
  await testControl.resetAll();
  await waitConnected(testApi);
  await page.goto('/');
  await waitConnectedDirect(page);

  // Default unified shell: wordmark, floating HUD and no workspace tabs.
  await expect(page.locator('app-layout .wordmark')).toBeVisible();
  await expect(page.locator('s-space-hud')).toBeVisible();
  await expect(page.locator('app-layout .shell-tabs')).toHaveCount(0);

  // Live preset switch from the palette (no reload).
  await page.keyboard.press('Control+KeyK');
  await expect(page.locator('s-palette')).toBeVisible();
  await page.locator('s-palette button[data-id="view.shell.classic"]').click();
  await expect(page.locator('app-layout .shell-tabs')).toBeVisible();
  await expect(page.locator('graph-toolbar')).toBeVisible();
  await expect(page.locator('s-space-hud')).toHaveCount(0);

  // Classic workspace tabs open the shared drawer on the matching section.
  await page.locator('app-layout .shell-tab[data-workspace="knowledge"]').click();
  await expect(page.locator('s-unified-drawer')).toBeVisible();
  await expect(
    page.locator('s-unified-drawer [role="tab"][data-section="knowledge"]')
  ).toHaveAttribute('aria-selected', 'true');

  // URL-configured presets restore chrome without touching source.
  await page.goto('/#shell=focus');
  await page.reload();
  await waitConnectedDirect(page);
  await expect(page.locator('app-layout .wordmark')).toHaveCount(0);
  await expect(page.locator('app-layout .shell-tabs')).toHaveCount(0);
  await expect(page.locator('graph-toolbar')).toHaveCount(0);
  await expect(page.locator('s-space-hud')).toBeVisible();
  await expect(page.locator('app-layout .bottom-area')).toHaveAttribute('data-composer', 'overlay');

  await page.goto('/#shell=chat');
  await page.reload();
  await waitConnectedDirect(page);
  const drawer = page.locator('s-unified-drawer');
  await expect(drawer).toBeVisible();
  await expect(drawer).toHaveAttribute('data-side', 'left');
  await expect(page.locator('app-layout .wordmark')).toHaveCount(0);
});
