import { expect, test } from '../../framework/fixtures/senars-app';
import {
  chatMessageCount,
  sendMessage,
  waitConnected,
} from '../../framework/utils/interactions';

test('a first message is rendered in the conversation @critical', async ({ page, testApi }) => {
  await testApi.ensureReady();
  await page.goto('/?preset=workspace');
  await waitConnected(testApi);

  await sendMessage(page, '<bird --> animal>.');
  await expect.poll(() => chatMessageCount(testApi)).toBeGreaterThan(0);

  await expect(page.locator('notebook-surface')).toContainText('bird');
});
