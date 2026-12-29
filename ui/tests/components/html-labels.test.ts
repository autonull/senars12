import { describe, expect, it } from 'vitest';
import { HTML_BODY_BUDGET } from '../../src/client/utils/graph-scaling';
import { computeHtmlLabels, type HtmlLabelNode } from '../../src/client/utils/html-labels';

const workspaceNodes = (count: number): HtmlLabelNode[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `n${index}`,
    importance: (index % 10) / 10,
    x: index * 240,
    y: 0,
    width: 192,
    height: 64,
    visible: true,
    workspace: true,
  }));

describe('computeHtmlLabels (§Move 2.2)', () => {
  it('mounts no more than the budget and reports the held-back remainder', () => {
    const nodes = workspaceNodes(HTML_BODY_BUDGET + 7);
    const { labels, hidden } = computeHtmlLabels(nodes, 2);
    expect(labels.size).toBe(HTML_BODY_BUDGET);
    expect(hidden).toBe(7);
    expect(labels.size + hidden).toBe(nodes.length);
  });

  it('mounts everything when the graph is under budget', () => {
    const { labels, hidden } = computeHtmlLabels(workspaceNodes(3), 2);
    expect(labels.size).toBe(3);
    expect(hidden).toBe(0);
  });

  it('carries rendered geometry and a tier for each mounted body', () => {
    const { labels } = computeHtmlLabels(workspaceNodes(1), 2);
    const label = labels.get('n0');
    expect(label).toBeDefined();
    expect(label?.width).toBeGreaterThan(0);
    expect(label?.height).toBeGreaterThan(0);
    expect(['card', 'full']).toContain(label?.tier);
  });

  it('skips hidden and non-workspace nodes', () => {
    const nodes = [
      ...workspaceNodes(1),
      { ...workspaceNodes(1)[0]!, id: 'hidden', visible: false },
      { ...workspaceNodes(1)[0]!, id: 'glyph', workspace: false },
    ];
    const { labels, hidden } = computeHtmlLabels(nodes, 2);
    expect([...labels.keys()]).toEqual(['n0']);
    expect(hidden).toBe(0);
  });
});
