import { expect, test } from '../../framework/fixtures/senars-app';
import { waitConnected, waitConnectedDirect } from '../../framework/utils/interactions';

test('P8.2 — keyboard-reachable graph contents and craft target sizes @golden', async ({
  page,
  testApi,
  testControl,
}) => {
  test.setTimeout(90_000);
  await testControl.resetAll();
  await waitConnected(testApi);
  await page.goto('/');
  await waitConnectedDirect(page);

  // Every canvas node is reachable from the keyboard mirror.
  const options = page.locator(
    'spacegraph-viewport [role="group"][aria-label="Graph contents"] [role="option"]'
  );
  await expect.poll(() => options.count()).toBeGreaterThan(0);
  await options.first().focus();
  await expect(options.first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/focus=/);

  // Interactive controls meet the 28px target floor.
  const sizes = await page.evaluate(() => {
    const shell = document.querySelector('app-layout')?.shadowRoot;
    const docked = shell
      ?.querySelector('senars-composer[placement="docked"]')
      ?.shadowRoot;
    const composer = docked?.querySelector<HTMLElement>('.send-btn');
    const hud = shell
      ?.querySelector('s-space-hud')
      ?.shadowRoot?.querySelector<HTMLElement>('button[data-action="focus-back"]');
    const palette = docked?.querySelector<HTMLElement>('.palette-btn');
    return {
      send: composer?.getBoundingClientRect().height ?? 0,
      hud: hud?.getBoundingClientRect().height ?? 0,
      palette: palette?.getBoundingClientRect().height ?? 0,
    };
  });
  expect(sizes.send).toBeGreaterThanOrEqual(28);
  expect(sizes.hud).toBeGreaterThanOrEqual(28);
  expect(sizes.palette).toBeGreaterThanOrEqual(28);
});
