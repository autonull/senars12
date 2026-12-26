import { expect, test } from '../../framework/fixtures/senars-app';
import { waitConnected, waitConnectedDirect } from '../../framework/utils/interactions';

test('P8.1 — default framing, capability index and trail permalink round-trip @golden', async ({
  page,
  testApi,
  testControl,
}) => {
  test.setTimeout(90_000);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await testControl.resetAll();
  await waitConnected(testApi);
  await page.goto('/');
  await waitConnectedDirect(page);

  // Default entry: floating HUD is reachable and the page has no horizontal overflow.
  const hud = page.locator('s-space-hud');
  await expect(hud).toBeVisible();
  await expect(hud.getByRole('button', { name: 'Fit' })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  ).toBe(true);

  // One-click reach to every capability through the drawer's searchable index.
  await page.locator('s-work-status [data-action="panels"]').click();
  const drawer = page.locator('s-unified-drawer');
  await expect(drawer).toBeVisible();
  await drawer.locator('[data-action="drawer-index"]').click();
  const input = drawer.locator('.capability-index input');
  await input.fill('knowledge');
  await expect(drawer.locator('[role="option"][data-id="panel.knowledge"]')).toBeVisible();
  await drawer.locator('[role="option"][data-id="panel.knowledge"]').click();
  await expect(drawer.locator('[role="tab"][data-section="knowledge"]')).toHaveAttribute(
    'aria-selected',
    'true'
  );

  // Focus trail: the labeled offline demo pushes a focus and Back returns to mind.
  await page.locator('s-work-status [data-action="try-demo"]').click();
  await expect(page.locator('s-work-status [data-action="demo-badge"]')).toContainText(
    'Offline demo · scripted'
  );
  await expect(hud.locator('[data-action="focus-trail"]')).toHaveCount(2);
  await hud.locator('[data-action="focus-back"]').click();
  await expect(hud.locator('[data-action="focus-trail"]')).toHaveCount(1);

  // Full-state permalink restores focus, zoom/center and drawer section.
  await drawer.locator('[data-action="drawer-copy-link"]').click();
  await expect
    .poll(async () => page.evaluate(() => navigator.clipboard.readText()))
    .toMatch(/drawer=knowledge/);
  const link = await page.evaluate(() => navigator.clipboard.readText());
  await page.goto(link);
  await waitConnectedDirect(page);
  await expect(page.locator('s-unified-drawer')).toBeVisible();
  await expect(page.locator('s-unified-drawer [role="tab"][data-section="knowledge"]')).toHaveAttribute(
    'aria-selected',
    'true'
  );
  await expect(page).toHaveURL(/viewport=/);
});
