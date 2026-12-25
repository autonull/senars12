import { css, html, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import { send } from '../core/index';
import { $agentActivity, $agentApprovals, $agentRuns } from '../core/store';

type Tab = 'runs' | 'approvals' | 'activity';

@customElement('s-runs-panel')
export class RunsPanel extends BaseComponent {
  static override styles = css`
    :host { display: block; padding: 12px; color: var(--colors-semantic-text-primary); font-size: 12px; }
    h2 { margin: 0 0 8px; font-size: 14px; }
    .tabs { display: flex; gap: 6px; margin-bottom: 8px; flex-wrap: wrap; }
    .row {
      display: flex; align-items: center; flex-wrap: wrap; gap: 8px;
      padding: 6px 8px; border-bottom: 1px solid var(--colors-semantic-border-subtle);
    }
    .status { font-family: var(--typography-fontFamilies-data, monospace); }
    .muted { color: var(--colors-semantic-text-muted); }
    .warn { color: var(--colors-semantic-accent-amber, #d8a657); }
    button {
      background: var(--colors-semantic-bg-base); color: inherit; cursor: pointer;
      border: 1px solid var(--colors-semantic-border-subtle); border-radius: 4px;
      padding: 2px 6px; font: inherit;
    }
    button:focus-visible { outline: 2px solid var(--colors-semantic-accent-cyan, #5ad4e6); outline-offset: 2px; }
  `;

  @state() private open = false;
  @state() private tab: Tab = 'runs';
  @state() private steerText = '';

  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($agentRuns);
    this.watch($agentApprovals);
    this.watch($agentActivity);
  }

  show(tab: Tab): void {
    this.tab = tab;
    this.open = true;
    if (tab === 'approvals') send({ type: 'approvals.list' });
  }

  toggle(tab: Tab): void {
    if (this.open && this.tab === tab) {
      this.open = false;
    } else {
      this.show(tab);
    }
  }

  #steer(id: string): void {
    const input = this.steerText.trim();
    if (!input) return;
    send({ type: 'agent.run.control', id, action: 'steer', input });
    this.steerText = '';
  }

  protected override render(): TemplateResult {
    if (!this.open) return html``;
    const runs = $agentRuns.get();
    const approvals = $agentApprovals.get();
    const activity = $agentActivity.get();
    return html`
      <div class="tabs" role="tablist">
        <button role="tab" aria-selected=${this.tab === 'runs'} data-action="runs-tab" @click=${() => (this.tab = 'runs')}>Runs (${runs.length})</button>
        <button role="tab" aria-selected=${this.tab === 'approvals'} data-action="approvals-tab" @click=${() => this.show('approvals')}>Approvals (${approvals.length})</button>
        <button role="tab" aria-selected=${this.tab === 'activity'} data-action="activity-tab" @click=${() => (this.tab = 'activity')}>Activity (${activity.length})</button>
        <button data-action="runs-close" @click=${() => (this.open = false)}>Close</button>
      </div>
      ${this.tab === 'runs' ? this.#renderRuns(runs) : this.tab === 'approvals' ? this.#renderApprovals(approvals) : this.#renderActivity(activity)}
    `;
  }

  #renderRuns(runs: ReturnType<typeof $agentRuns.get>): TemplateResult {
    if (!runs.length) return html`<p class="muted">No runs yet.</p>`;
    return html`${runs.map(
      (run) => html`
        <div class="row" data-action="run-row" data-run-id=${run.id}>
          <span class="status">${run.status}</span>
          <span>${run.title}</span>
          ${run.steps !== undefined ? html`<span class="muted">${run.steps} steps</span>` : ''}
          ${run.paused ? html`<span class="warn">paused</span>` : ''}
          ${run.uncertain ? html`<span class="warn">uncertain side effects</span>` : ''}
          ${(run.pendingInput ?? []).length
            ? html`<span class="warn">pending: ${run.pendingInput!.join(' · ')}</span>`
            : ''}
          <button data-action="run-pause" @click=${() => send({ type: 'agent.run.control', id: run.id, action: 'pause' })}>Pause</button>
          <button data-action="run-resume" @click=${() => send({ type: 'agent.run.control', id: run.id, action: 'resume' })}>Resume</button>
          <button data-action="run-abort" @click=${() => send({ type: 'agent.run.control', id: run.id, action: 'abort' })}>Abort</button>
          <input
            aria-label="Steer run"
            placeholder="Steer…"
            .value=${this.steerText}
            @input=${(event: Event) => (this.steerText = (event.target as HTMLInputElement).value)}
            @keydown=${(event: KeyboardEvent) => event.key === 'Enter' && this.#steer(run.id)}
          />
          <button data-action="run-steer" @click=${() => this.#steer(run.id)}>Steer</button>
        </div>
      `
    )}`;
  }

  #renderApprovals(approvals: ReturnType<typeof $agentApprovals.get>): TemplateResult {
    if (!approvals.length) return html`<p class="muted">No pending approvals.</p>`;
    return html`${approvals.map(
      (approval) => html`
        <div class="row" data-action="approval-row" data-approval-id=${approval.id}>
          <span class="status">${approval.risk ?? 'approval'}</span>
          <span>${approval.action}</span>
          <span class="muted">${approval.payload.slice(0, 120)}</span>
          <button data-action="approval-allow" @click=${() => send({ type: 'approvals.resolve', id: approval.id, approved: true })}>Allow</button>
          <button data-action="approval-deny" @click=${() => send({ type: 'approvals.resolve', id: approval.id, approved: false })}>Deny</button>
        </div>
      `
    )}`;
  }

  #renderActivity(activity: ReturnType<typeof $agentActivity.get>): TemplateResult {
    if (!activity.length) return html`<p class="muted">No agent activity yet.</p>`;
    return html`${activity.map(
      (entry) => html`
        <div class="row" data-action="activity-row">
          <span class="status">${entry.kind}</span>
          <span>${entry.message}</span>
        </div>
      `
    )}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    's-runs-panel': RunsPanel;
  }
}
