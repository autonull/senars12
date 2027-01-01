import { describe, expect, it } from 'vitest';
import '../../src/client/components/overlays/index';
import '../../src/client/components/renderers/graph';
import '../../src/client/components/renderers/graph3d';
import '../../src/client/components/renderers/notebook';
import '../../src/client/components/views/index';
import { CONVERSATION_LAYOUT_IDS } from '../../src/client/core/conversation-layout';
import { overlays } from '../../src/client/core/overlay-registry';
import { REASONING_LAYOUT_IDS } from '../../src/client/core/reasoning-layout';
import { $panels } from '../../src/client/core/store';
import { supportedShapes } from '../../src/client/core/view-adapter';
import { workspaceRendererIds } from '../../src/client/core/workspace-renderer';
import { VISUAL_CELLS } from '../visual/matrix';

/**
 * The §P1 coverage contract: every registered surface has a screenshot cell, or
 * an explicit gap. The ledger must shrink to empty as coverage lands — a newly
 * registered overlay/renderer/layout/shape with no cell turns this red.
 */
// Empty (S14): every registered surface has a cell. A future surface
// registered without one turns the tests below red until it is captured
// here or in the matrix.
const KNOWN_GAPS = new Set<string>();

const requiredSurfaces = (): string[] => [
  ...overlays().map((overlay) => `overlay:${overlay.id}`),
  ...workspaceRendererIds().map((id) => `renderer:${id}`),
  ...[...CONVERSATION_LAYOUT_IDS, ...REASONING_LAYOUT_IDS].map((id) => `layout:${id}`),
  ...supportedShapes().map((shape) => `view:${shape}`),
  ...[...$panels.get().keys()].map((id) => `panel:${id}`),
];

const coveredSurfaces = (): Set<string> =>
  new Set(
    VISUAL_CELLS.flatMap((cell) => [cell.surface, ...(cell.covers ?? [])]).filter(
      (key): key is string => Boolean(key)
    )
  );

describe('visual coverage', () => {
  it('has a screenshot cell for every registered surface, or a declared gap', () => {
    const covered = coveredSurfaces();
    const uncovered = requiredSurfaces().filter((key) => !covered.has(key) && !KNOWN_GAPS.has(key));
    expect(uncovered).toEqual([]);
  });

  it('carries no stale gap — every gap names a still-required, still-uncaptured surface', () => {
    const covered = coveredSurfaces();
    const required = new Set(requiredSurfaces());
    const stale = [...KNOWN_GAPS].filter((key) => !required.has(key) || covered.has(key));
    expect(stale).toEqual([]);
  });
});
