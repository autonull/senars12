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
    const find = (root: Document | ShadowRoot, selector: string): HTMLElement | null => {
      const direct = root.querySelector<HTMLElement>(selector);
      if (direct) return direct;
      for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) {
          const found = find(el.shadowRoot, selector);
          if (found) return found;
        }
      }
      return null;
    };
    const composer = find(document, 'senars-composer')?.shadowRoot?.querySelector<HTMLElement>('.send-btn');
    const chrome = find(document, 'app-chrome')?.shadowRoot;
    const commands = chrome?.querySelector<HTMLElement>('button[data-action="palette"]');
    const theme = chrome?.querySelector<HTMLElement>('button[data-action="theme"]');
    return {
      send: composer?.getBoundingClientRect().height ?? 0,
      commands: commands?.getBoundingClientRect().height ?? 0,
      theme: theme?.getBoundingClientRect().height ?? 0,
    };
  });
  expect(sizes.send).toBeGreaterThanOrEqual(28);
  expect(sizes.commands).toBeGreaterThanOrEqual(28);
  expect(sizes.theme).toBeGreaterThanOrEqual(28);
});
