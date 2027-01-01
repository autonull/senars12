import { afterEach, describe, expect, it } from 'vitest';
import { $workspaceGraph } from '../../src/client/core/store';
import { applyWorkspaceOps, emptyWorkspaceGraph } from '../../src/client/core/workspace-graph';
import { layoutRegistry } from '../../src/client/utils/layout-registry';
import { PRIMARY_LENSES } from '../../src/client/utils/lens-catalog';
import { LINK_CATALOG } from '../../src/client/utils/link-catalog';

afterEach(() => $workspaceGraph.set(emptyWorkspaceGraph()));

describe('layout registry (§2.6)', () => {
  it('registers every layout the link catalog references', () => {
    const referenced = new Set(
      Object.values(LINK_CATALOG.definition).flatMap((meta) => meta.layouts)
    );
    const missing = [...referenced].filter((id) => !layoutRegistry.get(id));
    expect(missing).toEqual([]);
  });

  it('assigns every layout exactly one scope', () => {
    const all = layoutRegistry.getAll();
    const scoped = [
      ...layoutRegistry.layoutsFor('concept'),
      ...layoutRegistry.layoutsFor('conversation'),
    ];
    expect(scoped).toHaveLength(all.length);
    expect(new Set(scoped.map((layout) => layout.id))).toEqual(
      new Set(all.map((layout) => layout.id))
    );
  });

  it('resolves a registered layout for every primary lens', () => {
    for (const lens of PRIMARY_LENSES) {
      expect(layoutRegistry.get(layoutRegistry.getForLens(lens.id))).toBeTruthy();
    }
  });

  it('cose surface run carries organic force parameters (Batch 21)', () => {
    const calls: { name: string; opts: Record<string, unknown> }[] = [];
    const fakeSurface = {
      layout: (name: string, opts: Record<string, unknown>) => {
        calls.push({ name, opts });
      },
    };
    layoutRegistry.runSurface(fakeSurface, 'cose', { animate: true, duration: 1.0 });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.name).toBe('force-layout');
    const opts = calls[0]!.opts;
    expect(opts.animate).toBe(true);
    expect(opts.duration).toBe(1.0);
    expect(Number(opts.spacing)).toBeGreaterThan(120);
    expect(Number(opts.gravity)).toBeLessThan(0.1);
    expect(Number(opts.iterations)).toBeGreaterThan(50);
  });

  it('returns the surface layout completion so callers can fit after it settles', async () => {
    let finish: () => void = () => {};
    const completion = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const fakeSurface = { layout: () => completion };
    const pending = layoutRegistry.runSurface(fakeSurface, 'cose') as Promise<void>;
    expect(pending).toBeInstanceOf(Promise);
    finish();
    await expect(pending).resolves.toBeUndefined();
  });

  it('applies deterministic positions when a layout has no SpaceGraph plugin', () => {
    $workspaceGraph.set(
      applyWorkspaceOps(emptyWorkspaceGraph(), [
        {
          op: 'block.add',
          block: {
            id: 'b1',
            kind: 'claim',
            role: 'assistant',
            createdAt: 0,
            createdBy: 'lm',
            text: 'hello',
          },
        },
      ])
    );
    const positions: Record<string, [number, number, number]>[] = [];
    const fakeSurface = {
      layout: () => undefined,
      setPositions: (next: Record<string, [number, number, number]>) => {
        positions.push(next);
      },
    };
    layoutRegistry.runSurface(fakeSurface, 'chronological-flow');
    expect(positions).toHaveLength(1);
    expect(positions[0]?.b1).toEqual([0, 0, 0]);
  });
});
