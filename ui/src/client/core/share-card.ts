import { blockGlyphId, glyphFor, sourceGlyphId } from '../utils/glyph-registry';
import { claimId } from './workspace-projection';
import type { SemanticBlock, WorkspaceGraph } from './workspace-graph';

export interface ShareCardModel {
  readonly id: string;
  readonly title: string;
  readonly kind: string;
  readonly glyph: string;
  readonly glyphLabel: string;
  readonly hueToken?: string;
  readonly truth?: { readonly frequency: number; readonly confidence: number };
  readonly provenance: string;
  readonly provenanceGlyph: string;
  readonly links: readonly string[];
}

const provenanceSource = (createdBy: string): string => {
  const mapped: Record<string, string> = {
    reasoner: 'nal',
    lm: 'lm',
    user: 'human',
    tool: 'perceived',
    system: 'peer',
  };
  return mapped[createdBy] ?? sourceGlyphId(createdBy);
};

export function shareCardModel(block: SemanticBlock, graph?: WorkspaceGraph): ShareCardModel {
  const glyphId = blockGlyphId(block.kind) ?? 'unknown';
  const entry = glyphFor(glyphId);
  const uncertainty = block.uncertainty;
  const linksTouching = graph
    ? [...graph.links.values()].filter(
        (link) => link.source === block.id || link.target === block.id
      )
    : [];
  const links = linksTouching
    .slice(0, 6)
    .map((link) => {
      const source = graph?.blocks.get(link.source)?.title ?? link.source;
      const target = graph?.blocks.get(link.target)?.title ?? link.target;
      return `${link.kind}: ${source} → ${target}`;
    });
  return {
    id: block.id,
    title: block.title ?? block.text ?? block.id,
    kind: block.kind,
    glyph: entry?.glyph ?? '',
    glyphLabel: entry?.label ?? block.kind,
    hueToken: entry?.hue,
    truth: uncertainty
      ? { frequency: uncertainty.frequency, confidence: uncertainty.confidence }
      : undefined,
    provenance: block.createdBy,
    provenanceGlyph: glyphFor(provenanceSource(block.createdBy))?.glyph ?? '',
    links,
  };
}

export function selectedShareBlock(graph: WorkspaceGraph): SemanticBlock | undefined {
  const selection = [...graph.selection];
  const candidates = [...selection, graph.focus].filter(
    (id): id is string => typeof id === 'string' && id.length > 0
  );
  for (const id of candidates) {
    const direct = graph.blocks.get(id);
    if (direct) return direct;
    const claim = graph.blocks.get(claimId(id));
    if (claim) return claim;
    const match = [...graph.blocks.values()].find((block) => block.title === id);
    if (match) return match;
  }
  return undefined;
}

const cssToken = (path: string | undefined): string => {
  if (!path || typeof window === 'undefined') return 'gray';
  const value = getComputedStyle(document.documentElement).getPropertyValue(
    `--${path.replace(/\./g, '-')}`
  );
  return value.trim() || 'gray';
};

const wrap = (text: string, maxChars: number): string[] => {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length > maxChars && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 4);
};

/** Render a share-card model onto a canvas and return a PNG blob. */
export async function shareCardPng(model: ShareCardModel): Promise<Blob | null> {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const bg = cssToken('colors.primitive.panel-solid');
  const panel = cssToken('colors.primitive.panel');
  const border = cssToken('colors.semantic.border-subtle');
  const primary = cssToken('colors.semantic.text-primary');
  const secondary = cssToken('colors.semantic.text-secondary');
  const muted = cssToken('colors.semantic.text-muted');
  const accent = cssToken('colors.semantic.accent-primary');
  const hue = cssToken(model.hueToken);

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 32, canvas.width - 64, canvas.height - 64);
  ctx.fillStyle = panel;
  ctx.fillRect(56, 56, canvas.width - 112, canvas.height - 112);

  ctx.fillStyle = hue;
  ctx.fillRect(56, 56, 8, canvas.height - 112);

  ctx.font = '44px ui-sans-serif, system-ui, sans-serif';
  ctx.fillStyle = primary;
  ctx.fillText(`${model.glyph} ${model.glyphLabel}`.trim(), 100, 140);

  ctx.font = '52px ui-monospace, monospace';
  ctx.fillStyle = primary;
  wrap(model.title, 34).forEach((line, index) => {
    ctx.fillText(line, 100, 230 + index * 64);
  });

  const truthY = 520;
  if (model.truth) {
    ctx.font = '32px ui-monospace, monospace';
    ctx.fillStyle = accent;
    ctx.fillText(
      `f ${model.truth.frequency.toFixed(2)} · c ${model.truth.confidence.toFixed(2)}`,
      100,
      truthY
    );
  } else {
    ctx.font = '32px ui-monospace, monospace';
    ctx.fillStyle = muted;
    ctx.fillText(`${glyphFor('unknown')?.glyph ?? ''} truth unknown`, 100, truthY);
  }

  ctx.font = '24px ui-monospace, monospace';
  ctx.fillStyle = secondary;
  model.links.slice(0, 3).forEach((line, index) => {
    ctx.fillText(line.slice(0, 100), 100, truthY + 48 + index * 32);
  });

  ctx.font = '26px ui-sans-serif, system-ui, sans-serif';
  ctx.fillStyle = muted;
  ctx.fillText(
    `${model.provenanceGlyph} ${model.provenance} · ${model.kind} · SeNARS`,
    100,
    canvas.height - 104
  );

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}

export async function exportShareCard(model: ShareCardModel): Promise<boolean> {
  const blob = await shareCardPng(model);
  if (!blob || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `senars-share-${model.id.replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 60) || 'card'}.png`;
  link.click();
  URL.revokeObjectURL(url);
  return true;
}
