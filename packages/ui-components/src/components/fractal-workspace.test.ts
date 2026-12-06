import { describe, expect, it } from 'vitest';
import { ComponentRegistry } from '../core/registry.js';
import {
  FractalWorkspaceComponent,
  fractalWorkspacePropsSchema,
  fractalWorkspaceSpec,
} from './fractal-workspace.js';

const nodes = [
  { id: 'root', kind: 'document', x: 0, y: 0, width: 400, height: 300, zIndex: 0 },
  { id: 'panel', parent: 'root', kind: 'panel', x: 10, y: 10, width: 200, height: 150, zIndex: 1 },
];

describe('fractal-workspace component', () => {
  describe('schemas', () => {
    it('applies defaults', () => {
      const props = fractalWorkspacePropsSchema.parse({});
      expect(props.workspaceId).toBe('default');
      expect(props.projection).toBe('fractal');
      expect(props.depth).toBe(4);
      expect(props.autosave).toBe(true);
      expect(props.collaborative).toBe(false);
    });

    it('parses node defaults and rejects excess depth', () => {
      const props = fractalWorkspacePropsSchema.parse({ nodes: [{ id: 'n' }] });
      expect(props.nodes[0]?.kind).toBe('document');
      expect(props.nodes[0]?.zIndex).toBe(0);
      expect(fractalWorkspacePropsSchema.safeParse({ depth: 9 }).success).toBe(false);
    });
  });

  describe('spec', () => {
    it('derives readiness and dirty flags', () => {
      expect(fractalWorkspaceSpec.derived.isReady({ ready: true, errors: [] })).toBe(true);
      expect(fractalWorkspaceSpec.derived.isReady({ ready: true, errors: ['x'] })).toBe(false);
      expect(fractalWorkspaceSpec.derived.isDirty({ dirty: true })).toBe(true);
    });

    it('derives node counts and root nodes', () => {
      expect(fractalWorkspaceSpec.derived.nodeCount({ nodes })).toBe(2);
      expect(fractalWorkspaceSpec.derived.hasNodes({ nodes })).toBe(true);
      expect(
        fractalWorkspaceSpec.derived.rootNodes({ nodes })?.map((n: { id: string }) => n.id)
      ).toEqual(['root']);
    });

    it('derives persistence and collaboration flags', () => {
      expect(fractalWorkspaceSpec.derived.canRestore({ autosave: true }, { lastSaved: 1 })).toBe(
        true
      );
      expect(fractalWorkspaceSpec.derived.canRestore({ autosave: false }, { lastSaved: 1 })).toBe(
        false
      );
      expect(fractalWorkspaceSpec.derived.hasCollaborators({ collaborators: 2 })).toBe(true);
      expect(
        fractalWorkspaceSpec.derived.maySave({ autosave: true }, { dirty: true, errors: [] })
      ).toBe(true);
      expect(
        fractalWorkspaceSpec.derived.maySave({ autosave: true }, { dirty: true, errors: ['boom'] })
      ).toBe(false);
    });
  });

  describe('component contract', () => {
    it('exposes rendering, persisting, and collaborating capabilities', () => {
      expect(Object.keys(FractalWorkspaceComponent.capabilities)).toEqual(
        expect.arrayContaining([
          'rendering',
          'persisting',
          'collaborating',
          'interactive',
          'ai-enabling',
        ])
      );
    });

    it('provides AI hints', () => {
      expect(FractalWorkspaceComponent.ai.complexity).toBe('complex');
      expect(FractalWorkspaceComponent.ai.performance.bundleSize).toBe('large');
    });

    it('registers cleanly in the component registry', () => {
      const registry = new ComponentRegistry();
      registry.registerComponent(FractalWorkspaceComponent);
      expect(registry.getComponent('fractal-workspace')).toBe(FractalWorkspaceComponent);
    });
  });
});
