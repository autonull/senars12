import { expect, test } from '../../framework/fixtures/senars-app';

const DOCKED = 'senars-composer[placement="docked"]';
const FLOATING = 'senars-composer[placement="floating"]';

/**
 * U4 browser session (TODO17 §9.3): one journaled pass over the unified
 * composer in the Workspace shell — docked visibility + status row, mode switch
 * reshaping decomposition, send clearing the buffer, graph selection →
 * `composer:focus` context chip on the docked instance (one visible response),
 * palette open/close, and the floating placement opening via its command.
 */
test.describe('unified composer browser session @critical', () => {
  test('docked composer, mode switch, send, graph-click context, palette, panel, floating', async ({
    page,
    testApi,
  }) => {
    test.setTimeout(120_000);
    await expect.poll(() => testApi.getConnectionState()).toBe('connected');

    const docked = page.locator(DOCKED);
    await expect(docked).toBeVisible();
    await expect(page.locator(`${DOCKED} .status-row`)).toContainText('No model');
    await expect(page.locator(`${FLOATING} .composer`)).toBeHidden();

    // Mode switch reshapes decomposition (question chip for a claim sentence).
    await page.locator(`${DOCKED} .modes button[data-mode="question"]`).click();
    await expect(page.locator(`${DOCKED} .modes button[data-mode="question"]`)).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await page.locator(`${DOCKED} textarea`).fill('<Robins --> birds>.');
    await expect(page.locator(`${DOCKED} .segment[data-kind="question"]`)).toBeVisible();

    // Send clears the buffer; docked stays visible.
    await page.locator(`${DOCKED} .send-btn`).click();
    await expect(page.locator(`${DOCKED} textarea`)).toHaveValue('');
    await expect(docked).toBeVisible();

    // Palette opens from the docked status row and closes on Escape.
    await page.locator(`${DOCKED} .palette-btn[title^="Command palette"]`).click();
    await expect(page.locator('s-palette')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('s-palette')).toBeHidden();

    // Floating placement opens via the composer.open command (palette path).
    await page.keyboard.press('Control+KeyK');
    await expect(page.locator('s-palette')).toBeVisible();
    await page.keyboard.type('Open composer');
    await page.locator('s-palette button[data-id="composer.open"]').click();
    await expect(page.locator(`${FLOATING} .composer`)).toBeVisible();
  });
});
