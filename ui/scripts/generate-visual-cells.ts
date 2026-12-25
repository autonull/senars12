#!/usr/bin/env tsx
/**
 * Generate base visual cells from the surface registry.
 * Run with: pnpm generate:visual-cells (from ui/)
 * Writes ui/tests/visual/generated-cells.ts.
 * Hand-curated cells in matrix.ts override/extend these.
 *
 * This script defines surfaces statically to avoid importing Lit components
 * which require a browser environment. The surface definitions mirror those
 * in the source files.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { VisualCell } from '../tests/visual/matrix';

/** ui/ dir (this file lives in ui/scripts/) — cwd-independent so the root
 * gate lane can invoke the generator directly. */
const UI_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');

interface SurfaceDescriptor {
  id: string;
  title: string;
  group?: string;
  tag?: string;
  bindings?: Record<string, unknown>;
}

/** Known surfaces — mirrors the defineSurface() calls in source files. */
const SURFACES: SurfaceDescriptor[] = [
  { id: 'view', title: 'View', group: 'Views' },
  { id: 'notebook', title: 'Notebook', group: 'workspace' },
  { id: 'overlay-settings', title: 'Configuration', group: 'overlay' },
  { id: 'overlay-palette', title: 'Command palette', group: 'overlay' },
  { id: 'overlay-shortcuts', title: 'Keyboard shortcuts', group: 'overlay' },
  { id: 'overlay-telemetry', title: 'Telemetry', group: 'overlay' },
  { id: 'overlay-timeline', title: 'Timeline', group: 'overlay' },
  { id: 'overlay-toc', title: 'Table of contents', group: 'overlay' },
  { id: 'overlay-provider', title: 'Provider', group: 'overlay' },
  { id: 'overlay-explain', title: 'Explanation', group: 'overlay' },
  { id: 'overlay-artifact', title: 'Artifact', group: 'overlay' },
  { id: 'overlay-related', title: 'Related', group: 'overlay' },
  { id: 'overlay-block-menu', title: 'Block actions', group: 'overlay' },
  { id: 'overlay-tool-approval', title: 'Tool approval', group: 'overlay' },
  { id: 'overlay-nodes', title: 'Concepts', group: 'overlay' },
  { id: 'overlay-events', title: 'Event Log', group: 'overlay' },
  { id: 'overlay-chat', title: 'Conversation', group: 'overlay' },
  { id: 'overlay-config-log', title: 'Config Changes', group: 'overlay' },
  // 'overlay-inspector' is covered by hand-curated 'selection-node-detail' with proper prepare
  {
    id: 'contradiction-badge',
    title: 'Contradiction badge',
    group: 'component',
    tag: 'contradiction-badge',
  },
];

/** Map surface group to visual cell group. */
const GROUP_MAP: Record<string, string> = {
  Views: 'Views',
  workspace: 'Renderers',
  overlay: 'Overlays',
  component: 'Components',
};

/** Extra cell properties for known surfaces. */
const SURFACE_OVERRIDES: Partial<Record<string, Partial<VisualCell>>> = {
  view: { surface: 'view:graph', hash: '#panels=none&renderer=graph-2d' },
  notebook: { surface: 'renderer:notebook', hash: '#panels=none&renderer=notebook' },
  // Overlays (IDs match hand-curated cells: overlay-<surface-id>)
  'overlay-settings': { surface: 'overlay:settings', hash: '#panels=none&renderer=graph-2d' },
  'overlay-palette': { surface: 'overlay:palette', hash: '#panels=none&renderer=graph-2d' },
  'overlay-shortcuts': { surface: 'overlay:shortcuts', hash: '#panels=none&renderer=graph-2d' },
  'overlay-telemetry': { surface: 'overlay:telemetry', hash: '#panels=none&renderer=graph-2d' },
  'overlay-timeline': { surface: 'overlay:timeline', hash: '#panels=none&renderer=graph-2d' },
  'overlay-toc': { surface: 'overlay:toc', hash: '#panels=none&renderer=graph-2d' },
  'overlay-provider': { surface: 'overlay:provider', hash: '#panels=none&renderer=graph-2d' },
  'overlay-explain': { surface: 'overlay:explain', hash: '#panels=none&renderer=graph-2d' },
  'overlay-artifact': { surface: 'overlay:artifact', hash: '#panels=none&renderer=graph-2d' },
  'overlay-related': { surface: 'overlay:related', hash: '#panels=none&renderer=graph-2d' },
  'overlay-block-menu': { surface: 'overlay:block-menu', hash: '#panels=none&renderer=graph-2d' },
  'overlay-tool-approval': { surface: 'overlay:tool-approval', hash: '#panels=none&renderer=graph-2d' },
  'overlay-nodes': { surface: 'overlay:nodes', hash: '#panels=none&renderer=graph-2d' },
  'overlay-events': { surface: 'overlay:events', hash: '#panels=none&renderer=graph-2d' },
  'overlay-chat': { surface: 'overlay:chat', hash: '#panels=none&renderer=graph-2d' },
  'overlay-config-log': { surface: 'overlay:config-log', hash: '#panels=none&renderer=graph-2d' },
  // 'overlay-inspector' covered by hand-curated 'selection-node-detail'
  'contradiction-badge': { surface: 'component:contradiction-badge', hash: '#renderer=graph-2d' },
};

/** Convert a SurfaceDescriptor to a base VisualCell. */
function surfaceToCell(descriptor: SurfaceDescriptor): VisualCell {
  const group = GROUP_MAP[descriptor.group ?? ''] ?? descriptor.group ?? 'Surfaces';
  const override = SURFACE_OVERRIDES[descriptor.id] ?? {};

  return {
    id: descriptor.id,
    group,
    title: descriptor.title,
    surface: override.surface ?? `surface:${descriptor.id}`,
    hash: override.hash,
    ...override,
  };
}

/** Format rendered output with the repo biome config so regen is
 * byte-stable (raw emitter output churned formatting on every run,
 * which is why no freshness lane could exist — TODO22 Batch 45). */
const formatWithBiome = (name: string, content: string): string => {
  const r = spawnSync('pnpm', ['exec', 'biome', 'format', `--stdin-file-path=${name}`], {
    input: content,
    encoding: 'utf8',
    cwd: resolve(UI_DIR, '..'),
  });
  if (r.status !== 0) throw new Error(`biome format failed for ${name}: ${r.stderr}`);
  return r.stdout;
};

/** Main generation function. `--check` exits 1 on a stale artifact. */
function main(): void {
  const cells = SURFACES.map(surfaceToCell);

  const raw = `/**
 * Generated visual cells from surface registry.
 * DO NOT EDIT DIRECTLY — run \`pnpm generate:visual-cells\` to regenerate.
 * Hand-curated cells in matrix.ts override/extend these.
 */
import type { VisualCell } from './matrix';

export const GENERATED_VISUAL_CELLS: VisualCell[] = ${JSON.stringify(cells, null, 2)};
`;
  const output = formatWithBiome('generated-cells.ts', raw);

  const out = join(UI_DIR, 'tests', 'visual', 'generated-cells.ts');
  if (process.argv.includes('--check')) {
    if (!existsSync(out) || readFileSync(out, 'utf8') !== output) {
      console.error(
        'generate:visual-cells FAILED — generated-cells.ts is stale; run `pnpm generate:visual-cells` (from ui/)'
      );
      process.exit(1);
    }
    console.log(`generate:visual-cells ok — ${cells.length} cells fresh`);
    return;
  }
  writeFileSync(out, output);
  console.log(`Generated ${cells.length} base visual cells → ${out}`);
}

main();
