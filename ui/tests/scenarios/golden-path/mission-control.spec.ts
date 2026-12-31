import { expect, test } from '../../framework/fixtures/senars-app';
import { waitConnectedDirect } from '../../framework/utils/interactions';

// TODO34 P1 acceptance Q1 flow on the new default screen: `/` opens Mission
// Control, the floating composer admits a belief, and it lands on the graph.
test('mission control: floating composer admits a belief into the graph @golden', async ({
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
  await expect(page.locator('s-glyph-rail [data-lens="belief"]')).toHaveAttribute('aria-checked', 'true');

  const composer = page.locator('senars-composer[placement="floating"]');
  await expect(composer.locator('textarea')).toBeVisible();
  await composer.locator('.modes button[data-mode="believe"]').click();
  await composer.locator('textarea').fill('<robin --> bird>.');
  await composer.locator('.send-btn').click();

  await expect.poll(() => testApi.getAllNodeIds(), { timeout: 30000 }).toContain('(robin-->bird)');
});
