import { html, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { defineSurface } from '../../core/surface';
import { send } from '../../core/index';
import { $artifactContent, $artifactExport, $artifacts, $shareUrl } from '../../core/store';
import { DEFAULT_VISIBLE_ROWS, visibleRows } from '../../utils/virtual-list';
import { knowledgeStyles, KnowledgeSurfaceBase } from './shared';

@customElement('s-knowledge-notebook')
export class KnowledgeNotebook extends KnowledgeSurfaceBase {
  static override styles = knowledgeStyles;
  protected readonly queries = ['artifacts'] as const;

  @state() private shownArtifacts = DEFAULT_VISIBLE_ROWS;

  protected bindAtoms(): void {
    this.watch($artifacts);
    this.watch($artifactContent);
    this.watch($artifactExport);
    this.watch($shareUrl);
  }

  protected override renderContent(): TemplateResult {
    const artifactList = $artifacts.get();
    const artifact = $artifactContent.get();
    const exported = $artifactExport.get();
    const share = $shareUrl.get();
    return html`
      <h3>Notebook &amp; export</h3>
      ${artifactList.length === 0 ? html`<p class="muted">No artifacts available.</p>` : ''}
      ${(() => {
        const slice = visibleRows(artifactList, this.shownArtifacts);
        return html`${slice.items.map(
          (a) => html`<div class="row" data-artifact=${a.id}>
            <button data-action="read-artifact" @click=${() => send({ type: 'artifacts.read', id: a.id })}>${a.title}</button>
            <span class="muted">${a.format}${a.size !== undefined ? ` · ${a.size} chars` : ''}</span>
          </div>`
        )}
        ${slice.hidden > 0
          ? html`<button data-action="artifacts-more" @click=${() => (this.shownArtifacts = slice.next)}>Show ${slice.hidden} more</button>`
          : ''}`;
      })()}
      <div class="toolbar">
        <button data-action="export-markdown" @click=${() => send({ type: 'artifacts.export', format: 'markdown' })}>Export Markdown</button>
        <button data-action="export-mermaid" @click=${() => send({ type: 'artifacts.export', format: 'mermaid' })}>Export Mermaid</button>
        <button data-action="export-narsese" @click=${() => send({ type: 'artifacts.export', format: 'narsese' })}>Export Narsese</button>
        <button data-action="create-share" @click=${() => send({ type: 'share.create', title: 'Notebook brief' })}>Share link</button>
      </div>
      ${artifact ? html`<pre data-action="artifact-content">${artifact.content}</pre>` : ''}
      ${exported
        ? html`
          <h4>${exported.filename}</h4>
          <pre data-action="artifact-export">${exported.content}</pre>
          <button data-action="download-export" @click=${() => {
            const blob = new Blob([exported.content], { type: 'text/plain' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = exported.filename;
            link.click();
            URL.revokeObjectURL(link.href);
          }}>Download</button>
        `
        : ''}
      ${share
        ? html`<div class="row" data-action="share-url">
          <span class="mono">${share}</span>
          <button data-action="copy-share" @click=${() => void navigator.clipboard?.writeText(share)}>Copy</button>
        </div>`
        : ''}
    `;
  }
}

defineSurface({ id: 'knowledge-notebook', title: 'Notebook', group: 'knowledge', placement: 'panel' }, KnowledgeNotebook);

declare global {
  interface HTMLElementTagNameMap {
    's-knowledge-notebook': KnowledgeNotebook;
  }
}
