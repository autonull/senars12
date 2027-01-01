import { expect, test } from '../../framework/fixtures/senars-app';

/**
 * Twin-graph preset: two scoped graph surfaces over one substrate.
 * Changing lens, zoom or selection in pane 1 must leave pane 2 untouched.
 * Shadow DOM is walked in-page because pane internals (toolbar, viewport,
 * scoped state) live in nested shadow roots with no light-DOM handles.
 */
test('twin graph panes keep independent lens, zoom and selection @golden', async ({
  page,
  testApi,
}) => {
  test.setTimeout(90_000);
  await page.goto('/?preset=workspace-multi-graph');
  await testApi.ensureReady();
  await testApi.waitForComponentApi('graph');

  // Two graph surfaces, each carrying its authored view-id.
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const found: string[] = [];
          const walk = (root: ParentNode): void => {
            for (const el of root.querySelectorAll('*')) {
              if (el.tagName === 'GRAPH-SURFACE') {
                found.push((el as unknown as { viewId?: string }).viewId ?? '');
              }
              if (el.shadowRoot) walk(el.shadowRoot);
            }
          };
          walk(document);
          return found.sort();
        }),
      { timeout: 30_000 }
    )
    .toEqual(['graph-view-1', 'graph-view-2']);

  // Seed one deterministic concept so selection targets a real spec node.
  await page.evaluate(() => {
    const api = (window as unknown as Record<string, unknown>).__testApi as {
      store?: { setState?: (path: string, value: unknown) => void };
    };
    api.store?.setState?.(
      'graphNodes',
      new Map([
        [
          'concept:stub',
          {
            id: 'concept:stub',
            nodeType: 'nar:concept',
            label: '(robin-->bird)',
            term: '(robin-->bird)',
            priority: 0.5,
            confidence: 1,
          },
        ],
      ])
    );
    api.store?.setState?.('graphEdges', new Map());
  });

  // Wait until both scoped viewports hold the node in their spec.
  await page.waitForFunction(
    () => {
      const viewports: Array<{ viewId?: string; spec?: { nodes?: Array<{ id: string }> } }> = [];
      const walk = (root: ParentNode): void => {
        for (const el of root.querySelectorAll('*')) {
          if (el.tagName === 'GRAPH-VIEWPORT') {
            viewports.push(el as never);
          }
          if (el.shadowRoot) walk(el.shadowRoot);
        }
      };
      walk(document);
      return (
        viewports.length === 2 &&
        viewports.every((vp) => vp.spec?.nodes?.some((n) => n.id === 'concept:stub'))
      );
    },
    undefined,
    { timeout: 30_000 }
  );

  const paneState = () =>
    page.evaluate(() => {
      const toolbars = new Map<
        string,
        { activeLens?: string; zoom?: number; activeLayoutName?: string }
      >();
      const scopes = new Map<string, { selectedNodeId: string | null }>();
      const walk = (root: ParentNode): void => {
        for (const el of root.querySelectorAll('*')) {
          if (el.tagName === 'GRAPH-TOOLBAR') {
            const tb = el as unknown as {
              viewId?: string;
              activeLens?: string;
              zoom?: number;
              activeLayoutName?: string;
            };
            if (tb.viewId) toolbars.set(tb.viewId, tb);
          }
          if (el.tagName === 'GRAPH-VIEWPORT') {
            const vp = el as unknown as {
              viewId?: string;
              scope?: { selectedNodeId: { get(): string | null } };
            };
            if (vp.viewId)
              scopes.set(vp.viewId, { selectedNodeId: vp.scope?.selectedNodeId.get() ?? null });
          }
          if (el.shadowRoot) walk(el.shadowRoot);
        }
      };
      walk(document);
      return {
        lens1: toolbars.get('graph-view-1')?.activeLens,
        lens2: toolbars.get('graph-view-2')?.activeLens,
        layout1: toolbars.get('graph-view-1')?.activeLayoutName,
        layout2: toolbars.get('graph-view-2')?.activeLayoutName,
        zoom1: toolbars.get('graph-view-1')?.zoom,
        zoom2: toolbars.get('graph-view-2')?.zoom,
        selected1: scopes.get('graph-view-1')?.selectedNodeId,
        selected2: scopes.get('graph-view-2')?.selectedNodeId,
      };
    });

  // Both panes fit/settle their scoped cameras on mount; snapshot only once
  // the zoom pair is stable so mount-time camera writes are not mistaken
  // for cross-pane interference.
  let before = await paneState();
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(500);
    const next = await paneState();
    const stable = next.zoom1 === before.zoom1 && next.zoom2 === before.zoom2;
    before = next;
    if (stable) break;
  }
  expect(before.lens1).toBe(before.lens2);
  expect(before.selected1).toBeNull();
  expect(before.selected2).toBeNull();

  // Drive pane 1 only: lens and layout through their real toolbar handlers,
  // selection through its viewport's click path. Layout selection re-fits the
  // camera, so let that settle before exercising the zoom-in button separately.
  await page.evaluate(() => {
    const walk = (root: ParentNode, visit: (el: Element) => void): void => {
      for (const el of root.querySelectorAll('*')) {
        visit(el);
        if (el.shadowRoot) walk(el.shadowRoot, visit);
      }
    };
    walk(document, (el) => {
      if (el.tagName !== 'GRAPH-TOOLBAR') return;
      const tb = el as unknown as { viewId?: string; shadowRoot: ShadowRoot };
      if (tb.viewId !== 'graph-view-1') return;
      const finds = (root: ParentNode, tag: string, label: string): HTMLElement | null => {
        for (const node of root.querySelectorAll('*')) {
          if (node.tagName === tag && node.getAttribute('aria-label') === label) return node as HTMLElement;
          if (node.shadowRoot) {
            const nested = finds(node.shadowRoot, tag, label);
            if (nested) return nested;
          }
        }
        return null;
      };
      const lensSelect = finds(tb.shadowRoot, 'SELECT', 'Lens') as HTMLSelectElement | null;
      if (lensSelect) {
        lensSelect.value = 'goal';
        lensSelect.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
      }
      const layoutSelect = finds(tb.shadowRoot, 'SELECT', 'Layout') as HTMLSelectElement | null;
      if (layoutSelect) {
        layoutSelect.value = 'concentric';
        layoutSelect.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
      }
    });
    walk(document, (el) => {
      if (el.tagName !== 'GRAPH-VIEWPORT') return;
      const vp = el as unknown as {
        viewId?: string;
        selectNode?: (id: string, shiftKey: boolean) => void;
      };
      if (vp.viewId === 'graph-view-1') vp.selectNode?.('concept:stub', false);
    });
  });

  await expect
    .poll(async () => (await paneState()).lens1, { timeout: 15_000 })
    .toBe('goal');
  await expect
    .poll(async () => (await paneState()).layout1, { timeout: 15_000 })
    .toBe('concentric');
  await expect
    .poll(async () => (await paneState()).selected1, { timeout: 15_000 })
    .toBe('concept:stub');

  let postLayout = await paneState();
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(150);
    const next = await paneState();
    const stable =
      next.zoom1 === postLayout.zoom1 && next.zoom2 === postLayout.zoom2;
    postLayout = next;
    if (stable) break;
  }

  await page.evaluate(() => {
    const walk = (root: ParentNode, visit: (el: Element) => void): void => {
      for (const el of root.querySelectorAll('*')) {
        visit(el);
        if (el.shadowRoot) walk(el.shadowRoot, visit);
      }
    };
    walk(document, (el) => {
      if (el.tagName !== 'GRAPH-TOOLBAR') return;
      const tb = el as unknown as { viewId?: string; shadowRoot: ShadowRoot };
      if (tb.viewId !== 'graph-view-1') return;
      tb.shadowRoot
        .querySelector<HTMLButtonElement>('[aria-label="Zoom in"]')
        ?.click();
    });
  });

  await expect
    .poll(async () => (await paneState()).zoom1 ?? 0, { timeout: 15_000 })
    .toBeGreaterThan(postLayout.zoom1 ?? 1);

  const after = await paneState();
  expect(after.lens2).toBe(before.lens2);
  expect(after.layout1).toBe('concentric');
  expect(after.layout2).toBe(before.layout2);
  expect(after.zoom1).toBeGreaterThan(postLayout.zoom1 ?? 1);
  // Camera zoom is a float that drifts sub-pixel during a neighbor's layout
  // animation; independence is "pane 2 did not move", not bit equality.
  expect(after.zoom2).toBeCloseTo(before.zoom2 ?? 0, 3);
  expect(after.selected1).toBe('concept:stub');
  expect(after.selected2).toBeNull();
});
