import cytoscape from 'cytoscape';
import { describe, expect, it } from 'vitest';
import { layoutRegistry } from '../../src/client/utils/layout-registry';
import { PRIMARY_LENSES } from '../../src/client/utils/lens-catalog';
import { LINK_CATALOG } from '../../src/client/utils/link-catalog';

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
});

/** Headless core: one 40px glyph + one 192px workspace rect (the N3 shapes). */
const seamCore = () =>
  cytoscape({
    headless: true,
    styleEnabled: true,
    style: [
      { selector: 'node', style: { width: 40, height: 40 } },
      { selector: '.workspace', style: { width: 192, height: 64 } },
    ],
    elements: [
      { data: { id: 'g1' }, position: { x: 10, y: 10 } },
      { data: { id: 'w1' }, classes: 'workspace', position: { x: 100, y: 100 } },
    ],
  });

describe('glyphs-only seam (N3)', () => {
  it('runLayout arranges glyphs only, never workspace blocks', () => {
    // A glyphsOnly preset sentinel: every element the layout runs on lands
    // at the sentinel; workspace blocks must not be among them.
    layoutRegistry.register({
      id: 'glyphs-seam-test',
      label: 'Glyphs seam test',
      glyphsOnly: true,
      surface: null,
      getLayout: () => ({
        name: 'preset',
        animate: false,
        positions: () => ({ x: 9999, y: 8888 }),
      }),
    });
    const cy = seamCore();
    // Headless cores ignore spec positions; place explicitly.
    cy.getElementById('g1').position({ x: 10, y: 10 });
    cy.getElementById('w1').position({ x: 100, y: 100 });
    layoutRegistry.runLayout(cy, 'glyphs-seam-test');
    expect(cy.getElementById('g1').position()).toEqual({ x: 9999, y: 8888 });
    expect(cy.getElementById('w1').position()).toEqual({ x: 100, y: 100 });
  });

  it('cose springs size to glyphs, not workspace rects', () => {
    const cy = seamCore();
    const cose = layoutRegistry.get('cose')!;
    const opts = cose.getLayout(cy) as {
      idealEdgeLength?: number | (() => number);
    };
    const edge = typeof opts.idealEdgeLength === 'function' ? opts.idealEdgeLength() : opts.idealEdgeLength;
    // Widest-glyph floor (40 + gutter) vs the 192px workspace rect floor.
    expect(edge).toBeLessThan(150);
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
    // Call-site options still win...
    expect(opts.animate).toBe(true);
    expect(opts.duration).toBe(1.0);
    // ...over the layout's declared organic defaults: wider spacing, weaker
    // gravity (clusters spread instead of collapsing), more iterations.
    expect(Number(opts.spacing)).toBeGreaterThan(120);
    expect(Number(opts.gravity)).toBeLessThan(0.1);
    expect(Number(opts.iterations)).toBeGreaterThan(50);
  });
});
