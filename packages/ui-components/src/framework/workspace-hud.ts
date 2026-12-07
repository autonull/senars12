import { css, html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';

interface HUDMetric {
  id: string;
  label: string;
  value: string | number;
  trend?: number;
  unit?: string;
  status?: 'normal' | 'warning' | 'critical';
}

interface HUDAction {
  id: string;
  label: string;
  icon?: string;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
}

@customElement('sg-workspace-hud')
export class WorkspaceHUD extends LitElement {
  static override styles = css`
    :host {
      display: block;
    }
    .hud {
      @apply flex flex-col h-full;
    }
    .metrics {
      @apply grid grid-cols-2 gap-3 p-4;
    }
    .metric {
      @apply rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-4;
    }
    .metric.warning {
      @apply border-yellow-300 dark:border-yellow-700;
    }
    .metric.critical {
      @apply border-red-300 dark:border-red-700;
    }
    .metric-label {
      @apply text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide;
    }
    .metric-value {
      @apply text-2xl font-mono font-bold text-gray-900 dark:text-white mt-1;
    }
    .metric-trend {
      @apply flex items-center gap-1 mt-1 text-sm;
    }
    .trend-up {
      @apply text-green-600 dark:text-green-400;
    }
    .trend-down {
      @apply text-red-600 dark:text-red-400;
    }
    .actions {
      @apply flex flex-wrap gap-2 p-4 border-t border-gray-200 dark:border-gray-700;
    }
    .status-bar {
      @apply flex items-center justify-between px-4 py-2 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-sm text-gray-500 dark:text-gray-400;
    }
    .status-item {
      @apply flex items-center gap-2;
    }
    .status-dot {
      @apply w-2 h-2 rounded-full;
    }
    .status-dot.normal {
      @apply bg-green-500;
    }
    .status-dot.warning {
      @apply bg-yellow-500;
    }
    .status-dot.critical {
      @apply bg-red-500;
    }
  `;

  @property({ type: Array }) metrics: HUDMetric[] = [];
  @property({ type: Array }) actions: HUDAction[] = [];
  @property({ type: Array }) statusItems: Array<{
    label: string;
    status: 'normal' | 'warning' | 'critical';
  }> = [];

  private handleAction(action: HUDAction) {
    if (action.disabled) return;
    this.dispatchEvent(new CustomEvent('sg-action', { detail: action, composed: true }));
  }

  override render() {
    return html`
      <div class="hud">
        <div class="metrics">
          ${this.metrics.map(
            (metric) => html`
              <div class="metric ${classMap({ warning: metric.status === 'warning', critical: metric.status === 'critical' })}">
                <div class="metric-label">${metric.label}</div>
                <div class="metric-value">${metric.value}${metric.unit ? html`<span class="text-sm font-normal text-gray-500 dark:text-gray-400 ml-1">${metric.unit}</span>` : ''}</div>
                ${
                  metric.trend !== undefined
                    ? html`
                      <div class="metric-trend ${metric.trend > 0 ? 'trend-up' : metric.trend < 0 ? 'trend-down' : ''}">
                        <sg-icon name=${metric.trend > 0 ? 'chevronUp' : metric.trend < 0 ? 'chevronDown' : 'minus'} size="xs"></sg-icon>
                        <span>${metric.trend > 0 ? '+' : ''}${metric.trend.toFixed(1)}%</span>
                      </div>
                    `
                    : ''
                }
              </div>
            `
          )}
        </div>
        ${
          this.actions.length > 0
            ? html`
              <div class="actions">
                ${this.actions.map(
                  (action) => html`
                    <sg-button
                      variant=${action.variant || 'secondary'}
                      size="sm"
                      ?disabled=${action.disabled}
                      @sg-click=${() => this.handleAction(action)}
                    >
                      ${action.icon ? html`<sg-icon name=${action.icon} size="xs"></sg-icon>` : ''}
                      ${action.label}
                    </sg-button>
                  `
                )}
              </div>
            `
            : ''
        }
        ${
          this.statusItems.length > 0
            ? html`
              <div class="status-bar">
                <div class="flex items-center gap-4">
                  ${this.statusItems.map(
                    (item) => html`
                      <div class="status-item">
                        <span class="status-dot ${item.status}"></span>
                        <span>${item.label}</span>
                      </div>
                    `
                  )}
                </div>
              </div>
            `
            : ''
        }
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-workspace-hud': WorkspaceHUD;
  }
}
