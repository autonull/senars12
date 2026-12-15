import { css, html, LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';

interface ArtifactData {
  id: string;
  type: 'code' | 'markdown' | 'image' | 'file' | 'json';
  title: string;
  content: string;
  language?: string;
  metadata?: Record<string, unknown>;
}

@customElement('sg-artifact')
export class Artifact extends LitElement {
  static override styles = css`
    :host {
      display: block;
    }
    .artifact {
      @apply rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 overflow-hidden;
    }
    .header {
      @apply flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800;
    }
    .title {
      @apply font-medium text-gray-900 dark:text-white truncate;
    }
    .badge {
      @apply text-xs px-2 py-0.5 rounded bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300;
    }
    .content {
      @apply p-4 overflow-auto;
    }
    .code-content {
      @apply font-mono text-sm bg-gray-900 dark:bg-gray-950 rounded-lg p-4 overflow-auto;
    }
    .markdown-content {
      @apply prose prose-sm dark:prose-invert max-w-none;
    }
    .actions {
      @apply flex items-center gap-2 px-4 py-3 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800;
    }
  `;

  @property({ type: Object }) artifact!: ArtifactData;
  @property({ type: Boolean }) showActions = true;
  @state() private _copied = false;

  private copyContent() {
    navigator.clipboard.writeText(this.artifact.content);
    this._copied = true;
    setTimeout(() => (this._copied = false), 2000);
    this.dispatchEvent(
      new CustomEvent('sg-copy', { detail: this.artifact.content, composed: true })
    );
  }

  private downloadContent() {
    const blob = new Blob([this.artifact.content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${this.artifact.title}.${this.getExtension()}`;
    a.click();
    URL.revokeObjectURL(url);
    this.dispatchEvent(new CustomEvent('sg-download', { detail: this.artifact, composed: true }));
  }

  private getExtension(): string {
    switch (this.artifact.type) {
      case 'code':
        return this.artifact.language || 'txt';
      case 'markdown':
        return 'md';
      case 'json':
        return 'json';
      default:
        return 'txt';
    }
  }

  override render() {
    const contentClasses = {
      'code-content': this.artifact.type === 'code',
      'markdown-content': this.artifact.type === 'markdown',
      content: true,
    };

    return html`
      <div class="artifact">
        <div class="header">
          <div class="flex items-center gap-3">
            <sg-icon name=${this.getIcon()} size="sm"></sg-icon>
            <span class="title">${this.artifact.title}</span>
            <span class="badge">${this.artifact.type}</span>
          </div>
          ${
            this.showActions
              ? html`
                <div class="actions">
                  <sg-button variant="ghost" size="sm" @sg-click=${this.copyContent}>
                    <sg-icon name="code" size="xs"></sg-icon>
                    ${this._copied ? 'Copied!' : 'Copy'}
                  </sg-button>
                  <sg-button variant="ghost" size="sm" @sg-click=${this.downloadContent}>
                    <sg-icon name="download" size="xs"></sg-icon>
                    Download
                  </sg-button>
                </div>
              `
              : ''
          }
        </div>
        <div class=${classMap(contentClasses)}>
          ${
            this.artifact.type === 'code'
              ? html`<pre><code class="language-${this.artifact.language || ''}">${this.artifact.content}</code></pre>`
              : this.artifact.type === 'markdown'
                ? html`<div .innerHTML=${this.artifact.content}></div>`
                : this.artifact.type === 'json'
                  ? html`<pre>${JSON.stringify(JSON.parse(this.artifact.content), null, 2)}</pre>`
                  : html`<pre>${this.artifact.content}</pre>`
          }
        </div>
      </div>
    `;
  }

  private getIcon(): string {
    switch (this.artifact.type) {
      case 'code':
        return 'code';
      case 'markdown':
        return 'file';
      case 'json':
        return 'database';
      case 'image':
        return 'image';
      default:
        return 'file';
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-artifact': Artifact;
  }
}
