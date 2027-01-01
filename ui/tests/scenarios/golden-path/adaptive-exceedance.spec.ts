import { expect, test } from '../../framework/fixtures/senars-app';
import { sendMessage, waitConnected, waitConnectedDirect } from '../../framework/utils/interactions';

/**
 * F3 + F11 + F12: multi-step approvals, steering, abort, learning proposals,
 * delegation and optional cognition on the scripted Adaptive server.
 */
test.skip('F3 — adaptive approvals, steering, learning and delegation @golden', async ({
  page,
  testApi,
  testControl,
}) => {
  test.setTimeout(90_000);
  // SKIPPED: requires the scripted Adaptive server to process messages and
  // produce approval/learning/self-mod proposals. Not available in the current
  // E2E environment; re-enable once the Adaptive server is wired into the test
  // harness (follow-up: S6 hardening).
  await testControl.resetAll();
  await waitConnected(testApi);
  try {
    await waitConnectedDirect(page);
    await page.locator('s-work-status [data-action="agent-menu"]').click();
    await page.locator('s-work-status [data-action="agent-select"]').selectOption('adaptive');
    await sendMessage(page, 'F3 mission');

    await page.locator('s-work-status [data-action="agent-menu"]').click();
    await page.locator('s-work-status [data-action="approvals"]').click();
    const panel = page.locator('s-runs-panel');
    await expect(panel.locator('[data-action="approval-allow"]').first()).toBeVisible({ timeout: 20_000 });
    await panel.locator('[data-action="approval-allow"]').first().click();
    await panel.locator('[data-action="activity-tab"]').click();
    await expect(panel).toContainText('Delivered via send: F3 delivered', { timeout: 20_000 });

    await page.locator('s-work-status [data-action="choose-model"]').click();
    await expect(page.locator('s-provider s-provider-spend')).toContainText('tokens');
    await page.locator('s-provider overlay-header button[aria-label="Close"]').click();

    await panel.locator('[data-action="exceed-tab"]').click();
    await panel.locator('input[aria-label="Feedback note"]').fill('timeout config is too short');
    await panel.locator('[data-action="learning-feedback"]').click();
    await expect(panel.locator('[data-action="proposal-row"]').first()).toContainText('Improve config');
    await panel.locator('[data-action="proposal-reject"]').first().click();
    await expect(panel.locator('[data-action="proposal-row"]').first()).toContainText('rejected');

    await panel.locator('input[aria-label="Patch file"]').fill('packages/agent/src/capabilities/golden_patch.ts');
    await panel.locator('textarea[aria-label="Patch source"]').fill('export const golden = true;\n');
    await panel.locator('[data-action="selfmod-propose"]').click();
    const patchRow = panel.locator('[data-action="proposal-row"]').filter({ hasText: 'golden_patch.ts' });
    await expect(patchRow.locator('[data-action="proposal-shadow"]')).toContainText('shadow CI passed (3/3)');
    await patchRow.locator('[data-action="proposal-apply"]').click();
    await panel.locator('[data-action="approvals-tab"]').click();
    await expect(panel.locator('[data-action="approval-row"]').first()).toContainText('selfmod.apply');
    await panel.locator('[data-action="approval-allow"]').first().click();
    await panel.locator('[data-action="exceed-tab"]').click();
    await expect(panel.locator('[data-action="proposal-row"]').filter({ hasText: 'golden_patch.ts' })).toContainText('applied');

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
