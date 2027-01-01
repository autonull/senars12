import { html, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { defineSurface } from '../../core/surface';
import { send } from '../../core/index';
import { $memoryBudget, $memoryContent, $memoryFiles } from '../../core/store';
import { DEFAULT_VISIBLE_ROWS, visibleRows } from '../../utils/virtual-list';
import { knowledgeStyles, KnowledgeSurfaceBase } from './shared';

@customElement('s-knowledge-memory')
export class KnowledgeMemory extends KnowledgeSurfaceBase {
  static override styles = knowledgeStyles;
  protected readonly queries = ['memory'] as const;

  @state() private draft = '';
  @state() private shownFiles = DEFAULT_VISIBLE_ROWS;

  protected bindAtoms(): void {
    this.watch($memoryFiles);
    this.watch($memoryContent);
    this.watch($memoryBudget);
  }

  protected override renderContent(): TemplateResult {
    const files = $memoryFiles.get();
    const content = $memoryContent.get();
    const budget = $memoryBudget.get();
    return html`
      <h3>Memory documents ${budget.maxChars ? `(${budget.usedChars ?? 0}/${budget.maxChars} chars)` : ''}</h3>
      ${budget.overflow ? html`<p class="warn" data-action="memory-overflow">Budget exceeded — projection includes paths only.</p>` : ''}
      ${files.length === 0 ? html`<p class="muted">No memory documents.</p>` : ''}
      ${(() => {
        const slice = visibleRows(files, this.shownFiles);
        return html`${slice.items.map(
          (f) => html`<div class="row" data-memory=${f.path}>
            <button data-action="read-memory" @click=${() => send({ type: 'memory.read', path: f.path })}>${f.path}</button>
            <span class="muted">${f.chars} chars</span>
          </div>`
        )}
        ${slice.hidden > 0
          ? html`<button data-action="files-more" @click=${() => (this.shownFiles = slice.next)}>Show ${slice.hidden} more</button>`
          : ''}`;
      })()}
      ${content
        ? html`
          <textarea data-action="memory-editor" .value=${this.draft || content.content}
            @input=${(e: Event) => {
              this.draft = (e.target as HTMLTextAreaElement).value;
            }}></textarea>
          <button data-action="save-memory" @click=${() => {
            send({
              type: 'memory.write',
              path: content.path,
              content: this.draft || content.content,
            });
            this.draft = '';
          }}>Save ${content.path}</button>
        `
        : html`<p class="muted">Select a document to edit.</p>`}
    `;
  }
}

defineSurface({ id: 'knowledge-memory', title: 'Memory', group: 'knowledge', placement: 'panel' }, KnowledgeMemory);

declare global {
  interface HTMLElementTagNameMap {
    's-knowledge-memory': KnowledgeMemory;
  }
}
