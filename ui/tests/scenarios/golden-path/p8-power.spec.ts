import { expect, test } from '../../framework/fixtures/senars-app';
import { waitConnected, waitConnectedDirect } from '../../framework/utils/interactions';

test('P8.3 — curation undo/redo and opt-in telemetry @golden', async ({
  page,
  testApi,
  testControl,
}) => {
  test.setTimeout(90_000);
  await testControl.resetAll();
  await waitConnected(testApi);
  await page.goto('/');
  await waitConnectedDirect(page);

  await page.locator('s-work-status [data-action="panels"]').click();
  await page.locator('s-unified-drawer [role="tab"]', { hasText: 'Knowledge' }).click();
  const panel = page.locator('s-unified-drawer s-knowledge-panel');
  await expect(panel).toBeVisible();

  const claim = panel.locator('[data-claim]').first();
  await expect(claim).toBeVisible({ timeout: 20000 });
  await claim.locator('[data-action="inspect-claim"]').click();
  await expect(panel.locator('[data-action="claim-detail"]')).toBeVisible();

  await panel.locator('[data-action="claim-retract"]').click();
  await expect(panel.locator('[data-action="audit-row"]').first()).toContainText('retract');
  await panel.locator('[data-action="audit-undo"]').first().click();
  await expect(panel.locator('[data-action="audit-row"]').first()).toContainText('undone');
  await panel.locator('[data-action="audit-redo"]').first().click();
  await expect(panel.locator('[data-action="audit-row"]').first()).not.toContainText('undone');

  // Live telemetry surface is off by default and opt-in from the HUD.
  const toggle = page.locator('s-space-hud [data-action="telemetry-toggle"]');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  const before = await page.evaluate(
    () =>
      (window as unknown as { __testApi?: { spacegraph?: { getAllNodeIds?: () => string[] } } })
        .__testApi?.spacegraph?.getAllNodeIds?.() ?? []
  );
  expect(before.some((id) => id.startsWith('telemetry:'))).toBe(false);

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect
    .poll(async () =>
      page.evaluate(
        () =>
          (window as unknown as { __testApi?: { spacegraph?: { getAllNodeIds?: () => string[] } } })
            .__testApi?.spacegraph?.getAllNodeIds?.() ?? []
      )
    )
    .toContain('telemetry:rate');
});
