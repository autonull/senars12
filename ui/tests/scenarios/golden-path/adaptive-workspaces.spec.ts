import { expect, test } from '../../framework/fixtures/senars-app';
import { openPanels, waitConnected, waitConnectedDirect } from '../../framework/utils/interactions';

test('first-run offline demo attaches Why? and shares focus across workspaces @golden', async ({
  page,
  testApi,
}) => {
  test.setTimeout(90_000);
  await waitConnected(testApi);
  await openPanels(page, ['chat']);
  await waitConnectedDirect(page);

  const demoButton = page.getByRole('button', { name: 'Try offline demo' });
  await expect(demoButton).toBeVisible();
  await demoButton.click();

  await expect(page.locator('s-work-status [data-action="demo-badge"]')).toContainText(
    'Offline demo · scripted'
  );
  const answer = page.locator('chat-history-panel .message', {
    has: page.locator('.msg-body.agent'),
  });
  await expect(answer).toContainText('robin --> bird');
  const why = answer.locator('[data-action="why"]');
  await expect(why).toBeVisible();
  await why.click();
  await expect(page.locator('s-explain')).toBeVisible();

  const switcher = page.locator('s-workspace-switcher');
  await expect(switcher.getByRole('tab')).toHaveCount(3);
  await expect(switcher.getByRole('tab', { name: 'Work' })).toHaveAttribute('aria-selected', 'true');

  await answer.locator('[data-action="show-in-graph"]').click();
  await expect(page).toHaveURL(/\/apps\/explore\//);
  await expect(page.locator('s-workspace-switcher').getByRole('tab', { name: 'Knowledge' })).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/focus=/);

  await page.locator('s-work-status [data-action="demo-exit"]').click();
  await expect(page.locator('s-work-status [data-action="demo-badge"]')).toHaveCount(0);
  await expect(page.locator('s-provider')).toBeVisible();
});
