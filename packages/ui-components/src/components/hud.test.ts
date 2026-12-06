import { describe, expect, it } from 'vitest';
import { ComponentRegistry } from '../core/registry.js';
import { HudComponent, hudPropsSchema, hudSpec } from './hud.js';

const metrics = [
  { key: 'cpu', label: 'CPU', value: 42, unit: '%', max: 100, status: 'ok' },
  { key: 'mem', label: 'Memory', value: 91, unit: '%', max: 100, status: 'warn' },
];

describe('hud component', () => {
  describe('schemas', () => {
    it('applies defaults', () => {
      const props = hudPropsSchema.parse({});
      expect(props.metrics).toEqual([]);
      expect(props.position).toBe('top-right');
      expect(props.refreshInterval).toBe(1000);
      expect(props.visible).toBe(true);
      expect(props.compact).toBe(false);
      expect(props.opacity).toBe(0.9);
    });

    it('parses metric defaults', () => {
      const props = hudPropsSchema.parse({ metrics: [{ key: 'fps', label: 'FPS' }] });
      expect(props.metrics[0]?.value).toBe(0);
      expect(props.metrics[0]?.status).toBe('ok');
    });

    it('rejects unknown positions and opacity', () => {
      expect(hudPropsSchema.safeParse({ position: 'center' }).success).toBe(false);
      expect(hudPropsSchema.safeParse({ opacity: 2 }).success).toBe(false);
    });
  });

  describe('spec', () => {
    it('derives visibility and counts', () => {
      expect(hudSpec.derived.isVisible({ visible: true }, { visible: true })).toBe(true);
      expect(hudSpec.derived.isVisible({ visible: false }, { visible: true })).toBe(false);
      expect(hudSpec.derived.hasMetrics({ metrics })).toBe(true);
      expect(hudSpec.derived.metricCount({ metrics })).toBe(2);
      expect(hudSpec.derived.isCompact({ compact: true })).toBe(true);
    });

    it('derives the worst status', () => {
      expect(hudSpec.derived.worstStatus({ metrics })).toBe('warn');
      expect(hudSpec.derived.worstStatus({ metrics: [] })).toBe('ok');
      expect(
        hudSpec.derived.worstStatus({
          metrics: [{ status: 'ok' }, { status: 'critical' }, { status: 'warn' }],
        })
      ).toBe('critical');
    });

    it('detects stale samples', () => {
      const now = Date.now();
      expect(hudSpec.derived.isStale({ refreshInterval: 1000 }, { updatedAt: now - 5000 })).toBe(
        true
      );
      expect(hudSpec.derived.isStale({ refreshInterval: 1000 }, { updatedAt: now })).toBe(false);
      expect(hudSpec.derived.isStale({ refreshInterval: 0 }, { updatedAt: 1 })).toBe(false);
    });
  });

  describe('component contract', () => {
    it('exposes analyzing, theming, and layouting capabilities', () => {
      expect(Object.keys(HudComponent.capabilities)).toEqual(
        expect.arrayContaining([
          'analyzing',
          'theming',
          'layouting',
          'accessibilizing',
          'ai-enabling',
        ])
      );
    });

    it('provides AI hints', () => {
      expect(HudComponent.ai.complexity).toBe('medium');
      expect(HudComponent.ai.related).toContain('aspects');
    });

    it('registers cleanly in the component registry', () => {
      const registry = new ComponentRegistry();
      registry.registerComponent(HudComponent);
      expect(registry.getComponent('hud')).toBe(HudComponent);
    });
  });
});
