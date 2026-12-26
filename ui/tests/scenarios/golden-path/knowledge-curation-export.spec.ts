import { expect, test } from '../../framework/fixtures/senars-app';
import { waitConnected } from '../../framework/utils/interactions';

/**
 * F5 + F10: curation with audit/undo, MeTTa browse, notebook export and share.
 * Runs against the deterministic NAR backend with no LM credentials.
 */
test('F5 — claim curation is audited and undone @golden', async ({
  page,
  testApi,
  testControl,
}) => {
  test.setTimeout(90_000);
  await testControl.resetAll();
  await waitConnected(testApi);

  try {
  await page.goto('/apps/explore/');
  await waitConnected(testApi);
  await expect(page.locator('s-workspace-switcher').getByRole('tab', { name: 'Knowledge' })).toHaveAttribute('aria-selected', 'true');
  await page.locator('[data-action="knowledge"]').click();
  const panel = page.locator('s-knowledge-panel');
  await expect(panel).toBeVisible();

  const claim = panel.locator('[data-claim]').first();
  await expect(claim).toBeVisible({ timeout: 20000 });
  await claim.locator('[data-action="inspect-claim"]').click();
  await expect(panel.locator('[data-action="claim-detail"]')).toBeVisible();

  await panel.locator('[data-action="claim-retract"]').click();
  await expect(panel.locator('[data-action="audit-row"]').first()).toContainText('retract');
  await panel.locator('[data-action="audit-undo"]').first().click();
  await expect(panel.locator('[data-action="audit-row"]').first()).toContainText('undone');
  } finally {
    await testControl.resetAll();
  }
});

test('F10 — MeTTa browse, notebook export and share link restore view @golden', async ({
  page,
  testApi,
  testControl,
}) => {
  test.setTimeout(90_000);
  await testControl.resetAll();
  await waitConnected(testApi);
  try {
  await page.goto('/apps/explore/');
  await waitConnected(testApi);
  await page.locator('[data-action="knowledge"]').click();
  const panel = page.locator('s-knowledge-panel');
  await expect(panel).toBeVisible();

  await panel.locator('[data-action="tab-metta"]').click();
  await expect(panel.locator('[data-metta-atom^="(robin-->bird)"]')).toBeVisible({ timeout: 20000 });
  await panel.locator('[data-action="metta-input"]').fill('(+ 2 3)');
  await panel.locator('[data-action="metta-query"]').click();
  await expect(panel.locator('[data-action="metta-result"]')).toHaveText('5');

  await panel.locator('[data-action="tab-notebook"]').click();
  await expect(panel.locator('[data-artifact="notebook-brief"]')).toBeVisible({ timeout: 20000 });
  await panel.locator('[data-action="read-artifact"]').click();
  await expect(panel.locator('[data-action="artifact-content"]')).toContainText('(robin-->bird)');
  await panel.locator('[data-action="export-narsese"]').click();
  await expect(panel.locator('[data-action="artifact-export"]')).toContainText('(robin-->bird).');
  await panel.locator('[data-action="create-share"]').click();
  await expect(panel.locator('[data-action="share-url"]')).toContainText('lens=belief');
  } finally {
    await testControl.resetAll();
  }
});
