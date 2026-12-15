import { css, html, LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';

interface ToolCall {
  id: string;
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  riskLevel: 'low' | 'medium' | 'high';
  requiresConfirmation: boolean;
}

@customElement('sg-tool-approval')
export class ToolApproval extends LitElement {
  static override styles = css`
    :host {
      display: block;
    }
    .approval {
      @apply rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 overflow-hidden;
    }
    .approval.high-risk {
      @apply border-red-300 dark:border-red-700;
    }
    .header {
      @apply flex items-center gap-3 px-4 py-3 border-b border-gray-200 dark:border-gray-700;
    }
    .high-risk .header {
      @apply bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-700;
    }
    .icon {
      @apply flex-shrink-0;
    }
    .info {
      @apply flex-1 min-w-0;
    }
    .name {
      @apply font-medium text-gray-900 dark:text-white;
    }
    .description {
      @apply text-sm text-gray-500 dark:text-gray-400 truncate;
    }
    .risk-badge {
      @apply px-2 py-0.5 rounded-full text-xs font-medium;
    }
    .risk-low {
      @apply bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300;
    }
    .risk-medium {
      @apply bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300;
    }
    .risk-high {
      @apply bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300;
    }
    .params {
      @apply p-4 border-t border-gray-200 dark:border-gray-700;
    }
    .param {
      @apply mb-3 last:mb-0;
    }
    .param-label {
      @apply text-xs font-medium text-gray-500 dark:text-gray-400 mb-1;
    }
    .param-value {
      @apply font-mono text-sm bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded;
    }
    .actions {
      @apply flex items-center justify-end gap-2 px-4 py-3 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800;
    }
    .warning {
      @apply flex items-center gap-2 text-sm text-yellow-700 dark:text-yellow-300 p-3 bg-yellow-50 dark:bg-yellow-900/20 border-t border-yellow-200 dark:border-yellow-800;
    }
  `;

  @property({ type: Object }) tool!: ToolCall;
  @property({ type: Boolean }) showParameters = true;
  @state() private _expanded = false;

  private approve() {
    this.dispatchEvent(new CustomEvent('sg-approve', { detail: this.tool, composed: true }));
  }

  private deny() {
    this.dispatchEvent(new CustomEvent('sg-deny', { detail: this.tool, composed: true }));
  }

  private toggleExpand() {
    this._expanded = !this._expanded;
  }

  override render() {
    const riskClasses = {
      'risk-low': this.tool.riskLevel === 'low',
      'risk-medium': this.tool.riskLevel === 'medium',
      'risk-high': this.tool.riskLevel === 'high',
    };

    const approvalClasses = {
      approval: true,
      'high-risk': this.tool.riskLevel === 'high',
    };

    return html`
      <div class=${classMap(approvalClasses)}>
        <div class="header">
          <div class="icon">
            <sg-icon name="terminal" size="md" style="color: var(--icon-color)"></sg-icon>
          </div>
          <div class="info">
            <div class="name">${this.tool.name}</div>
            <div class="description">${this.tool.description}</div>
          </div>
          <span class="risk-badge ${classMap(riskClasses)}">${this.tool.riskLevel}</span>
        </div>
        ${
          this.showParameters && Object.keys(this.tool.parameters).length > 0
            ? html`
              <div class="params">
                <sg-button variant="ghost" size="sm" @sg-click=${this.toggleExpand}>
                  <sg-icon name=${this._expanded ? 'chevronUp' : 'chevronDown'} size="xs"></sg-icon>
                  Parameters
                </sg-button>
                ${
                  this._expanded
                    ? html`
                      <div class="mt-3 space-y-3">
                        ${Object.entries(this.tool.parameters).map(
                          ([key, value]) => html`
                            <div class="param">
                              <div class="param-label">${key}</div>
                              <div class="param-value">${JSON.stringify(value, null, 2)}</div>
                            </div>
                          `
                        )}
                      </div>
                    `
                    : ''
                }
              </div>
            `
            : ''
        }
        ${
          this.tool.requiresConfirmation
            ? html`
              <div class="warning">
                <sg-icon name="warning" size="sm"></sg-icon>
                <span>This action requires confirmation</span>
              </div>
            `
            : ''
        }
        <div class="actions">
          <sg-button variant="ghost" @sg-click=${this.deny}>Deny</sg-button>
          <sg-button variant=${this.tool.riskLevel === 'high' ? 'danger' : 'primary'} @sg-click=${this.approve}>
            ${this.tool.requiresConfirmation ? 'Confirm' : 'Approve'}
          </sg-button>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-tool-approval': ToolApproval;
  }
}
