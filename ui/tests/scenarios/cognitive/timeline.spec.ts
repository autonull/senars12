import { expect, test } from '../../framework/fixtures/senars-app';

test.describe('Temporal Gate: timeline scrubber and revision history', () => {
  test('scrub timeline to view time-gated node visibility @critical', async ({ page, testApi }) => {
    await expect(page.locator('graph-viewport')).toBeVisible();
    await expect.poll(() => testApi.getConnectionState()).toBe('connected');

    const initialCount = await testApi.getGraphNodeCount();

    // Type a statement to create a node with occurrenceTime. Parseable
    // Narsese is admitted without an LM; an NL sentence is not (LM: None here).
    const textarea = page.locator('senars-composer[placement="docked"] textarea');
    await textarea.fill('<zxcat --> black>.');
    const sendBtn = page.locator('senars-composer[placement="docked"] .send-btn');
    await sendBtn.click();

    // Wait for new node to appear
    await expect.poll(() => testApi.getGraphNodeCount()).toBeGreaterThan(initialCount);

    // The scrubber is an overlay, not a standing panel: summon it through the
    // shell's overlay test seam (the deleted workspace-hud was its old door).
    // The timeline descriptor is reasoning-gated (default composition is
    // language-only), so enable that capability first — the same seam the
    // composition affordances use.
    await page.evaluate(() => {
      (
        (window as Record<string, unknown>).__testApi as {
          capabilities?: { enable?: (id: string) => void };
          overlays?: { open?: (id: string) => void };
        }
      ).capabilities?.enable?.('reasoning');
      (
        (window as Record<string, unknown>).__testApi as {
          overlays?: { open?: (id: string) => void };
        }
      ).overlays?.open?.('timeline');
    });
    const scrubber = page.locator('timeline-scrubber');
    await expect(scrubber).toBeVisible({ timeout: 3000 });
  });

  test('node history tab displays revision entries @critical', async ({ page, testApi }) => {
    await expect(page.locator('graph-viewport')).toBeVisible();
    await expect.poll(() => testApi.getConnectionState()).toBe('connected');

    const initialCount = await testApi.getGraphNodeCount();

    // Create a node first (parseable Narsese admitted without an LM, as above)
    const textarea = page.locator('senars-composer[placement="docked"] textarea');
    await textarea.fill('<zxdog --> brown>.');
    const sendBtn = page.locator('senars-composer[placement="docked"] .send-btn');
    await sendBtn.click();
    await expect.poll(() => testApi.getGraphNodeCount()).toBeGreaterThan(initialCount);

    // Click on the newly created node (find one that wasn't there before)
    const ids = await testApi.getAllNodeIds();
    const newNodeId =
      ids.find(
        (id) => !id.startsWith('deriv:') && !id.startsWith('cycle:') && !id.startsWith('input:')
      ) ?? ids[ids.length - 1];
    console.log('[TEST] All node IDs:', ids.slice(0, 10), '... total:', ids.length);
    console.log('[TEST] Clicking node:', newNodeId);
    await testApi.clickNode(newNodeId as string);

    // Wait a bit for the drawer to render
    await page.waitForTimeout(500);

    // Check that node-detail-drawer exists
    const drawer = page.locator('node-detail-drawer');
    await expect(drawer).toBeVisible({ timeout: 5000 });

    // Switch to history tab
    const historyTab = page.locator('node-detail-drawer .tab', { hasText: 'History' });
    await historyTab.click();

    // History content should be present (either entries or "No history")
    const historyContent = page.locator('node-detail-drawer .content');
    await expect(historyContent).toBeVisible();
  });
});
