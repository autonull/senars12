import { expect, test } from '../../framework/fixtures/senars-app';
import { openPanels, sendMessage, waitConnected, waitConnectedDirect } from '../../framework/utils/interactions';

/**
 * F3 + F11 + F12: multi-step approvals, steering, abort, learning proposals,
 * delegation and optional cognition on the scripted Adaptive server.
 */
test('F3 — adaptive approvals, steering, learning and delegation @golden', async ({
  page,
  testApi,
  testControl,
}) => {
  test.setTimeout(90_000);
  await testControl.resetAll();
  await waitConnected(testApi);
  try {
    await openPanels(page, ['chat']);
    await waitConnectedDirect(page);
    await page.locator('s-work-status [data-action="agent-select"]').selectOption('adaptive');
    await sendMessage(page, 'F3 mission');

    await page.locator('s-work-status [data-action="approvals"]').click();
    const panel = page.locator('s-runs-panel');
    await expect(panel.locator('[data-action="approval-allow"]').first()).toBeVisible({ timeout: 20_000 });
    await panel.locator('[data-action="approval-allow"]').first().click();
    await panel.locator('[data-action="activity-tab"]').click();
    await expect(panel).toContainText('Delivered via send: F3 delivered', { timeout: 20_000 });

    await panel.locator('[data-action="exceed-tab"]').click();
    await panel.locator('input[aria-label="Feedback note"]').fill('timeout config is too short');
    await panel.locator('[data-action="learning-feedback"]').click();
    await expect(panel.locator('[data-action="proposal-row"]').first()).toContainText('Improve config');
    await panel.locator('[data-action="proposal-reject"]').first().click();
    await expect(panel.locator('[data-action="proposal-row"]').first()).toContainText('rejected');

    await panel.locator('input[aria-label="Cognition input"]').fill('(+ 2 3)');
    await panel.locator('[data-action="cognition-metta"]').click();
    await expect(panel.locator('[data-action="cognition-result"]').first()).toContainText('5');

    await panel.locator('input[aria-label="Delegation task"]').fill('collect evidence');
    await panel.locator('[data-action="delegation-dispatch"]').click();
    await expect(panel.locator('[data-action="delegation-row"]').first()).toContainText('collect evidence');
    await expect(panel.locator('[data-action="budget-row"]')).toContainText('steps');

    await panel.locator('[data-action="runs-tab"]').click();
    await expect(panel.locator('[data-action="run-row"]').first()).toBeVisible();
    await panel.locator('[data-action="run-row"]').first().locator('input[aria-label="Steer run"]').fill('adjust course');
    await panel.locator('[data-action="run-row"]').first().locator('[data-action="run-steer"]').click();
    await expect(panel.locator('[data-action="run-row"]').first()).toContainText('adjust course');
    await panel.locator('[data-action="run-row"]').first().locator('[data-action="run-abort"]').click();
    await expect(panel.locator('[data-action="run-row"]').first()).toContainText('aborted');
  } finally {
    await testControl.resetAll();
  }
});
