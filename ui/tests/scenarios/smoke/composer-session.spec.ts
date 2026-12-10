import { expect, test } from '../../framework/fixtures/senars-app';

const DOCKED = 'senars-composer[placement="docked"]';
const FLOATING = 'senars-composer[placement="floating"]';

/**
 * U4 browser session (TODO17 §9.3): one journaled pass over the unified
 * composer in the real shell — docked visibility + status row, mode switch
 * reshaping decomposition, send clearing the buffer, graph selection →
 * `composer:focus` context chip on the docked instance (one visible
 * response), palette open/close, panel-dock mounting a panel-defs
 * component, and the floating placement opening via its command.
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
    await expect(page.locator(`${DOCKED} .status-row`)).toContainText('LM:');
    await expect(page.locator(`${FLOATING} .composer`)).toBeHidden();

    // Mode switch reshapes decomposition (question chip for a claim sentence).
    await page.locator(`${DOCKED} .modes button[data-mode="question"]`).click();
    await expect(page.locator(`${DOCKED} .modes button[data-mode="question"]`)).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await page.locator(`${DOCKED} textarea`).fill('Robins are birds.');
    await expect(page.locator(`${DOCKED} .segment[data-kind="question"]`)).toBeVisible();

    // Send clears the buffer; docked stays visible.
    await page.locator(`${DOCKED} .send-btn`).click();
    await expect(page.locator(`${DOCKED} textarea`)).toHaveValue('');
    await expect(docked).toBeVisible();

    // Graph-selection path: select a workspace block through the graph
    // seam (block ids are `claim:…`, not cytoscape node ids), blur the
    // composer so the 'a' ask shortcut reaches the shell handler, then
    // composer:focus lands a context chip on the docked composer only.
    const blockId = await page.evaluate(() => {
      const api = (window as Record<string, unknown>).__testApi as {
        graph?: { selectBlock?: (b: string) => void };
        store?: { getState?: (p: string) => unknown };
      };
      const graph = api.store?.getState?.('workspaceGraph') as { roots?: string[] } | undefined;
      const target = graph?.roots?.find((r) => r.startsWith('claim:')) ?? graph?.roots?.[0];
      if (target) api.graph?.selectBlock?.(target);
      return target;
    });
    expect(blockId).toBeTruthy();
    await page.locator(`${DOCKED} textarea`).blur();
    await page.keyboard.press('a');
    await expect(page.locator(`${DOCKED} .context`)).toBeVisible();
    await expect(page.locator(`${FLOATING} .composer`)).toBeHidden();

    // Palette opens from the docked status row and closes on Escape.
    await page.locator(`${DOCKED} .palette-btn`).click();
    await expect(page.locator('s-palette')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('s-palette')).toBeHidden();

    // Panel-dock mounts every panel-defs component in the browser
    // (search/chat/lens-designer/split kinds) via its toggle commands.
    const togglePanel = async (commandId: string, query: string) => {
      await page.keyboard.press('Control+KeyK');
      await expect(page.locator('s-palette')).toBeVisible();
      await page.keyboard.type(query);
      await page.locator(`s-palette button[data-id="${commandId}"]`).click();
    };
    await togglePanel('view.panel.search', 'Toggle Search');
    await expect(page.locator('panel-dock s-search-panel')).toBeVisible();
    await togglePanel('view.panel.chat', 'Toggle Chat');
    await page.locator('panel-dock .tab').filter({ hasText: 'Chat' }).click();
    await expect(page.locator('panel-dock chat-history-panel')).toBeVisible();
    await togglePanel('view.panel.lens-designer', 'Toggle Lenses');
    await page.locator('panel-dock .tab').filter({ hasText: 'Lenses' }).click();
    await expect(page.locator('panel-dock lens-designer')).toBeVisible();
    await togglePanel('view.panel.split', 'Toggle Split');
    await page.locator('panel-dock .tab').filter({ hasText: 'Split' }).click();
    await expect(page.locator('panel-dock split-panel')).toBeVisible();

    // Floating placement opens via the composer.open command (palette path).
    await page.keyboard.press('Control+KeyK');
    await expect(page.locator('s-palette')).toBeVisible();
    await page.keyboard.type('Open composer');
    await page.locator('s-palette button[data-id="composer.open"]').click();
    await expect(page.locator(`${FLOATING} .composer`)).toBeVisible();
  });
});
