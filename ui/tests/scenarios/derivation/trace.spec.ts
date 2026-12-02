import { expect, test } from '../../framework/fixtures/senars-app';

const tracePayload = {
  goalTerm: '(robin-->animal)',
  finalTruth: { frequency: 0.81, confidence: 0.9 },
  steps: [
    {
      ruleId: 'deduction',
      premises: ['(robin-->bird)', '(bird-->animal)'],
      conclusion: '(robin-->animal)',
      truth: { frequency: 0.81, confidence: 0.9 },
      truthFn: 'deduction',
      evidenceLineage: ['e1'],
      independence: 'independent' as const,
    },
  ],
};

const traceNodeIds = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const api = (window as unknown as Record<string, unknown>).__testApi as {
      spacegraph: { getTraceNodeIds(): string[] };
    };
    return api.spacegraph.getTraceNodeIds();
  });

test('derivation trace renders a labelled proof DAG and keeps it across graph syncs @golden', async ({
  page,
  testApi,
}) => {
  test.setTimeout(60_000);
  await page.goto('/apps/studio/?preset=chat-graph&mode=3d');
  await testApi.ensureReady();
  await testApi.waitForComponentApi('spacegraph');

  await page.evaluate((payload) => {
    const api = (window as unknown as Record<string, unknown>).__testApi as {
      spacegraph: { trace(p: unknown): Promise<void> };
    };
    return api.spacegraph.trace(payload);
  }, tracePayload);

  await expect
    .poll(() => traceNodeIds(page), { timeout: 15_000 })
    .toEqual(expect.arrayContaining(['trace:0:goal', 'trace:0:rule:0', 'trace:0:answer']));

  const labels = await page.evaluate(() => {
    const api = (window as unknown as Record<string, unknown>).__testApi as {
      spacegraph: { getTraceEdgeLabels(): string[] };
    };
    return api.spacegraph.getTraceEdgeLabels();
  });
  expect(labels).toContain('deduction (deduction) · f=0.81 c=0.90');

  // A graph update rebuilds store nodes; the trace overlay must survive it.
  await page.evaluate(() => {
    const api = (window as unknown as Record<string, unknown>).__testApi as {
      store: { getState(path: string): unknown; setState(path: string, value: unknown): void };
    };
    api.store.setState(
      'graphNodes',
      new Map(api.store.getState('graphNodes') as Map<string, unknown>)
    );
  });
  expect(await traceNodeIds(page)).toContain('trace:0:answer');

  // A second trace stays beside the first, dimmed, for before/after comparison.
  await page.evaluate((payload) => {
    const api = (window as unknown as Record<string, unknown>).__testApi as {
      spacegraph: { trace(p: unknown): Promise<void> };
    };
    return api.spacegraph.trace({ ...payload, goalTerm: '(robin-->mortal)' });
  }, tracePayload);

  await expect
    .poll(() =>
      page.evaluate(() => {
        const api = (window as unknown as Record<string, unknown>).__testApi as {
          spacegraph: { getTraceOverlayCount(): number };
        };
        return api.spacegraph.getTraceOverlayCount();
      })
    )
    .toBe(2);
  expect(await traceNodeIds(page)).toEqual(
    expect.arrayContaining(['trace:0:goal', 'trace:1:goal'])
  );
});
