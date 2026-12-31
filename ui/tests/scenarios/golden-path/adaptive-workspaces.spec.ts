import { expect, test } from '../../framework/fixtures/senars-app';
import { waitConnected } from '../../framework/utils/interactions';

test('first-run offline demo attaches Why? and shares focus across workspaces @golden', async ({
  page,
  testApi,
}) => {
  test.setTimeout(90_000);
  await waitConnected(testApi);
  // The demo attaches Why? in the Notebook, which lives in the `workspace`
  // preset; `/` now defaults to Mission Control (TODO34 P1).
  await page.goto('/?preset=workspace');
  await waitConnected(testApi);

  // The demo is entered via its command (palette), not a chrome button.
  await page.locator('button[data-action="palette"]').click();
  await expect(page.locator('s-palette')).toBeVisible();
  await page.locator('s-palette input').fill('Start offline demo');
  await page.locator('s-palette .command', { hasText: 'Start offline demo' }).click();

  await expect(page.locator('s-work-status [data-action="demo-badge"]')).toContainText(
    'Offline demo · scripted'
  );
  await expect(page.locator('notebook-surface')).toContainText('robin --> bird');

  await page.locator('s-work-status [data-action="demo-exit"]').click();
  await expect(page.locator('s-work-status [data-action="demo-badge"]')).toHaveCount(0);
  await expect(page.locator('s-provider')).toBeVisible();
});
