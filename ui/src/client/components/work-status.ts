import { css, html, type TemplateResult } from 'lit';
import { customElement } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import { dispatchCommand } from '../core/commands';
import { send } from '../core/index';
import './components-panel';
import { exitOfflineDemo, startOfflineDemo } from '../core/demo';
import { $lmProvider } from '../core/lm-provider';
import { $agentActivity, $agentApprovals, $agentBackends, $agentPending, $agentRuns, $agentStatus, $demoMode } from '../core/store';
import './runs-panel';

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
    button, select {
      background: none; border: none; color: inherit; cursor: pointer;
      font: inherit; padding: 0;
    }
    button:focus-visible, select:focus-visible { outline: 2px solid var(--colors-semantic-accent-cyan, #5ad4e6); outline-offset: 2px; }
  `;

  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($demoMode);
    this.watch($lmProvider);
    this.watch($agentRuns);
    this.watch($agentActivity);
    this.watch($agentApprovals);
    this.watch($agentPending);
    this.watch($agentStatus);
    this.watch($agentBackends);
  }

  private toggleRuns(tab: 'runs' | 'approvals' | 'activity', event: Event): void {
    const panel = this.shadowRoot?.querySelector('s-runs-panel') as
      | { toggle(tab: 'runs' | 'approvals' | 'activity'): void }
      | undefined;
    panel?.toggle(tab);
    event.stopPropagation();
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
    const approvals = $agentApprovals.get().length;
    const pending = $agentPending.get().length;
    const agent = $agentStatus.get();
    const backends = $agentBackends.get();
    const agentState = agent?.state;
    const resilience = agent?.resilience;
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
      ${backends.length > 1 ? html`
        <span class="badge">
          <select aria-label="Agent backend" data-action="agent-select"
            @change=${(e: Event) => send({ type: 'agent.select', id: (e.target as HTMLSelectElement).value })}>
            ${backends.map((b) => html`<option value=${b.id} ?selected=${b.id === agent?.id}>${b.name}</option>`)}
          </select>
        </span>
      ` : ''}
      ${agentState && agentState !== 'idle' ? html`<span class="badge" data-action="agent-state">${agentState}</span>` : ''}
      ${resilience?.usedBackup ? html`<span class="badge demo" data-action="backup-used">Backup used: ${resilience.lastBackupReason ?? 'fallback'}</span>` : resilience?.backupConfigured ? html`<span class="badge" data-action="backup-ready">Backup ready</span>` : ''}
      <span class="badge">
        <button data-action="runs" @click=${(e: Event) => this.toggleRuns('runs', e)}>Runs (${runs.length})</button>
      </span>
      ${pending ? html`<span class="badge demo" data-action="pending">Pending (${pending})</span>` : ''}
      <span class="badge">
        <button data-action="approvals" @click=${(e: Event) => this.toggleRuns('approvals', e)}>Approvals (${approvals})</button>
      </span>
      <span class="badge">
        <button data-action="activity" @click=${(e: Event) => this.toggleRuns('activity', e)}>Activity (${activity.length})</button>
      </span>
      <span class="badge">
        <button data-action="components" @click=${this.toggleComponents}>Components</button>
      </span>
      <s-runs-panel></s-runs-panel>
      <s-components-panel></s-components-panel>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    's-work-status': WorkStatus;
  }
}
