import { expect, test } from '../../framework/fixtures/senars-app';
import {
  chatMessageCount,
  sendMessage,
  waitConnected,
} from '../../framework/utils/interactions';

test('many sequential messages accumulate without loss @critical', async ({ page, testApi }) => {
  await testApi.ensureReady();
  await page.goto('/?preset=workspace');
  await waitConnected(testApi);

  for (let i = 0; i < 10; i++) await sendMessage(page, `<m${i} --> m${i}>.`);

  await expect.poll(() => chatMessageCount(testApi)).toBeGreaterThanOrEqual(10);
  await expect(page.locator('notebook-surface .block[data-kind="turn"][data-role="user"]')).toHaveCount(10);
  expect(await testApi.getConnectionState()).toBe('connected');
});
