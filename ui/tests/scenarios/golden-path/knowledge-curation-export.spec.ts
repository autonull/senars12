import type { Page } from '@playwright/test';
import { expect, test } from '../../framework/fixtures/senars-app';
import { waitConnected } from '../../framework/utils/interactions';

const claimsSurface = (page: Page) => page.locator('s-knowledge-claims');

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
    const claims = claimsSurface(page);
    await expect(claims).toBeVisible();

    const claim = claims.locator('[data-claim]').first();
    await expect(claim).toBeVisible({ timeout: 20000 });
    await claim.locator('[data-action="inspect-claim"]').click();
    await expect(claims.locator('[data-action="claim-detail"]')).toBeVisible();

    await claims.locator('[data-action="claim-retract"]').click();
    const audit = page.locator('s-knowledge-audit');
    await page.locator('[data-tab-id$="knowledge-audit"], [data-tab-id*="knowledge-audit"]').first().click();
    await expect(audit.locator('[data-action="audit-row"]').first()).toContainText('retract');
    await audit.locator('[data-action="audit-undo"]').first().click();
    await expect(audit.locator('[data-action="audit-row"]').first()).toContainText('undone');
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
    await page.locator('[data-tab-id*="knowledge-metta"]').first().click();
    const metta = page.locator('s-knowledge-metta');
    await expect(metta.locator('[data-metta-atom^="(robin-->bird)"]')).toBeVisible({ timeout: 20000 });
    await metta.locator('[data-action="metta-input"]').fill('(+ 2 3)');
    await metta.locator('[data-action="metta-query"]').click();
    await expect(metta.locator('[data-action="metta-result"]')).toHaveText('5');

    await page.locator('[data-tab-id*="knowledge-notebook"]').first().click();
    const notebook = page.locator('s-knowledge-notebook');
    await expect(notebook.locator('[data-artifact="notebook-brief"]')).toBeVisible({ timeout: 20000 });
    await notebook.locator('[data-action="read-artifact"]').click();
    await expect(notebook.locator('[data-action="artifact-content"]')).toContainText('(robin-->bird)');
    await notebook.locator('[data-action="export-narsese"]').click();
    await expect(notebook.locator('[data-action="artifact-export"]')).toContainText('(robin-->bird).');
    await notebook.locator('[data-action="create-share"]').click();
    await expect(notebook.locator('[data-action="share-url"]')).toContainText('lens=belief');
  } finally {
    await testControl.resetAll();
  }
});
