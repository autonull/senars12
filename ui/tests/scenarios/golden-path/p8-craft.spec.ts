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
  // `/` defaults to Mission Control (TODO34 P1), whose scoped graph view does
  // not sync focus into the URL; the global workspace graph still does.
  await page.goto('/?preset=workspace');
  await waitConnectedDirect(page);

  // Every canvas node is reachable from the keyboard mirror.
  const options = page.locator(
    '[role="group"][aria-label="Graph contents"] [role="option"]'
  );
  await expect.poll(() => options.count()).toBeGreaterThan(0);
  await options.first().focus();
  await expect(options.first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/focus=/);

  // Interactive controls meet the 28px target floor. data-action attributes are
  // the stable test seams; Playwright pierces open shadow roots. Theme/density
  // live in the appearance menu (progressive disclosure) — open it first.
  await page.locator('[data-action="appearance-menu"]').click();
  const sizes = await page.evaluate(() => {
    const find = (root: Document | ShadowRoot, selector: string): HTMLElement | null => {
      const direct = root.querySelector(selector);
      if (direct) return direct;
      for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) {
          const found = find(el.shadowRoot, selector);
          if (found) return found;
        }
      }
      return null;
    };
    const box = (el: HTMLElement | null) => (el ? el.offsetHeight : 0);
    return {
      send: box(find(document, '[data-action="composer-send"]')),
      commands: box(find(document, 'button[data-action="palette"]')),
      theme: box(find(document, 'button[data-action="theme"]')),
    };
  });
  expect(sizes.send).toBeGreaterThanOrEqual(28);
  expect(sizes.commands).toBeGreaterThanOrEqual(28);
  expect(sizes.theme).toBeGreaterThanOrEqual(28);
});
