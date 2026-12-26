import { css, html, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import { send } from '../core/index';
import { DEFAULT_VISIBLE_ROWS, visibleRows } from '../utils/virtual-list';
import {
  $agentActivity,
  $agentApprovals,
  $agentBudget,
  $agentCheckpoints,
  $agentCognition,
  $agentDelegations,
  $agentLearning,
  $agentReplay,
  $agentRuns,
  $agentSelfMod,
} from '../core/store';

type Tab = 'runs' | 'approvals' | 'activity' | 'replay' | 'exceed';

@customElement('s-runs-panel')
export class RunsPanel extends BaseComponent {
  static override styles = css`
    :host { display: block; padding: var(--spacing-scale-4); max-height: 60vh; overflow-y: auto; box-sizing: border-box; color: var(--colors-semantic-text-primary); font-size: var(--typography-scale-sm); }
    h2 { margin: 0 0 var(--spacing-scale-2); font-size: var(--typography-scale-lg); }
    .tabs { display: flex; gap: var(--spacing-scale-2); margin-bottom: var(--spacing-scale-3); flex-wrap: wrap; }
    .row {
      display: flex; align-items: center; flex-wrap: wrap; gap: var(--spacing-scale-2);
      padding: var(--spacing-scale-2) var(--spacing-scale-3);
      border-bottom: 1px solid var(--colors-semantic-border-subtle);
    }
    .row:hover { background: var(--colors-semantic-bg-panel-hover); }
    .status { font-family: var(--typography-fontFamilies-data, monospace); }
    .muted { color: var(--colors-semantic-text-muted); }
    .warn { color: var(--colors-semantic-accent-amber); }
    button {
      min-height: 26px; padding: 0 var(--spacing-scale-3);
      background: var(--colors-semantic-bg-base); color: var(--colors-semantic-text-secondary);
      cursor: pointer; font: inherit;
      border: 1px solid var(--colors-semantic-border-subtle); border-radius: 999px;
      transition: var(--transitions-fast);
    }
    button:hover { color: var(--colors-semantic-text-primary); border-color: var(--colors-semantic-border-default); }
    button[aria-selected='true'] {
      background: var(--colors-semantic-accent-primary-subtle);
      border-color: var(--colors-semantic-accent-primary); color: var(--colors-semantic-accent-primary);
      font-weight: var(--typography-fontWeights-semibold);
    }
    button:focus-visible { outline: 2px solid var(--colors-semantic-accent-cyan, #5ad4e6); outline-offset: 2px; }
  `;

  @state() private open = false;
  @state() private tab: Tab = 'runs';
  @state() private steerText = '';
  @state() private feedbackNote = '';
  @state() private delegationRole = 'researcher';
  @state() private delegationTask = '';
  @state() private cognitionQuery = '';
  @state() private selfModFile = '';
  @state() private selfModContents = '';
  @state() private selfModRationale = '';
  @state() private shownActivity = DEFAULT_VISIBLE_ROWS;

  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($agentRuns);
    this.watch($agentApprovals);
    this.watch($agentActivity);
    this.watch($agentCheckpoints);
    this.watch($agentReplay);
    this.watch($agentLearning);
    this.watch($agentDelegations);
    this.watch($agentBudget);
    this.watch($agentCognition);
    this.watch($agentSelfMod);
  }

  show(tab: Tab): void {
    this.tab = tab;
    this.open = true;
    if (tab === 'approvals') send({ type: 'approvals.list' });
    if (tab === 'replay') send({ type: 'agent.checkpoints' });
    if (tab === 'exceed') {
      send({ type: 'learning.proposals' });
      send({ type: 'delegation.list' });
      send({ type: 'governance.budget' });
      send({ type: 'selfmod.status' });
    }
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
    const checkpoints = $agentCheckpoints.get();
    const replay = $agentReplay.get();
    return html`
      <div class="tabs" role="tablist">
        <button role="tab" aria-selected=${this.tab === 'runs'} data-action="runs-tab" @click=${() => (this.tab = 'runs')}>Runs (${runs.length})</button>
        <button role="tab" aria-selected=${this.tab === 'approvals'} data-action="approvals-tab" @click=${() => this.show('approvals')}>Approvals (${approvals.length})</button>
        <button role="tab" aria-selected=${this.tab === 'activity'} data-action="activity-tab" @click=${() => (this.tab = 'activity')}>Activity (${activity.length})</button>
        <button role="tab" aria-selected=${this.tab === 'replay'} data-action="replay-tab" @click=${() => this.show('replay')}>Replay (${checkpoints.length})</button>
        <button role="tab" aria-selected=${this.tab === 'exceed'} data-action="exceed-tab" @click=${() => this.show('exceed')}>Exceed</button>
        <button data-action="runs-close" @click=${() => (this.open = false)}>Close</button>
      </div>
      ${this.tab === 'runs'
        ? this.#renderRuns(runs)
        : this.tab === 'approvals'
          ? this.#renderApprovals(approvals)
          : this.tab === 'replay'
            ? this.#renderReplay(checkpoints, replay)
            : this.tab === 'exceed'
              ? this.#renderExceed()
              : this.#renderActivity(activity)}
    `;
  }

  #renderRuns(runs: ReturnType<typeof $agentRuns.get>): TemplateResult {
    if (!runs.length) return html`<p class="muted">No runs yet.</p>`;
    return html`${runs.map(
      (run) => html`
        <div class="row" data-action="run-row" data-run-id=${run.id} data-parent-id=${run.parentId ?? ''}>
          <span class="status">${run.status}</span>
          ${run.role ? html`<span class="status">${run.role}</span>` : ''}
          <span>${run.title}</span>
          ${run.steps !== undefined ? html`<span class="muted">${run.steps} steps</span>` : ''}
          ${run.budget ? html`<span class="muted" data-action="run-budget">${run.budget.usedSteps ?? 0}/${run.budget.maxSteps ?? '–'} steps · ${run.budget.usedTokens ?? 0}/${run.budget.maxTokens ?? '–'} tokens</span>` : ''}
          ${(run.children ?? []).length ? html`<span class="muted">children: ${run.children!.join(', ')}</span>` : ''}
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

  #renderReplay(
    checkpoints: ReturnType<typeof $agentCheckpoints.get>,
    replay: ReturnType<typeof $agentReplay.get>
  ): TemplateResult {
    if (!checkpoints.length) return html`<p class="muted">No checkpoints recorded.</p>`;
    return html`
      ${checkpoints.map(
        (cp) => html`<div class="row" data-action="checkpoint-row" data-checkpoint-id=${cp.id}>
          <span class="status">${cp.reason}</span>
          <span>${cp.mode} · ${cp.steps} steps · ${cp.experienceCount} messages</span>
          <button data-action="checkpoint-replay" @click=${() => send({ type: 'agent.replay', checkpointId: cp.id })}>Replay</button>
          <button data-action="checkpoint-restore" @click=${() => send({ type: 'agent.checkpoint.restore', checkpointId: cp.id })}>Restore</button>
        </div>`
      )}
      ${replay
        ? html`<div data-action="replay-result">
            <h3>State diff</h3>
            ${replay.diff.length === 0
              ? html`<p class="muted">No differences from current state.</p>`
              : replay.diff.map(
                  (d) => html`<div class="row"><span class="status">${d.path}</span><span class="muted">${JSON.stringify(d.before)} → ${JSON.stringify(d.after)}</span></div>`
                )}
            <h3>Timeline (${replay.timeline.length})</h3>
            ${replay.timeline.map(
              (entry) => html`<div class="row"><span class="status">${entry.kind}</span><span>${entry.message}</span></div>`
            )}
          </div>`
        : ''}
    `;
  }

  #renderExceed(): TemplateResult {
    const learning = $agentLearning.get();
    const delegations = $agentDelegations.get();
    const budget = $agentBudget.get();
    const cognition = $agentCognition.get();
    const selfMod = $agentSelfMod.get();
    return html`
      <h3>Learning & improvement</h3>
      <div class="row">
        <input aria-label="Feedback note" placeholder="What should improve?" .value=${this.feedbackNote}
          @input=${(e: Event) => (this.feedbackNote = (e.target as HTMLInputElement).value)} />
        <button data-action="learning-feedback" @click=${() => {
          send({ type: 'learning.feedback', rating: 'down', note: this.feedbackNote.trim() || undefined });
          this.feedbackNote = '';
        }}>Send feedback</button>
        <span class="muted" data-action="learning-stats">${learning.stats.feedback} feedback · ${learning.stats.proposed} proposed · ${learning.stats.applied} applied</span>
      </div>
      ${learning.proposals.length === 0
        ? html`<p class="muted">No improvement proposals yet.</p>`
        : learning.proposals.map((p) => html`
            <div class="row" data-action="proposal-row" data-proposal-id=${p.id}>
              <span class="status">${p.status}</span>
              <span>${p.title} — ${p.rationale}</span>
              <span class="muted">${p.confidence}</span>
              ${p.patch ? html`<span class="status" data-action="proposal-patch">${p.patch.file}</span>` : ''}
              ${p.shadow
                ? html`<span class="${p.shadow.ok ? 'muted' : 'warn'}" data-action="proposal-shadow">
                    shadow CI ${p.shadow.ok ? 'passed' : 'failed'}${p.shadow.passed !== undefined ? ` (${p.shadow.passed}/${p.shadow.total})` : ''}${p.shadow.error ? `: ${p.shadow.error}` : ''}
                  </span>`
                : ''}
              ${p.status === 'proposed'
                ? html`
                  <button data-action="proposal-apply" @click=${() => send({ type: 'learning.decide', id: p.id, decision: 'apply' })}>Apply</button>
                  <button data-action="proposal-reject" @click=${() => send({ type: 'learning.decide', id: p.id, decision: 'reject' })}>Reject</button>
                ` : ''}
            </div>`)}
      ${selfMod.enabled
        ? html`
          <h3>Source-level self-modification (shadow CI)</h3>
          <div class="row"><span class="muted">Allowed: ${selfMod.allowedPaths.join(', ')}</span></div>
          <div class="row">
            <input aria-label="Patch file" placeholder="packages/…/file.ts" .value=${this.selfModFile}
              @input=${(e: Event) => (this.selfModFile = (e.target as HTMLInputElement).value)} />
            <input aria-label="Patch rationale" placeholder="Rationale…" .value=${this.selfModRationale}
              @input=${(e: Event) => (this.selfModRationale = (e.target as HTMLInputElement).value)} />
          </div>
          <div class="row">
            <textarea aria-label="Patch source" rows="3" placeholder="TypeScript source…" .value=${this.selfModContents}
              @input=${(e: Event) => (this.selfModContents = (e.target as HTMLTextAreaElement).value)}></textarea>
            <button data-action="selfmod-propose" @click=${() => {
              const file = this.selfModFile.trim();
              if (!file) return;
              send({ type: 'selfmod.propose', patch: { file, contents: this.selfModContents }, ...(this.selfModRationale.trim() ? { rationale: this.selfModRationale.trim() } : {}) });
              this.selfModFile = '';
              this.selfModContents = '';
              this.selfModRationale = '';
            }}>Validate in shadow CI</button>
          </div>
        `
        : ''}
      <h3>Delegation</h3>
      <div class="row">
        <select aria-label="Delegation role" .value=${this.delegationRole}
          @change=${(e: Event) => (this.delegationRole = (e.target as HTMLSelectElement).value)}>
          <option value="researcher">researcher</option>
          <option value="critic">critic</option>
          <option value="executor">executor</option>
        </select>
        <input aria-label="Delegation task" placeholder="Delegated task…" .value=${this.delegationTask}
          @input=${(e: Event) => (this.delegationTask = (e.target as HTMLInputElement).value)} />
        <button data-action="delegation-dispatch" @click=${() => {
          const task = this.delegationTask.trim();
          if (!task) return;
          send({ type: 'delegation.dispatch', role: this.delegationRole, task });
          this.delegationTask = '';
        }}>Dispatch</button>
      </div>
      ${delegations.length === 0
        ? html`<p class="muted">No delegated runs.</p>`
        : delegations.map((d) => html`
            <div class="row" data-action="delegation-row" data-child-id=${d.plan.childId}>
              <span class="status">${d.status}</span>
              <span>${d.plan.role}: ${d.plan.task}</span>
            </div>`)}
      <h3>Governance & budget</h3>
      ${budget
        ? html`
            <div class="row" data-action="budget-row">
              <span>${budget.budget.usedSteps}/${budget.budget.maxSteps} steps</span>
              <span>${budget.budget.usedTokens}/${budget.budget.maxTokens} tokens</span>
              <span class="muted">pressure ${budget.budget.pressure}</span>
            </div>
            ${budget.decisions.map((d) => html`<div class="row" data-action="budget-decision"><span class="status">${d.kind}</span><span>${d.reason}</span></div>`)}
          `
        : html`<p class="muted">No budget snapshot.</p>`}
      <h3>Optional cognition</h3>
      <div class="row">
        <input aria-label="Cognition input" placeholder="MeTTa query or Narsese premises…" .value=${this.cognitionQuery}
          @input=${(e: Event) => (this.cognitionQuery = (e.target as HTMLInputElement).value)} />
        <button data-action="cognition-metta" @click=${() => send({ type: 'cognition.metta.eval', query: this.cognitionQuery.trim() })}>Eval MeTTa</button>
        <button data-action="cognition-nal" @click=${() => {
          const premises = this.cognitionQuery.split(';').map((s) => s.trim()).filter(Boolean);
          if (premises.length === 2) send({ type: 'cognition.nal.transform', premises, rule: 'deduce' });
        }}>NAL deduce</button>
      </div>
      ${cognition.metta
        ? html`<div class="row" data-action="cognition-result"><span class="status">metta</span><span>${cognition.metta.result ?? cognition.metta.error ?? 'no result'}</span></div>`
        : ''}
      ${cognition.nal
        ? html`<div class="row" data-action="cognition-result"><span class="status">nal:${cognition.nal.rule}</span><span>${cognition.nal.derived} (${cognition.nal.truth.f}, ${cognition.nal.truth.c})</span></div>`
        : ''}
    `;
  }

  #renderActivity(activity: ReturnType<typeof $agentActivity.get>): TemplateResult {
    if (!activity.length) return html`<p class="muted">No agent activity yet.</p>`;
    const slice = visibleRows(activity, this.shownActivity);
    return html`${slice.items.map(
      (entry) => html`
        <div class="row" data-action="activity-row">
          <span class="status">${entry.kind}</span>
          <span>${entry.message}</span>
        </div>
      `
    )}${slice.hidden > 0
      ? html`<button data-action="activity-more" @click=${() => (this.shownActivity = slice.next)}>Show ${slice.hidden} more</button>`
      : ''}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    's-runs-panel': RunsPanel;
  }
}
