import { expect, test } from '../../framework/fixtures/senars-app';
import { waitConnectedDirect } from '../../framework/utils/interactions';

/**
 * TODO36 §5.5: Knowledge Treemap/Bubble presets, the graph visualization
 * switcher, the palette Trace reveal and the narrow-width tab fallback.
 */
test.describe('Knowledge graph visualizations @golden', () => {
  test('Treemap preset renders claims, legend and unknown-confidence key @golden', async ({
    page,
    testControl,
  }) => {
    test.setTimeout(90_000);
    await testControl.loadScenario('basic-derivation');
    await page.goto('/?preset=workspace-knowledge');
    await waitConnectedDirect(page);

    const visualization = page.locator('graph-visualization');
    await expect(visualization).toBeVisible();
    await expect(visualization.locator('.canvas')).toHaveAttribute('data-visualization', 'treemap');
    await expect(visualization.locator('[data-node-id]').first()).toBeVisible({ timeout: 20_000 });
    const legend = visualization.locator('[data-action="graph-encoding-legend"]');
    await expect(legend).toContainText(/confidence size/i);
    await expect(legend).toContainText(/Unknown/i);
    // The sharded Knowledge inspector is beside the graph with Claims active.
    await expect(page.locator('s-knowledge-claims')).toBeVisible();
  });

  test('visualization switcher changes the same claims projection to bubble @golden', async ({
    page,
    testControl,
  }) => {
    test.setTimeout(90_000);
    await testControl.loadScenario('basic-derivation');
    await page.goto('/?preset=workspace-knowledge');
    await waitConnectedDirect(page);
    await expect(page.locator('graph-visualization [data-node-id]').first()).toBeVisible({
      timeout: 20_000,
    });

    const switcher = page.locator('graph-toolbar select[aria-label="Visualization"]');
    await switcher.selectOption('bubble');
    await expect(page.locator('graph-visualization .canvas')).toHaveAttribute(
      'data-visualization',
      'bubble'
    );
    await expect(page.locator('graph-visualization [data-node-id]').first()).toBeVisible();
    await expect(page.locator('graph-visualization [data-action="graph-encoding-legend"]')).toContainText(
      /confidence/i
    );
  });

  test('palette command view.trace reveals the on-demand Trace pane @golden', async ({
    page,
    testControl,
  }) => {
    test.setTimeout(90_000);
    await testControl.resetAll();
    await page.goto('/?preset=workspace-knowledge');
    await waitConnectedDirect(page);

    await page.keyboard.press('Control+KeyK');
    const palette = page.locator('s-palette');
    await expect(palette).toBeVisible();
    await page.keyboard.type('Trace Replay');
    await palette.locator('button[data-id="view.trace"]').click();
    await expect(page.locator('s-trace-replay')).toBeVisible();
    await expect.poll(() => new URL(page.url()).searchParams.get('preset')).toBe('workspace-debug');
  });

  test('390px width degrades to tabs with the graph and Knowledge one tap away @golden', async ({
    page,
    testControl,
  }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await testControl.loadScenario('basic-derivation');
    await page.goto('/?preset=workspace-knowledge');
    await waitConnectedDirect(page);

    await expect(page.locator('graph-visualization')).toBeVisible();
    await expect(page.locator('s-glyph-rail')).toHaveCount(0);
    await page.getByRole('tab', { name: 'Claims' }).click();
    await expect(page.locator('s-knowledge-claims')).toBeVisible();
    await expect(page.locator('s-knowledge-claims [data-claim]').first()).toBeVisible({
      timeout: 20_000,
    });
  });
});
