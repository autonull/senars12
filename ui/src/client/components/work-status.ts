import { css, html, type TemplateResult } from 'lit';
import { customElement } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import { dispatchCommand } from '../core/commands';
import { $graphNodes, $workspaceGraph, send } from '../core/index';
import { exitOfflineDemo } from '../core/demo';
import { eventBus } from '../core/events';
import { $lmProvider, providerLabel } from '../core/lm-provider';
import { SIcon } from './primitives/index';
import { $agentActivity, $agentApprovals, $agentBackends, $agentPending, $agentRuns, $agentStatus, $demoMode } from '../core/store';

@customElement('s-work-status')
export class WorkStatus extends BaseComponent {
  static override styles = css`
    :host { display: inline-flex; align-items: center; gap: var(--spacing-scale-2); flex-wrap: wrap; }
    .badge {
      display: inline-flex; align-items: center; gap: var(--spacing-scale-2);
      min-height: 26px; padding: 0 var(--spacing-scale-3); border-radius: 999px;
      font-size: var(--typography-scale-xs);
      border: 1px solid var(--colors-semantic-border-subtle);
      color: var(--colors-semantic-text-secondary);
      background: var(--colors-semantic-bg-panel);
    }
    .badge.demo {
      color: var(--colors-primitive-accent-amber);
      border-color: var(--colors-primitive-accent-amber);
      background: color-mix(in srgb, var(--colors-semantic-status-reconnecting) 8%, transparent);
    }
    button, select {
      background: none; border: none; color: inherit; cursor: pointer;
      font: inherit; padding: 2px 0;
      transition: var(--transitions-fast);
    }
    .badge button {
      color: var(--colors-semantic-accent-primary);
      font-weight: var(--typography-fontWeights-semibold);
      text-decoration: underline;
      text-underline-offset: 2px;
    }
    .badge button[data-action='choose-model'] { text-decoration: none; display: inline-flex; padding: 0; }
    button:hover { color: var(--colors-semantic-accent-primary); }
    button:focus-visible, select:focus-visible { outline: 2px solid var(--colors-semantic-accent-primary); outline-offset: 2px; }
    details { position: relative; }
    summary {
      list-style: none; cursor: pointer; user-select: none;
      display: inline-flex; align-items: center; gap: var(--spacing-scale-1);
      color: var(--colors-semantic-accent-primary);
      font-weight: var(--typography-fontWeights-semibold);
    }
    summary::-webkit-details-marker { display: none; }
    summary:focus-visible { outline: 2px solid var(--colors-semantic-accent-primary); outline-offset: 2px; }
    summary .count { color: var(--colors-primitive-accent-amber); }
    .menu {
      position: absolute; right: 0; top: calc(100% + 4px); z-index: 200;
      min-width: 180px; padding: var(--spacing-scale-1);
      display: flex; flex-direction: column; gap: var(--spacing-scale-1);
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: var(--borderRadius-component-panel);
      background: var(--colors-semantic-bg-panel-solid);
      box-shadow: var(--shadows-panel);
    }
    .menu button {
      text-align: left; padding: var(--spacing-scale-1) var(--spacing-scale-2);
      border-radius: var(--borderRadius-component-input);
      color: var(--colors-semantic-text-primary); text-decoration: none;
      font-weight: var(--typography-fontWeights-normal);
    }
    .menu button:hover, .menu button:focus-visible { background: var(--colors-semantic-accent-primary-subtle); }
    .menu-label {
      display: flex; flex-direction: column; gap: var(--spacing-scale-1);
      padding: var(--spacing-scale-1) var(--spacing-scale-2);
      color: var(--colors-semantic-text-muted); font-size: var(--typography-scale-xs);
    }
    .menu select { width: 100%; }
    @media (max-width: 640px) {
      .badge { min-height: 24px; padding: 0 var(--spacing-scale-2); }
    }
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
    this.watch($graphNodes);
    this.watch($workspaceGraph);
  }

  private openDrawer(
    section: 'chat' | 'knowledge' | 'agent' | 'operate',
    tab?: 'runs' | 'approvals' | 'activity',
    event?: Event
  ): void {
    eventBus.emit('drawer:open', { section, tab });
    const details = (event?.target as HTMLElement | undefined)?.closest?.('details');
    if (details) details.open = false;
    event?.stopPropagation();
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
          : html`<span class="badge" data-action="model-badge" title="Language model">
              Model: ${configured ? (provider.model ?? providerLabel(provider.id)) : 'None'}
              <button data-action="choose-model" aria-label="Choose a model" title="Choose a model"
                @click=${() => dispatchCommand('overlay.provider')}><s-icon name="settings" size="12"></s-icon></button>
            </span>`
      }

      ${agentState && agentState !== 'idle' ? html`<span class="badge" data-action="agent-state">${agentState}</span>` : ''}
      ${resilience?.usedBackup ? html`<span class="badge demo" data-action="backup-used">Backup used: ${resilience.lastBackupReason ?? 'fallback'}</span>` : resilience?.backupConfigured ? html`<span class="badge" data-action="backup-ready">Backup ready</span>` : ''}
      ${pending ? html`<span class="badge demo" data-action="pending">Pending (${pending})</span>` : ''}
      <span class="badge">
        <details>
          <summary data-action="agent-menu" aria-label="Agent menu" title="Panels, runs, approvals and activity">
            <s-icon name="brain" size="13"></s-icon><span>Agent</span>${approvals ? html` <span class="count">(${approvals})</span>` : ''}
          </summary>
          <div class="menu" role="menu">
            ${
              backends.length > 1
                ? html`<label class="menu-label">Backend
                    <select aria-label="Agent backend" data-action="agent-select"
                      @change=${(e: Event) => send({ type: 'agent.select', id: (e.target as HTMLSelectElement).value })}>
                      ${backends.map((b) => html`<option value=${b.id} ?selected=${b.id === agent?.id}>${b.name}</option>`)}
                    </select>
                  </label>`
                : ''
            }
            <button data-action="panels" @click=${(e: Event) => this.openDrawer('chat', undefined, e)}>Panels</button>
            <button data-action="runs" @click=${(e: Event) => this.openDrawer('agent', 'runs', e)}>Runs (${runs.length})</button>
            <button data-action="approvals" @click=${(e: Event) => this.openDrawer('agent', 'approvals', e)}>Approvals (${approvals})</button>
            <button data-action="activity" @click=${(e: Event) => this.openDrawer('agent', 'activity', e)}>Activity (${activity.length})</button>
          </div>
        </details>
      </span>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    's-work-status': WorkStatus;
  }
}
