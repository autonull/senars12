import type { Page } from '@playwright/test';
import { expect, test } from '../../framework/fixtures/senars-app';
import { waitConnected, waitConnectedDirect } from '../../framework/utils/interactions';
import type { TestApiClient } from '../../framework/utils/test-api';

/** Dispatch a layout intent from the page; reports whether it ran. */
const dispatchLayout = async (page: Page, action: string): Promise<boolean> =>
  page.evaluate((id) => {
    const api = (window as Record<string, unknown>).__testApi as
      | { dispatch: (id: string) => boolean }
      | undefined;
    return typeof api?.dispatch === 'function' ? api.dispatch(id) : false;
  }, `workspace.layout.${action}`);

/** Current availability report for a layout action. */
const layoutAvailability = async (
  page: Page,
  action: string
): Promise<{ available: boolean; reason?: string }> =>
  page.evaluate<{ available: boolean; reason?: string }>((id) => {
    const api = (window as Record<string, unknown>).__testApi as
      | {
          intentAvailability: (id: string) => {
            available: boolean;
            reason?: string;
          };
        }
      | undefined;
    return api?.intentAvailability(id) ?? { available: false, reason: 'no test API' };
  }, `workspace.layout.${action}`);

/** Number of pane surface elements currently mounted in the layout host. */
const mountedPanes = (page: Page) => page.locator('[data-pane-id]').count();

const splitRightButton = (page: Page) =>
  page.locator('button[data-layout-action="split-right"]');

/** Wait until the layout host has published its dock context. */
const awaitDockReady = async (page: Page): Promise<void> => {
  await expect
    .poll(() => layoutAvailability(page, 'split-right'), { timeout: 15_000 })
    .toMatchObject({ available: true });
};

/** The dockable default IDE preset (`/` is the grid-based Overview). */
const openDockWorkspace = async (page: Page, testApi: TestApiClient): Promise<void> => {
  await waitConnected(testApi);
  await page.goto('/?preset=workspace');
  await waitConnectedDirect(page);
};

test.describe('Workspace docking (S6) @golden', () => {
  test('layout menu exposes dock actions on desktop', async ({ page, testApi }) => {
    test.setTimeout(90_000);
    await openDockWorkspace(page, testApi);
    await awaitDockReady(page);

    await expect(page.locator('s-layout-menu')).toBeVisible();
    await expect(page.locator('s-layout-menu summary')).toHaveAttribute(
      'aria-label',
      'Layout menu'
    );
    await page.locator('s-layout-menu summary').click();

    // The `dock` item only appears while a pane is floating; everything else
    // is present on desktop (13 of 14 menu items).
    await expect(splitRightButton(page)).toBeVisible();
    await expect(
      page.locator('button[data-layout-action="float"]')
    ).toBeVisible();
    await expect(
      page.locator('button[data-layout-action="popout"]')
    ).toBeVisible();
    await expect(page.locator('button[data-layout-action="dock"]')).toHaveCount(0);

    await expect(page.locator('button[data-layout-action="close"]')).toBeEnabled();
    await expect(page.locator('button[data-layout-action="reset"]')).toBeEnabled();
    // Nothing closed yet, so reopen is disabled.
    await expect(page.locator('button[data-layout-action="reopen"]')).toBeDisabled();

    // Programmatic availability matches the menu.
    expect((await layoutAvailability(page, 'split-right')).available).toBe(true);
    expect((await layoutAvailability(page, 'reopen')).available).toBe(false);
  });

  test('splitting panes grows the layout', async ({ page, testApi }) => {
    test.setTimeout(90_000);
    await openDockWorkspace(page, testApi);
    await awaitDockReady(page);

    const before = await mountedPanes(page);
    expect(before).toBeGreaterThan(0);

    // Via the visible menu: split right, then split down, then split right
    // again. Keyboard shortcuts (Ctrl+Alt+ArrowDown/ArrowRight) dispatch the
    // same intents as these menu items.
    await page.locator('s-layout-menu summary').click();
    await splitRightButton(page).click();
    await expect.poll(() => mountedPanes(page)).toBeGreaterThan(before);
    const afterFirst = await mountedPanes(page);

    // Split again: keyboard shortcuts (Ctrl+Alt+ArrowRight) dispatch the same
    // intent as this menu item.
    await page.locator('s-layout-menu summary').click();
    await splitRightButton(page).click();
    await expect.poll(() => mountedPanes(page)).toBeGreaterThan(afterFirst);
  });

  test('close, reopen and reset restore the default layout', async ({
    page,
    testApi,
  }) => {
    test.setTimeout(90_000);
    await openDockWorkspace(page, testApi);
    await awaitDockReady(page);

    const defaults = await mountedPanes(page);

    await page.locator('s-layout-menu summary').click();
    await splitRightButton(page).click();
    await expect.poll(() => mountedPanes(page)).toBeGreaterThan(defaults);

    // Close the active pane; reopen becomes available.
    expect(await dispatchLayout(page, 'close')).toBe(true);
    expect((await layoutAvailability(page, 'reopen')).available).toBe(true);

    // Reopen it; reopen is exhausted again.
    expect(await dispatchLayout(page, 'reopen')).toBe(true);
    expect((await layoutAvailability(page, 'reopen')).available).toBe(false);

    // Reset restores the preset default layout.
    expect(await dispatchLayout(page, 'reset')).toBe(true);
    await expect.poll(() => mountedPanes(page)).toBe(defaults);
  });

  test('float and dock toggle the active pane', async ({ page, testApi }) => {
    test.setTimeout(90_000);
    await openDockWorkspace(page, testApi);
    await awaitDockReady(page);

    await page.locator('s-layout-menu summary').click();
    await splitRightButton(page).click();
    await expect.poll(() => mountedPanes(page)).toBeGreaterThan(0);

    expect((await layoutAvailability(page, 'float')).available).toBe(true);
    expect(await dispatchLayout(page, 'float')).toBe(true);
    expect((await layoutAvailability(page, 'dock')).available).toBe(true);
    expect((await layoutAvailability(page, 'float')).available).toBe(false);

    expect(await dispatchLayout(page, 'dock')).toBe(true);
    expect((await layoutAvailability(page, 'float')).available).toBe(true);
    expect((await layoutAvailability(page, 'dock')).available).toBe(false);
  });

  test('pop out opens a pop-out window without a second session', async ({
    page,
    testApi,
  }) => {
    test.setTimeout(90_000);
    await openDockWorkspace(page, testApi);
    await awaitDockReady(page);

    await page.locator('s-layout-menu summary').click();
    await splitRightButton(page).click();
    await expect.poll(() => mountedPanes(page)).toBeGreaterThan(0);

    const [popup] = await Promise.all([
      page.waitForEvent('popup', { timeout: 15_000 }),
      dispatchLayout(page, 'popout'),
    ]);
    expect(popup).toBeDefined();
    // Pop-outs open a same-origin view (about:blank inherits the opener origin)
    // of the one session, never a second admission session.
    expect(popup.url()).toMatch(/^about:blank$|^http:\/\/localhost:/);
    await popup.waitForLoadState('domcontentloaded');
    await popup.close();
  });

  test('narrow/touch viewport degrades to tabs without dock controls', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 390, height: 760 });
    await page.goto('/?preset=workspace');
    await waitConnectedDirect(page);

    // Tab host: the menu stays visible, dock targets are filtered out.
    await expect(page.locator('s-layout-menu summary')).toBeVisible();
    await expect(splitRightButton(page)).toHaveCount(0);
    await expect(page.locator('button[data-layout-action="float"]')).toHaveCount(0);
    await expect(page.locator('button[data-layout-action="popout"]')).toHaveCount(0);

    // Availability reports docking as unavailable with a reason.
    await expect
      .poll(() => layoutAvailability(page, 'split-right'), { timeout: 15_000 })
      .toMatchObject({ available: false });
    const split = await layoutAvailability(page, 'split-right');
    expect(split.reason).toMatch(/narrow|touch/);

    // The workspace shell is still reachable and operable.
    await expect(page.locator('s-app-shell')).toBeVisible();
  });
});
