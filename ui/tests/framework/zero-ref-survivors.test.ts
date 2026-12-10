/**
 * Zero-ref survivor wiring (TODO17 P6) — modules that had no importer are
 * now exercised: the design catalog registers/reads primitives, the client
 * registry barrels re-export the ui-contract homes by identity, and the
 * composer-focus element registers on import (lit side effect).
 */
import { CORE_ARRANGEMENTS, arrangementIds } from '@senars/ui-contract/framework';
import { CORE_SHAPES } from '@senars/ui-contract/core';
import { describe, expect, it } from 'vitest';
import '../../src/client/components/composer-focus';
import * as ArrangementRegistry from '../../src/client/framework/arrangement-registry';
import * as FocusKindRegistry from '../../src/client/framework/focus-kind-registry';
import * as ShapeRegistry from '../../src/client/core/shape-registry';
import {
  designPrimitiveFor,
  designPrimitiveIds,
  getDesignPrimitives,
  registerDesignPrimitive,
} from '../../src/client/core/design-catalog';

describe('design catalog', () => {
  it('registers, reads back, and rejects duplicates', () => {
    registerDesignPrimitive({
      id: 'test.token.bg',
      label: 'Background',
      facets: {},
      kind: 'color',
      cssProperty: '--test-bg',
      defaultValue: '#000',
    });
    expect(designPrimitiveFor('test.token.bg')?.cssProperty).toBe('--test-bg');
    expect(designPrimitiveIds()).toContain('test.token.bg');
    expect(getDesignPrimitives().some((p) => p.id === 'test.token.bg')).toBe(true);
    expect(() =>
      registerDesignPrimitive({
        id: 'test.token.bg',
        label: 'Dupe',
        facets: {},
        kind: 'color',
        cssProperty: '--test-bg',
        defaultValue: '#fff',
      })
    ).toThrow(/already registered/);
  });
});

describe('client registry barrels wire to ui-contract homes', () => {
  it('shape-registry re-exports ui-contract/core by identity', () => {
    expect(ShapeRegistry.CORE_SHAPES).toBe(CORE_SHAPES);
  });

  it('arrangement-registry re-exports ui-contract/framework by identity', () => {
    expect(ArrangementRegistry.CORE_ARRANGEMENTS).toBe(CORE_ARRANGEMENTS);
  });

  it('focus-kind-registry re-exports ui-contract/framework by identity', () => {
    expect(FocusKindRegistry.arrangementIds).toBe(arrangementIds);
  });
});

describe('composer-focus element', () => {
  it('registers the custom element on import', () => {
    expect(customElements.get('composer-focus')).toBeDefined();
  });

  it('mounts in jsdom', async () => {
    const el = document.createElement('composer-focus') as HTMLElement & {
      updateComplete: Promise<unknown>;
    };
    document.body.appendChild(el);
    await el.updateComplete;
    expect(el.isConnected).toBe(true);
    el.remove();
  });
});
