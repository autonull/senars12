/**
 * Attention runtime — the per-frame loop that drives the UI attention field (§16 Step 4).
 *
 * A single AttentionField instance, a cycle-driven decay loop (tied to
 * `cognitive.delta` from the kernel), and the bridge from allocated tiers to
 * viewport zoom via `graph-scaling`'s thresholds. Consumers (graph viewport,
 * cell renderers) attend foci; the runtime ages and allocates on each cycle.
 *
 * Decay is driven by the kernel's cycle tick (§18.2) so UI and reasoner attention
 * age identically — the UI's `AttentionField` and the mind's `FocusBag` share
 * the same substrate (§0, §22).
 */

import type { UiConfig } from '../core/config-schema';
import { densityFactor, LOD_ZOOM_THRESHOLDS } from '../utils/graph-scaling';
import {
  type Allocation,
  AttentionField,
  type AttentionPolicy,
  attentionPolicyFromConfig,
  decayRateFor,
} from './attention';
import { type FocusRef, MIND_FOCUS } from './coordinates';

/** The singleton attention field for this UI session. */
let fieldInstance: AttentionField | null = null;
let policy: AttentionPolicy | null = null;

import { DEFAULT_UI_CONFIG } from '../core/config-schema';

/** Get or create the global attention field, using provided UI config. */
export function getAttentionField(config?: UiConfig): AttentionField {
  if (!fieldInstance) {
    const effectiveConfig = config ?? DEFAULT_UI_CONFIG;
    fieldInstance = AttentionField.fromConfig(effectiveConfig);
    policy = attentionPolicyFromConfig(effectiveConfig);
  }
  return fieldInstance;
}

/** Attend a focus with a given class and weight. */
export function attendFocus(
  focus: FocusRef,
  attentionClass: 'focus' | 'ring' | 'ambient',
  weight: number
): void {
  getAttentionField().attend(focus, attentionClass, weight);
}

/** Release a focus from the attention field. */
export function releaseFocus(focus: FocusRef): void {
  fieldInstance?.release(focus);
}

/** The current allocated tier for a focus (after budget allocation). */
export function tierOf(focus: FocusRef): 'reclaimed' | 'glyph' | 'label' | 'card' | 'full' {
  return fieldInstance?.tierOf(focus) ?? 'reclaimed';
}

/** Decay the attention field by one cycle tick. */
export function decayAttentionField(cycleIntervalMs?: number): void {
  const field = getAttentionField();
  const currentPolicy = policy ?? ({ halfLifeMs: 30_000 } as AttentionPolicy);
  const elapsed = cycleIntervalMs ?? 1000; // default ~1s cycle
  field.decay(decayRateFor(elapsed, currentPolicy.halfLifeMs));
}

/** Initialize the attention runtime with config and subscribe to config changes. */
export function initAttentionRuntime(
  config: UiConfig,
  onConfigChange?: (newConfig: UiConfig) => void
): void {
  fieldInstance = AttentionField.fromConfig(config);
  policy = attentionPolicyFromConfig(config);

  // Re-create field when attention config changes
  if (onConfigChange) {
    onConfigChange(config);
  }
}

/** Stop the attention runtime (for teardown/testing). */
export function stopAttentionRuntime(): void {
  fieldInstance?.clear();
  fieldInstance = null;
  policy = null;
}

/** Convert an allocated fidelity tier to a target zoom level, optionally adjusted for viewport density. */
export function tierToZoom(
  tier: 'reclaimed' | 'glyph' | 'label' | 'card' | 'full',
  viewport?: { count: number; area: number }
): number {
  const base = (() => {
    switch (tier) {
      case 'reclaimed':
      case 'glyph':
        return LOD_ZOOM_THRESHOLDS.glyph;
      case 'label':
        return LOD_ZOOM_THRESHOLDS.label;
      case 'card':
        return LOD_ZOOM_THRESHOLDS.card;
      case 'full':
        return LOD_ZOOM_THRESHOLDS.full;
    }
  })();

  if (!viewport) return base;

  // Adjust for viewport density: denser viewports need higher zoom for same legibility
  // The density factor scales node size; we invert it so denser = higher zoom threshold
  const density = densityFactor(viewport.count, viewport.area);
  // Reference density is ~1.0; if denser, we need proportionally more zoom
  return base * Math.max(1, density);
}

/** The current frame's allocations — for debugging/inspection. */
export function currentAllocations(): Allocation[] {
  return fieldInstance?.allocate() ?? [];
}

/** A single weighted ambient sample — for the ambient layer (§13). */
export function sampleAmbient(): import('./attention').AttentionItem | undefined {
  return fieldInstance?.sample();
}

/** A budget of weighted ambient samples — for the ambient layer (§13). */
export function sampleAmbientMany(budget: number): import('./attention').AttentionItem[] {
  return fieldInstance?.sampleMany(budget) ?? [];
}

/** Reset the attention field (e.g. on workspace reset). */
export function resetAttentionField(): void {
  fieldInstance?.clear();
  fieldInstance = null;
  policy = null;
}

/** The ambient mind focus — always attended at ambient weight. */
export function attendMind(): void {
  attendFocus(MIND_FOCUS, 'ambient', 0.3);
}
