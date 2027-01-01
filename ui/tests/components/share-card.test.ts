import { describe, expect, it } from 'vitest';
import { selectedShareBlock, shareCardModel } from '../../src/client/core/share-card';
import { emptyWorkspaceGraph } from '../../src/client/core/workspace-graph';

describe('share-card model', () => {
  it('carries truth, provenance glyph and linked claims without inventing unknown truth', () => {
    const graph = emptyWorkspaceGraph();
    graph.blocks.set('claim:bird', {
      id: 'claim:bird',
      kind: 'claim',
      role: 'reasoner',
      title: '<bird --> animal>',
      uncertainty: { frequency: 0.8, confidence: 0.6 },
      status: 'complete',
      createdAt: 0,
      createdBy: 'reasoner',
    });
    graph.blocks.set('claim:robin', {
      id: 'claim:robin',
      kind: 'claim',
      role: 'reasoner',
      title: '<robin --> bird>',
      status: 'complete',
      createdAt: 0,
      createdBy: 'lm',
    });
    graph.links.set('link:1', {
      id: 'link:1',
      source: 'claim:robin',
      target: 'claim:bird',
      kind: 'derived-from',
      createdBy: 'reasoner',
    });
    graph.selection = new Set(['claim:bird']);

    const selected = selectedShareBlock(graph);
    expect(selected?.id).toBe('claim:bird');
    const model = shareCardModel(selected!, graph);
    expect(model.title).toBe('<bird --> animal>');
    expect(model.truth).toEqual({ frequency: 0.8, confidence: 0.6 });
    expect(model.provenance).toBe('reasoner');
    expect(model.provenanceGlyph).toBe('🧮');
    expect(model.links[0]).toContain('derived-from');

    const unknown = shareCardModel(graph.blocks.get('claim:robin')!, graph);
    expect(unknown.truth).toBeUndefined();
    expect(unknown.provenanceGlyph).toBe('🤖');
  });
});
