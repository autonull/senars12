/**
 * The one rendering of a block's **body** (§1.4/§2.4) — the part a block is made
 * of, without any host's chrome. The Notebook renders blocks in its reading
 * column; the graph hover popover renders the *same* body as a card, so a
 * preview and the block it stands for cannot drift apart and an artifact view is
 * never re-implemented per surface.
 *
 * Lit nodes only: an engine term is untrusted text, so it is escaped by
 * construction and there is no `innerHTML` sink on this path.
 */

import { css, html, nothing, type TemplateResult } from 'lit';
import { artifactViewSpec } from '../core/artifacts';
import { payloadOf, type TableData } from '../core/block-payload';
import { resolveSource, type Source } from '../core/citations';
import { discardEntryWithUndo } from '../core/document';
import { eventBus } from '../core/events';
import { tokenizeInline } from '../core/inline-text';
import type { ViewSpec } from '../core/view-spec';
import type { SemanticBlock } from '../core/workspace-graph';

/** Styles for the body markup below; compose into any host that renders a body. */
export const blockBodyStyles = css`
  .text { color: var(--colors-semantic-text-primary); font-family: var(--typography-fontFamilies-ui); font-size: var(--typography-scale-base); line-height: var(--typography-lineHeights-relaxed); white-space: pre-wrap; word-break: break-word; }
  .heading { margin: 0; color: var(--colors-semantic-text-primary); font-family: var(--typography-fontFamilies-ui); }
  .code { margin: 0; padding: var(--spacing-scale-3); border-radius: 6px; background: var(--colors-semantic-bg-base); overflow: auto; }
  .code code { font-family: var(--typography-fontFamilies-data); font-size: var(--typography-scale-xs); color: var(--colors-semantic-text-secondary); }
  .image { max-width: 100%; border-radius: 6px; }
  .citation { color: var(--colors-semantic-accent-primary); font-family: var(--typography-fontFamilies-data); font-size: var(--typography-scale-sm); text-decoration: none; }
  .citation:hover { text-decoration: underline; }
  .cite-index { color: var(--colors-semantic-text-muted); }
  .cite-ref { color: var(--colors-semantic-accent-primary); text-decoration: none; }
  .cite-ref:hover { text-decoration: underline; }
  .list { margin: 0; padding-left: var(--spacing-scale-4); color: var(--colors-semantic-text-primary); font-size: var(--typography-scale-base); line-height: var(--typography-lineHeights-relaxed); }
  table.data { border-collapse: collapse; width: 100%; font-size: var(--typography-scale-sm); color: var(--colors-semantic-text-primary); }
  table.data th, table.data td { border: 1px solid var(--colors-semantic-border-subtle); padding: var(--spacing-scale-1) var(--spacing-scale-2); text-align: left; }
  table.data th { color: var(--colors-semantic-text-secondary); font-weight: var(--typography-fontWeights-medium); }
  .embed-capped { display: flex; align-items: center; gap: var(--spacing-scale-2); padding: var(--spacing-scale-2) var(--spacing-scale-3); border: 1px dashed var(--colors-semantic-border-subtle); border-radius: 6px; color: var(--colors-semantic-text-secondary); font-size: var(--typography-scale-sm); }
  .embed-capped-label { flex: 1; }
  .embed-capped-note { color: var(--colors-semantic-text-muted); font-size: var(--typography-scale-xs); }
  .embed-expand { padding: 1px 6px; border: 1px solid var(--colors-semantic-border-subtle); border-radius: var(--borderRadius-scale-sm); background: transparent; color: var(--colors-semantic-accent-primary); cursor: pointer; font-family: inherit; font-size: inherit; }
  .embed-live, .embed-capped { animation: lod-enter var(--transitions-fast); }
  @keyframes lod-enter { from { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .embed-live, .embed-capped { animation: none; } }
  .unparsed { display: flex; flex-direction: column; gap: var(--spacing-scale-2); padding: var(--spacing-scale-3); border-left: 3px solid var(--colors-primitive-error); border-radius: 4px; background: var(--colors-semantic-bg-panel-solid); }
  .unparsed-reason { color: var(--colors-semantic-text-secondary); font-size: var(--typography-scale-sm); }
  .unparsed-template { font-family: var(--typography-fontFamilies-data); background: var(--colors-semantic-bg-base); padding: var(--spacing-scale-1) var(--spacing-scale-2); border-radius: 4px; color: var(--colors-semantic-text-primary); }
  .unparsed-actions { display: flex; gap: var(--spacing-scale-2); flex-wrap: wrap; }
  .unparsed-actions button { font: inherit; font-size: var(--typography-scale-xs); padding: 2px 8px; border: 1px solid var(--colors-semantic-border-subtle); border-radius: var(--borderRadius-scale-sm); background: transparent; color: var(--colors-semantic-accent-primary); cursor: pointer; }
  .unparsed-actions button:hover { border-color: var(--colors-semantic-accent-primary); }
`;

/**
 * How deep a projection may nest: a projection inside a projection renders live;
 * one more level is a `card` with an expand affordance (§Move 2.1). Bounds the
 * fractal so a block whose body is a graph of blocks cannot recurse without end.
 */
export const MAX_EMBED_DEPTH = 2;

/** Whether a body at this embed depth has spent its nesting budget. */
export const embedDepthExceeded = (depth: number): boolean => depth >= MAX_EMBED_DEPTH;

/** The one way a block renders through the view system: its own instruction, or its artifact's. */
const embedded = (spec: ViewSpec, depth: number): TemplateResult =>
  html`<s-view
    class="embed-live"
    .spec=${spec}
    .chrome=${false}
    .budget=${'embedded'}
    .depth=${depth}
  ></s-view>`;

/** The bounded stand-in for a projection too deep to mount: a card, and an expand. */
const cappedEmbed = (block: SemanticBlock, spec: ViewSpec): TemplateResult => html`
  <div class="embed-capped" title="Nested projections stop at depth ${MAX_EMBED_DEPTH}">
    <span class="embed-capped-label">${spec.title ?? 'Nested view'}</span>
    <span class="embed-capped-note">depth limit</span>
    <button class="embed-expand" @click=${() => eventBus.emit('overlay:open', { id: 'artifact', ref: block.id })}>
      Expand
    </button>
  </div>
`;

/** A block's artifact: rendered live while within the depth budget, capped beyond it. */
const embed = (
  block: SemanticBlock,
  spec: ViewSpec,
  depth: number,
  tier?: NodeTier
): TemplateResult => (embedDepthExceeded(depth) ? cappedEmbed(block, spec) : embedded(spec, depth));

/** Render tier for body detail level. */
export type NodeTier = 'card' | 'full';

const renderTable = (data: TableData): TemplateResult => html`
  <table class="data">
    <thead><tr>${data.headers.map((cell) => html`<th>${cell}</th>`)}</tr></thead>
    <tbody>
      ${data.rows.map((row) => html`<tr>${row.map((cell) => html`<td>${cell}</td>`)}</tr>`)}
    </tbody>
  </table>
`;

/** The inline Markdown subset as Lit nodes — no `innerHTML`, so text is escaped by construction. */
function renderInline(text: string, sources: readonly Source[], tier?: NodeTier): unknown[] {
  return tokenizeInline(text).map((token) => {
    switch (token.type) {
      case 'code':
        return html`<code>${token.value}</code>`;
      case 'strong':
        return html`<strong>${token.value}</strong>`;
      case 'em':
        return html`<em>${token.value}</em>`;
      case 'link':
        return html`<a href=${token.href} target="_blank" rel="noreferrer">${token.value}</a>`;
      case 'citation': {
        const source = resolveSource(token.key, sources);
        return source
          ? html`<a
              class="cite-ref"
              href=${source.href}
              target="_blank"
              rel="noreferrer"
              title=${source.label ?? source.href}
              >[${token.key}]</a
            >`
          : `[${token.key}]`;
      }
      default:
        return token.value;
    }
  });
}

/** Truncate text to a summary for card tier. */
function truncateForCard(text: string | undefined, maxLines = 3): string {
  if (!text) return '';
  const lines = text.split('\n');
  if (lines.length <= maxLines) return text;
  return lines.slice(0, maxLines).join('\n') + '…';
}

function renderHeading(
  block: SemanticBlock,
  sources: readonly Source[],
  tier?: NodeTier
): TemplateResult {
  const body = renderInline(
    tier === 'card'
      ? truncateForCard(block.text ?? block.title ?? '')
      : (block.text ?? block.title ?? ''),
    sources,
    tier
  );
  switch (Math.min(Math.max(block.level ?? 2, 1), 6)) {
    case 1:
      return html`<h1 class="heading">${body}</h1>`;
    case 2:
      return html`<h2 class="heading">${body}</h2>`;
    case 3:
      return html`<h3 class="heading">${body}</h3>`;
    case 4:
      return html`<h4 class="heading">${body}</h4>`;
    case 5:
      return html`<h5 class="heading">${body}</h5>`;
    default:
      return html`<h6 class="heading">${body}</h6>`;
  }
}

/**
 * A block's body: its artifact through the view contract when it declares a spec,
 * the typed payload otherwise, and inline text as the fallback. `sources` is the
 * bibliography inline `[n]` references and citation entries resolve against.
 * `depth` counts the projections this body is nested inside, so a fractal body
 * stops at `MAX_EMBED_DEPTH` instead of recursing without end.
 * `tier` controls detail level: 'card' shows truncated summary, 'full' shows everything.
 */
export function renderBlockBody(
  block: SemanticBlock,
  sources: readonly Source[],
  depth = 0,
  tier?: NodeTier
): TemplateResult | typeof nothing {
  if (block.kind === 'heading') return renderHeading(block, sources, tier);
  if (block.kind === 'unparsed') {
    const data = payloadOf(block.data, 'unparsed');
    const reason = data?.reason ?? 'Input could not be parsed into a formal task.';
    const template = data?.template;
    const entryId = data?.entryId;
    return html`<div class="unparsed" data-action="unparsed-turn">
      <div class="text">${block.text ?? ''}</div>
      <div class="unparsed-reason">${reason}</div>
      ${template ? html`<code class="unparsed-template">${template}</code>` : nothing}
      ${
        template || entryId
          ? html`<div class="unparsed-actions">
              ${
                template
                  ? html`
                    <button type="button" data-action="unparsed-edit" @click=${() =>
                      eventBus.emit('composer:prefill', {
                        content: template,
                        mode: 'believe',
                      })}>Edit template</button>
                    <button type="button" data-action="unparsed-send" @click=${() =>
                      eventBus.emit('composer:prefill', {
                        content: template,
                        mode: 'believe',
                        submit: true,
                      })}>Send template</button>
                  `
                  : nothing
              }
              ${
                entryId
                  ? html`<button type="button" data-action="unparsed-discard" @click=${() =>
                      discardEntryWithUndo(entryId)}>Dismiss</button>`
                  : nothing
              }
            </div>`
          : nothing
      }
    </div>`;
  }
  if (block.spec) return embed(block, block.spec, depth, tier);
  if (block.kind === 'image' && block.data) {
    const image = payloadOf(block.data, 'image');
    if (image)
      return html`<img
        class="image"
        src=${image.src}
        alt=${image.alt}
        loading="lazy"
        width=${image.width ?? nothing}
        height=${image.height ?? nothing}
      />`;
  }
  if (block.kind === 'citation' && block.data) {
    const citation = payloadOf(block.data, 'citation');
    if (citation) {
      const source = citation.key ? resolveSource(citation.key, sources) : undefined;
      return html`<a class="citation" href=${citation.href} target="_blank" rel="noreferrer"
        >${source ? html`<span class="cite-index">[${source.index}]</span> ` : ''}${
          citation.label ?? citation.key ?? citation.href
        }</a
      >`;
    }
  }
  if (block.kind === 'code') {
    const spec = artifactViewSpec(block);
    return spec
      ? embed(block, spec, depth, tier)
      : html`<pre class="code"><code>${tier === 'card' ? truncateForCard(block.text) : block.text}</code></pre>`;
  }
  if (block.kind === 'table' && block.data) {
    const spec = artifactViewSpec(block);
    if (spec) return embed(block, spec, depth, tier);
    const data = payloadOf(block.data, 'table');
    if (data) return renderTable(data);
  }
  if (block.kind === 'config-change') {
    const spec = artifactViewSpec(block);
    if (spec) return embed(block, spec, depth, tier);
  }
  if ((block.kind === 'derivation' || block.kind === 'derivation-record') && block.data) {
    const spec = artifactViewSpec(block);
    if (spec) return embed(block, spec, depth, tier);
  }
  if (block.kind === 'list' && block.data) {
    const items = payloadOf(block.data, 'list')?.items;
    if (items) {
      const renderItem = (item: string) =>
        renderInline(tier === 'card' ? truncateForCard(item) : item, sources, tier);
      return html`<ul class="list">
        ${items.map((item) => html`<li>${renderItem(item)}</li>`)}
      </ul>`;
    }
  }
  return block.text
    ? html`<div class="text">${renderInline(tier === 'card' ? truncateForCard(block.text) : block.text, sources, tier)}</div>`
    : nothing;
}
