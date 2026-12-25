import { css, html, type TemplateResult } from 'lit';
import { customElement } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import { dispatchCommand } from '../core/commands';
import './components-panel';
import { exitOfflineDemo, startOfflineDemo } from '../core/demo';
import { eventBus } from '../core/events';
import { $lmProvider } from '../core/lm-provider';
import { $agentActivity, $agentRuns, $demoMode } from '../core/store';

@customElement('s-work-status')
export class WorkStatus extends BaseComponent {
  static override styles = css`
    :host { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .badge {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 2px var(--spacing-scale-2, 8px); border-radius: 999px;
      font-size: var(--typography-scale-xxxs, 10px);
      border: 1px solid var(--colors-semantic-border-subtle);
      color: var(--colors-semantic-text-secondary);
      background: var(--colors-semantic-bg-base);
    }
    .demo {
      color: var(--colors-semantic-accent-amber, #d8a657);
      border-color: var(--colors-semantic-accent-amber, #d8a657);
    }
    button {
      background: none; border: none; color: inherit; cursor: pointer;
      font: inherit; padding: 0;
    }
    button:focus-visible { outline: 2px solid var(--colors-semantic-accent-cyan, #5ad4e6); outline-offset: 2px; }
  `;

  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($demoMode);
    this.watch($lmProvider);
    this.watch($agentRuns);
    this.watch($agentActivity);
  }

  private open(id: string): void {
    eventBus.emit('overlay:open', { id });
  }

  private toggleComponents(event: Event): void {
    const panel = this.shadowRoot?.querySelector('s-components-panel') as
      | { toggle(): void }
      | undefined;
    panel?.toggle();
    event.stopPropagation();
  }

  protected override render(): TemplateResult {
    const demo = $demoMode.get();
    const provider = $lmProvider.get();
    const configured = provider.available && provider.id !== 'unknown';
    const runs = $agentRuns.get();
    const activity = $agentActivity.get();
    const approvals = runs.filter((r) => r.status === 'needs_approval').length +
      activity.filter((e) => e.kind === 'approval').length;
    return html`
      ${
        demo
          ? html`<span class="badge demo" data-action="demo-badge">
              Offline demo · scripted
              <button data-action="demo-exit" @click=${exitOfflineDemo}>Exit to setup</button>
            </span>`
          : !configured
            ? html`<span class="badge" data-action="no-model">
                No model configured
                <button data-action="try-demo" @click=${startOfflineDemo}>Try offline demo</button>
                <button data-action="choose-model" @click=${() => dispatchCommand('overlay.provider')}>Choose a model</button>
              </span>`
            : ''
      }
      <span class="badge">
        <button data-action="runs" @click=${() => this.open('timeline')}>Runs (${runs.length})</button>
      </span>
      <span class="badge">
        <button data-action="approvals" @click=${() => this.open('tool-approval')}>Approvals (${approvals})</button>
      </span>
      <span class="badge">
        <button data-action="activity" @click=${() => this.open('events')}>Activity (${activity.length})</button>
      </span>
      <span class="badge">
        <button data-action="components" @click=${this.toggleComponents}>Components</button>
      </span>
      <s-components-panel></s-components-panel>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    's-work-status': WorkStatus;
  }
}
