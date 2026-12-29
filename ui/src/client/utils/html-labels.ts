import { getLoDTier, HTML_BODY_BUDGET, showsHtmlBody } from './graph-scaling';

export interface HtmlLabelData {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** The LoD tier for this label. */
  tier: 'card' | 'full';
}

/** The bodies that earned a mount, and how many were held back by the budget. */
export interface HtmlLabelBudget {
  labels: Map<string, HtmlLabelData>;
  /** Candidates that would have mounted but lost to the cap — surfaced, not silent (§Move 2.2). */
  hidden: number;
}

/** One node that could mount an HTML body, ranked against the others. */
export interface HtmlLabelCandidate {
  id: string;
  importance: number;
  /** Rendered area (px²) — the tie-breaker so the larger node keeps its body. */
  area: number;
}

/** Rendered geometry for one candidate node. */
export interface HtmlLabelNode {
  id: string;
  importance: number;
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
  workspace: boolean;
}

/**
 * The ids that earn an HTML body, capped at `budget` (§Move 2.2). Most important
 * first, then the largest, then by id, so a dense graph mounts a bounded number
 * of workspace bodies and the rest fall back to their card/label tier.
 * Deterministic: the same graph always selects the same bodies.
 */
export function selectHtmlLabels(
  candidates: readonly HtmlLabelCandidate[],
  budget: number = HTML_BODY_BUDGET
): string[] {
  return [...candidates]
    .sort((a, b) => b.importance - a.importance || b.area - a.area || a.id.localeCompare(b.id))
    .slice(0, Math.max(0, Math.floor(budget)))
    .map((candidate) => candidate.id);
}

/**
 * Budget HTML overlays for a rendered graph scene. The adapter supplies
 * engine-neutral geometry; visibility and LoD policy stay shared.
 */
export function computeHtmlLabels(
  nodes: readonly HtmlLabelNode[],
  zoom: number,
  budget: number = HTML_BODY_BUDGET
): HtmlLabelBudget {
  const candidates: HtmlLabelCandidate[] = [];
  const geometry = new Map<
    string,
    { x: number; y: number; width: number; height: number; tier: 'card' | 'full' }
  >();

  for (const node of nodes) {
    if (!node.visible || !node.workspace) continue;
    const importance = node.importance;
    if (!showsHtmlBody(zoom, importance, true)) continue;
    const tier = getLoDTier(zoom, importance, true) as 'card' | 'full' | 'label' | 'glyph';
    candidates.push({ id: node.id, importance, area: node.width * node.height });
    geometry.set(node.id, {
      x: node.x - node.width / 2,
      y: node.y - node.height / 2,
      width: node.width,
      height: node.height,
      tier: tier === 'full' ? 'full' : 'card',
    });
  }

  const chosen = selectHtmlLabels(candidates, budget);
  const labels = new Map<string, HtmlLabelData>();
  for (const id of chosen) {
    const box = geometry.get(id);
    if (box) labels.set(id, { id, ...box });
  }
  return { labels, hidden: candidates.length - labels.size };
}
