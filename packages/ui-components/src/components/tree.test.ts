import { describe, expect, it } from 'vitest';
import { ComponentRegistry } from '../core/registry.js';
import {
  TreeComponent,
  treeNodeSchema,
  treePropsSchema,
  treeSpec,
  treeStateSchema,
} from './tree.js';

describe('tree component', () => {
  const sampleNodes = [
    {
      id: 'root',
      label: 'Root',
      children: [
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B', children: [{ id: 'b1', label: 'B1' }] },
      ],
    },
    { id: 'other', label: 'Other' },
  ];

  describe('schemas', () => {
    it('applies defaults', () => {
      const props = treePropsSchema.parse({});
      expect(props.nodes).toEqual([]);
      expect(props.selectedIds).toEqual([]);
      expect(props.expandedIds).toEqual([]);
      expect(props.multiSelect).toBe(false);
      expect(props.showGuides).toBe(true);
      expect(props.indentSize).toBe(16);
    });

    it('parses recursive nodes', () => {
      const node = treeNodeSchema.parse({
        id: 'root',
        label: 'Root',
        children: [{ id: 'child', label: 'Child' }],
      });
      expect(node.children?.[0].id).toBe('child');
    });

    it('rejects invalid indent size', () => {
      expect(treePropsSchema.safeParse({ indentSize: 0 }).success).toBe(false);
    });
  });

  describe('spec', () => {
    it('reports emptiness', () => {
      expect(treeSpec.derived.isEmpty({ nodes: [] })).toBe(true);
      expect(treeSpec.derived.isEmpty({ nodes: [{ id: 'a' }] })).toBe(false);
    });

    it('checks expanded state', () => {
      const isExpanded = treeSpec.derived.isExpanded({ expandedIds: ['root'] }) as (
        id: string
      ) => boolean;
      expect(isExpanded('root')).toBe(true);
      expect(isExpanded('a')).toBe(false);
    });

    it('checks selected state', () => {
      const isSelected = treeSpec.derived.isSelected({ selectedIds: ['a'] }) as (
        id: string
      ) => boolean;
      expect(isSelected('a')).toBe(true);
      expect(isSelected('root')).toBe(false);
    });

    it('flattens only expanded branches', () => {
      const visible = treeSpec.derived.visibleNodes({
        nodes: sampleNodes,
        expandedIds: ['root'],
      }) as { id: string }[];
      expect(visible.map((n) => n.id)).toEqual(['root', 'a', 'b', 'other']);
    });

    it('flattens deeply expanded branches', () => {
      const visible = treeSpec.derived.visibleNodes({
        nodes: sampleNodes,
        expandedIds: ['root', 'b'],
      }) as { id: string }[];
      expect(visible.map((n) => n.id)).toEqual(['root', 'a', 'b', 'b1', 'other']);
    });
  });

  describe('component contract', () => {
    it('exposes the expected capabilities', () => {
      expect(Object.keys(TreeComponent.capabilities)).toEqual(
        expect.arrayContaining([
          'theming',
          'layouting',
          'interactive',
          'internationalizing',
          'accessibilizing',
          'data-driven',
          'schema',
          'ai-enabling',
        ])
      );
    });

    it('provides AI hints', () => {
      expect(TreeComponent.ai.purpose).toBeTruthy();
      expect(TreeComponent.ai.complexity).toBe('complex');
      expect(TreeComponent.ai.accessibility.keyboardSupport).toBe(true);
    });

    it('registers cleanly in the component registry', () => {
      const registry = new ComponentRegistry();
      registry.registerComponent(TreeComponent);
      expect(registry.getComponent('tree')).toBe(TreeComponent);
    });
  });
});
