import { expect, test } from '../../framework/fixtures/senars-app';

test.describe('Relational Gate: edit edge', () => {
  test('tap an edge, change its type via the drawer, verify update @critical', async ({
    page,
    testApi,
  }) => {
    await expect(page.locator('graph-viewport')).toBeVisible();
    await expect.poll(() => testApi.getConnectionState()).toBe('connected');

    // Wait for graph to have nodes and edges
    await expect.poll(() => testApi.getGraphNodeCount()).toBeGreaterThan(0);

    await expect.poll(() => testApi.getGraphEdgeCount()).toBeGreaterThan(0);

    // Get the first edge (structured endpoints; joined ids mangle NARS terms)
    const edges = await testApi.getAllEdges();
    expect(edges.length).toBeGreaterThan(0);

    const { source, target } = edges[0]!;

    // Get the edge data before editing
    const edgeDataBefore = await testApi.getEdgeData(source, target);
    expect(edgeDataBefore).not.toBeNull();

    // Click the edge to select it
    await testApi.clickEdge(source, target);

    // Verify drawer opens on the edge tab (already active for edge selection)
    const edgeTab = page.locator('node-detail-drawer .tab', { hasText: 'Edge' });
    await expect(edgeTab).toBeVisible({ timeout: 3000 });

    // Verify edge type selector is visible
    const typeSelect = page.locator('node-detail-drawer select');
    await expect(typeSelect).toBeVisible({ timeout: 3000 });

    // Change the edge type to 'similarity'
    const currentType = await typeSelect.inputValue();
    const newType = currentType === 'similarity' ? 'inheritance' : 'similarity';
    await typeSelect.selectOption(newType);

    // Verify the drawer shows the updated type
    await expect(typeSelect).toHaveValue(newType, { timeout: 3000 });
  });

  test('background tap clears edge selection @critical', async ({ page, testApi }) => {
    await expect(page.locator('graph-viewport')).toBeVisible();
    await expect.poll(() => testApi.getConnectionState()).toBe('connected');

    await expect.poll(() => testApi.getGraphEdgeCount()).toBeGreaterThan(0);

    const edges = await testApi.getAllEdges();
    expect(edges.length).toBeGreaterThan(0);
    const { source, target } = edges[0]!;

    // Click the edge
    await testApi.clickEdge(source, target);

    // Verify drawer is open
    const drawer = page.locator('node-detail-drawer');
    await expect(drawer).toBeVisible({ timeout: 3000 });

    // Click background to clear selection
    await page.locator('graph-viewport #cy-container').click({ position: { x: 10, y: 10 } });

    // Verify edge selection is cleared (client maps null store values to '')
    const selectedEdgeId = await testApi.getStoreState('selectedEdgeId');
    expect(selectedEdgeId).toBeFalsy();
  });
});
