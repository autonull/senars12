import type {
  AnalysisStatus,
  FacultyStatus,
  FocusStatus,
  ImprovementProposal,
  LearningStatus,
  NlStatus,
  PremiseStatus,
  RlStatus,
  SchemaStatus,
  SystemsAvailability,
  TransportStatus,
} from '@senars/protocol/index';
import { css, html, nothing, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import {
  $analysisStatus,
  $autonomyStatus,
  $facultyStatus,
  $focusStatus,
  $nlStatus,
  $premiseStatus,
  $schemaStatus,
  $transportStatus,
  $knowledgeAudit,
  $learningStatus,
  $loopStatus,
  $rlfpStatus,
  $rlStatus,
  $selfStatus,
  send,
} from '../../core/index';
import { $agentBudget, $agentDelegations } from '../../core/store';
import { defineSurface, SurfaceComponent } from '../../core/surface';
import { panelStyles } from '../studio/studio-api';
import '../primitives/empty-state';

const systemsStyles = [
  panelStyles,
  css`
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: var(--spacing-scale-2); }
    .card { border: 1px solid var(--colors-semantic-border-subtle); border-radius: var(--borderRadius-component-panel); padding: var(--spacing-scale-2); display: flex; flex-direction: column; gap: 2px; }
    .card strong { font-size: var(--typography-scale-sm); }
    .pill { align-self: flex-start; font-size: var(--typography-scale-xs); padding: 1px 6px; border-radius: 999px; border: 1px solid var(--colors-semantic-border-subtle); }
    .pill.on, .pill.applied, .pill.ok { color: var(--colors-epistemic-verified-primary); }
    .pill.off, .pill.rejected, .pill.unavailable, .pill.failed { color: var(--colors-epistemic-unknown-primary); }
    .pill.proposed { color: var(--colors-primitive-accent-amber); }
    .scroll { overflow: auto; max-height: 260px; }
    .list { display: flex; flex-direction: column; gap: var(--spacing-scale-1); }
    .row-card { border: 1px solid var(--colors-semantic-border-subtle); border-radius: var(--borderRadius-component-panel); padding: var(--spacing-scale-2); display: flex; flex-direction: column; gap: 2px; }
    section { display: flex; flex-direction: column; gap: var(--spacing-scale-2); }
    h4 { margin: 0; font-size: var(--typography-scale-sm); }
  `,
];

const availabilityEmpty = (availability: SystemsAvailability, heading: string) =>
  availability.available
    ? nothing
    : html`<s-empty-state
        icon="tool"
        heading=${heading}
        description=${availability.reason ?? 'This subsystem is not available on the active runtime.'}
      ></s-empty-state>`;

const timeText = (value: number | null): string =>
  value === null ? '—' : new Date(value).toLocaleString();

abstract class SystemsPanelBase extends SurfaceComponent {
  static override styles = systemsStyles;

  protected abstract watchStatus(): void;
  protected abstract requestType: string;
  protected abstract heading: string;

  override connectedCallback(): void {
    super.connectedCallback();
    this.watchStatus();
    send({ type: this.requestType } as never);
  }

  protected renderHead(detail: string): TemplateResult {
    return html`<div class="head">
      <strong>${this.heading}</strong>
      <span class="muted">${detail}</span>
      <button class="btn" data-action="refresh-systems" @click=${() => send({ type: this.requestType } as never)}>
        Refresh
      </button>
    </div>`;
  }

  protected renderPending(name: string): TemplateResult {
    return html`<s-empty-state
      icon="tool"
      heading=${`No ${name} snapshot yet`}
      description="Refresh to inspect the current read-only runtime state."
    ></s-empty-state>`;
  }
}

const renderProposal = (proposal: ImprovementProposal, prefix: string): TemplateResult => html`
  <div class="row-card" data-proposal=${proposal.id} data-status=${proposal.status}>
    <div class="row">
      <strong>${proposal.title}</strong>
      <span class="pill ${proposal.status}">${proposal.status}</span>
      <span class="muted">${proposal.kind} · confidence ${proposal.confidence.toFixed(2)}</span>
    </div>
    <span class="muted">${proposal.rationale}</span>
    ${proposal.evidence.length ? html`<span class="muted">evidence: ${proposal.evidence.join(' · ')}</span>` : nothing}
    ${proposal.patch ? html`<span class="muted">patch: ${proposal.patch.file}</span>` : nothing}
    ${proposal.shadow
      ? html`<div class="row" data-shadow-ci>
          <span class="pill ${proposal.shadow.ok ? 'ok' : 'failed'}">shadow CI ${proposal.shadow.ok ? 'ok' : 'failed'}</span>
          ${proposal.shadow.passed !== undefined || proposal.shadow.total !== undefined
            ? html`<span class="muted">tests ${proposal.shadow.passed ?? '—'}/${proposal.shadow.total ?? '—'}</span>`
            : nothing}
          ${proposal.shadow.typecheckPassed !== undefined
            ? html`<span class="muted">typecheck ${proposal.shadow.typecheckPassed ? 'pass' : 'fail'}</span>`
            : nothing}
          ${proposal.shadow.lintPassed !== undefined
            ? html`<span class="muted">lint ${proposal.shadow.lintPassed ? 'pass' : 'fail'}</span>`
            : nothing}
          ${proposal.shadow.error ? html`<span class="err">${proposal.shadow.error}</span>` : nothing}
        </div>`
      : html`<span class="muted" data-shadow-ci>Shadow CI has not run for this proposal.</span>`}
    ${proposal.status === 'proposed'
      ? html`<div class="row">
          <button class="btn" data-action="${prefix}-apply" @click=${() => send({ type: 'learning.decide', id: proposal.id, decision: 'apply' })}>
            Apply through gate
          </button>
          <button class="btn" data-action="${prefix}-reject" @click=${() => send({ type: 'learning.decide', id: proposal.id, decision: 'reject' })}>
            Reject
          </button>
        </div>`
      : nothing}
  </div>
`;

@customElement('s-autonomy-panel')
export class SAutonomyPanel extends SystemsPanelBase {
  protected requestType = 'autonomy.status';
  protected heading = 'Autonomy';
  protected watchStatus(): void {
    this.watch($autonomyStatus);
  }

  protected override renderBody(): TemplateResult {
    const status = $autonomyStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('autonomy')}`;
    if (!status.availability.available) {
      return html`${this.renderHead('unavailable')}
        ${availabilityEmpty(status.availability, 'Autonomy runtime unavailable')}`;
    }
    const config = status.config;
    return html`
      ${this.renderHead(`${status.running ? 'running' : 'idle'} · cycle ${status.cycle}`)}
      <div class="body">
        <section aria-label="Autonomy state">
          <div class="grid">
            <div class="card"><span class="muted">Mode</span><strong data-action="autonomy-mode">${config?.mode ?? '—'}</strong></div>
            <div class="card"><span class="muted">Enabled</span><span class="pill ${config?.enabled ? 'on' : 'off'}" data-action="autonomy-enabled">${config?.enabled ? 'enabled' : 'disabled'}</span></div>
            <div class="card"><span class="muted">Running</span><span class="pill ${status.running ? 'on' : 'off'}">${status.running ? 'running' : 'stopped'}</span></div>
            <div class="card"><span class="muted">Ticks</span><strong data-action="autonomy-ticks">${status.ticks}</strong></div>
          </div>
        </section>
        <section aria-label="Autonomy policies">
          <h4>Policies</h4>
          <div class="row">
            ${config
              ? (['heartbeat', 'curiosity', 'consolidation'] as const).map(
                  (policy) => html`<span class="pill ${config.policies[policy] ? 'on' : 'off'}" data-policy=${policy}>
                    ${policy}: ${config.policies[policy] ? 'on' : 'off'}
                  </span>`
                )
              : nothing}
          </div>
          ${config
            ? html`<span class="muted">
                hz ${config.hz} · cycles/window ${config.maxCyclesPerWindow} · wall ${config.maxWallClockMsPerWindow}ms ·
                backpressure ${config.backpressureThreshold} · curiosity ${config.curiosity.maxQuestionsPerWindow}/${config.curiosity.maxConfidence} ·
                consolidation every ${config.consolidation.intervalCycles} cycles
              </span>`
            : nothing}
        </section>
        <section aria-label="Autonomy last tick">
          <h4>Last tick</h4>
          ${status.lastTick
            ? html`<div class="card" data-action="autonomy-last-tick">
                <span>stepped ${status.lastTick.stepped} · consolidated ${status.lastTick.consolidated ? 'yes' : 'no'}</span>
                ${status.lastTick.question ? html`<span class="muted">question: ${status.lastTick.question}</span>` : nothing}
                ${status.lastTick.halted
                  ? html`<span class="err" data-action="autonomy-halt-reason">termination: ${status.lastTick.halted}</span>`
                  : nothing}
              </div>`
            : html`<span class="muted">No tick has run since this runtime attached.</span>`}
        </section>
        <section aria-label="Autonomy policy optimizer">
          <h4>Policy optimizer</h4>
          ${status.policyOptimizer.available
            ? html`<span class="muted">ticks ${status.policyOptimizer.tickCount ?? 0} · last optimize tick ${status.policyOptimizer.lastOptimizationTick ?? '—'}</span>`
            : html`<span class="muted" data-action="autonomy-optimizer-reason">${status.policyOptimizer.reason ?? 'Not attached.'}</span>`}
        </section>
      </div>`;
  }
}

@customElement('s-self-panel')
export class SSelfPanel extends SystemsPanelBase {
  protected requestType = 'self.status';
  protected heading = 'Self-reasoning';
  protected watchStatus(): void {
    this.watch($selfStatus);
    this.watch($knowledgeAudit);
  }

  protected override renderBody(): TemplateResult {
    const status = $selfStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('self-reasoning')}`;
    const audit = $knowledgeAudit.get();
    return html`
      ${this.renderHead(status.reasoning ? `${status.reasoning.performanceTrend} · ${status.reasoning.reasoningSteps} steps` : 'unavailable')}
      <div class="body">
        ${status.availability.available
          ? status.reasoning
            ? html`<section aria-label="Self metrics">
                <div class="grid">
                  <div class="card"><span class="muted">Performance</span><strong data-action="self-performance">${status.reasoning.performanceTrend}</strong></div>
                  <div class="card"><span class="muted">Throughput</span><strong>${status.reasoning.throughput.toFixed(2)}</strong></div>
                  <div class="card"><span class="muted">Concepts</span><strong>${status.reasoning.conceptCount}</strong></div>
                  <div class="card"><span class="muted">Memory</span><strong>${status.reasoning.memorySize}</strong></div>
                  <div class="card"><span class="muted">Monitors</span><strong>${status.reasoning.monitorsActive}</strong></div>
                  <div class="card"><span class="muted">Heap</span><strong>${status.reasoning.heapUsed !== undefined ? `${Math.round(status.reasoning.heapUsed / 1048576)} MiB` : '—'}</strong></div>
                </div>
                <span class="muted">active ${status.reasoning.active ? 'yes' : 'no'} · running ${status.reasoning.running ? 'yes' : 'no'} · pending ${status.reasoning.pendingMetaTasks}</span>
              </section>
              <section aria-label="Self reasoning trace">
                <h4>Reasoning trace (${status.reasoning.trace.length})</h4>
                ${status.reasoning.trace.length === 0
                  ? html`<span class="muted">No reasoning trace recorded yet.</span>`
                  : html`<div class="list">
                      ${status.reasoning.trace.map(
                        (step) => html`<div class="row-card" data-action="self-trace-row">
                          <span class="muted">${step.type ?? 'step'}${step.ruleId ? ` · ${step.ruleId}` : ''}${step.duration !== undefined ? ` · ${step.duration}ms` : ''}</span>
                          ${step.startTerm || step.endTerm
                            ? html`<span>${step.startTerm ?? '?'} → ${step.endTerm ?? '?'}</span>`
                            : nothing}
                          ${step.error ? html`<span class="err">${step.error}</span>` : nothing}
                        </div>`
                      )}
                    </div>`}
              </section>`
            : availabilityEmpty(
                { available: false, ...(status.availability.reason ? { reason: status.availability.reason } : {}) },
                'Self-reasoning unavailable'
              )
          : availabilityEmpty(status.availability, 'Self-reasoning unavailable')}
        <section aria-label="Self-modification status">
          <h4>Self-modification gate</h4>
          ${status.selfMod.availability.available
            ? html`<span class="muted" data-action="selfmod-state">
                ${status.selfMod.enabled ? 'enabled' : 'disabled'} · allowed paths: ${status.selfMod.allowedPaths.join(', ') || '—'}
              </span>`
            : html`<span class="muted">${status.selfMod.availability.reason ?? 'Unavailable.'}</span>`}
        </section>
        <section aria-label="Self improvement proposals">
          <h4>Proposals</h4>
          ${status.proposals.availability.available
            ? status.proposals.items.length
              ? html`${status.proposals.items.map((proposal) => renderProposal(proposal, 'self-proposal'))}
                  <span class="muted">feedback ${status.proposals.stats?.feedback ?? 0} · proposed ${status.proposals.stats?.proposed ?? 0} · applied ${status.proposals.stats?.applied ?? 0} · rejected ${status.proposals.stats?.rejected ?? 0}</span>`
              : html`<span class="muted">No proposals recorded.</span>`
            : html`<span class="muted" data-action="self-proposals-reason">${status.proposals.availability.reason ?? 'Unavailable.'}</span>`}
        </section>
        <section aria-label="Self audit trail">
          <h4>Audit &amp; undo</h4>
          <div class="row">
            <button class="btn" data-action="self-audit-refresh" @click=${() => send({ type: 'knowledge.audit' })}>Load audit</button>
            <span class="muted">${audit.length} audited action(s)</span>
          </div>
          ${audit.length
            ? html`<div class="scroll list">
                ${[...audit].reverse().slice(0, 12).map(
                  (entry) => html`<div class="row-card" data-action="self-audit-row" data-audit-id=${entry.id}>
                    <div class="row">
                      <span class="muted">${entry.action}</span>
                      <span>${entry.term}</span>
                      ${entry.undone ? html`<span class="muted">undone</span>` : nothing}
                    </div>
                    ${entry.undoable && !entry.undone
                      ? html`<button class="btn" data-action="self-audit-undo" @click=${() => send({ type: 'knowledge.undo', id: entry.id })}>Undo</button>`
                      : entry.undoable && entry.undone
                        ? html`<button class="btn" data-action="self-audit-redo" @click=${() => send({ type: 'knowledge.redo', id: entry.id })}>Redo</button>`
                        : nothing}
                  </div>`
                )}
              </div>`
            : html`<span class="muted">No audited actions yet.</span>`}
        </section>
      </div>`;
  }
}

@customElement('s-learning-panel')
export class SLearningPanel extends SystemsPanelBase {
  protected requestType = 'learning.status';
  protected heading = 'Learning & mining';
  protected watchStatus(): void {
    this.watch($learningStatus);
  }

  protected override renderBody(): TemplateResult {
    const status = $learningStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('learning')}`;
    if (!status.availability.available) {
      return html`${this.renderHead('unavailable')}
        ${availabilityEmpty(status.availability, 'Learning inspection unavailable')}`;
    }
    return html`
      ${this.renderHead(`${status.schemaInduction.schemas.length} schema(s) · ${status.mining.candidates.length} candidate(s)`)}
      <div class="body">
        <section aria-label="Schema induction">
          <h4>Schema induction</h4>
          ${status.schemaInduction.availability.available
            ? html`<div class="row">
                  <span class="pill on">available</span>
                  <span class="muted">chain pressure ${status.schemaInduction.chainPressure.toFixed(3)} · derivation chains ${status.schemaInduction.derivationChains}</span>
                </div>
                ${status.schemaInduction.schemas.length
                  ? html`<div class="scroll list">
                      ${status.schemaInduction.schemas.map(
                        (schema) => html`<div class="row-card" data-action="learning-schema-row">
                          <strong>${schema.template}</strong>
                          <span class="muted">confidence ${schema.confidence.toFixed(2)} · used ${schema.usageCount} · vars ${schema.variables.join(', ')}</span>
                        </div>`
                      )}
                    </div>`
                  : html`<span class="muted">No schemas induced yet.</span>`}`
            : html`<span class="muted" data-action="learning-schema-reason">${status.schemaInduction.availability.reason ?? 'Unavailable.'} (${status.schemaInduction.derivationChains} derivation chains captured)</span>`}
        </section>
        <section aria-label="Hard-negative mining">
          <h4>Mining reports</h4>
          ${status.mining.availability.available
            ? html`<div class="row">
                  <span class="pill on">available</span>
                  <span class="muted">bag ${status.mining.size} · pressure ${status.mining.pressure.toFixed(3)}</span>
                </div>
                ${status.mining.candidates.length
                  ? html`<div class="scroll list">
                      ${status.mining.candidates.map(
                        (candidate) => html`<div class="row-card" data-action="learning-mining-row">
                          <span>${candidate.text}</span>
                          <span class="muted">${candidate.source} · ${candidate.rubric}${candidate.margin !== undefined ? ` · margin ${candidate.margin.toFixed(2)}` : ''}</span>
                        </div>`
                      )}
                    </div>`
                  : html`<span class="muted">No mined candidates accumulated.</span>`}`
            : html`<span class="muted" data-action="learning-mining-reason">${status.mining.availability.reason ?? 'Unavailable.'}</span>`}
        </section>
        <section aria-label="Episode consolidation">
          <h4>Episode consolidation</h4>
          ${status.episodeConsolidation.availability.available
            ? html`<span class="muted">bag ${status.episodeConsolidation.size} · pressure ${status.episodeConsolidation.pressure.toFixed(3)}</span>`
            : html`<span class="muted">${status.episodeConsolidation.availability.reason ?? 'Unavailable.'}</span>`}
        </section>
        <section aria-label="Domain learners and surprise">
          <h4>Domain learners &amp; surprise</h4>
          <span class="muted" data-action="learning-domain-reason">${status.domainLearners.availability.reason ?? 'Unavailable.'}${status.domainLearners.domains.length ? ` · domains ${status.domainLearners.domains.join(', ')}` : ''}</span>
          <span class="muted">${status.surprise.reason ?? 'Surprise detector unavailable.'}</span>
        </section>
        <section aria-label="Learning proposals">
          <h4>Proposals</h4>
          ${status.proposals.availability.available
            ? status.proposals.items.length
              ? html`${status.proposals.items.map((proposal) => renderProposal(proposal, 'learning-proposal'))}
                  <span class="muted">feedback ${status.proposals.stats?.feedback ?? 0} · proposed ${status.proposals.stats?.proposed ?? 0} · applied ${status.proposals.stats?.applied ?? 0} · rejected ${status.proposals.stats?.rejected ?? 0}</span>`
              : html`<span class="muted">No proposals recorded.</span>`
            : html`<span class="muted" data-action="learning-proposals-reason">${status.proposals.availability.reason ?? 'Unavailable.'}</span>`}
          <span class="muted">Kernel proposal log: ${status.proposalLogCount} entry(ies)</span>
        </section>
      </div>`;
  }
}

@customElement('s-rlfp-panel')
export class SRlfpPanel extends SystemsPanelBase {
  protected requestType = 'rlfp.status';
  protected heading = 'RLFP';
  protected watchStatus(): void {
    this.watch($rlfpStatus);
  }

  protected override renderBody(): TemplateResult {
    const status = $rlfpStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('RLFP')}`;
    if (!status.availability.available) {
      return html`${this.renderHead('unavailable')}
        ${availabilityEmpty(status.availability, 'RLFP unavailable')}`;
    }
    return html`
      ${this.renderHead(`${status.trajectoryCount} trajectory(ies) · ${status.preferenceCount} preference(s)`)}
      <div class="body">
        <section aria-label="RLFP summary">
          <div class="grid">
            <div class="card"><span class="muted">Trajectories</span><strong data-action="rlfp-trajectories">${status.trajectoryCount}</strong></div>
            <div class="card"><span class="muted">Preferences</span><strong>${status.preferenceCount}</strong></div>
            <div class="card"><span class="muted">Last optimize</span><strong>${timeText(status.lastOptimizeTime)}</strong></div>
            <div class="card"><span class="muted">Best strategy</span><strong data-action="rlfp-best-strategy">${status.policyOptimizer.bestStrategy ?? '—'}</strong></div>
          </div>
        </section>
        <section aria-label="Policy optimizer diagnostics">
          <h4>Policy optimizer</h4>
          ${status.policyOptimizer.config
            ? html`<span class="muted">exploration ${status.policyOptimizer.config.explorationRate} · learning ${status.policyOptimizer.config.learningRate} · discount ${status.policyOptimizer.config.discountFactor} · threshold ${status.policyOptimizer.config.convergenceThreshold}</span>`
            : html`<span class="muted">Policy optimizer not attached.</span>`}
          ${status.policyOptimizer.strategies.length
            ? html`<div class="scroll">
                <table>
                  <tr><th>Strategy</th><th>Priority</th><th>Success</th><th>Avg reward</th></tr>
                  ${status.policyOptimizer.strategies.map(
                    (strategy) => html`<tr data-strategy=${strategy.name}>
                      <td>${strategy.name}</td>
                      <td>${strategy.priority?.toFixed(3) ?? '—'}</td>
                      <td>${strategy.successRate?.toFixed(3) ?? '—'}</td>
                      <td>${strategy.avgReward?.toFixed(3) ?? '—'}</td>
                    </tr>`
                  )}
                </table>
              </div>`
            : nothing}
        </section>
        <section aria-label="Reward model diagnostics">
          <h4>Reward model</h4>
          ${status.rewardModel.available
            ? status.rewardModel.featureImportance.length
              ? html`<div class="scroll">
                  <table>
                    <tr><th>Feature</th><th>Weight</th></tr>
                    ${status.rewardModel.featureImportance.map(
                      (entry) => html`<tr><td>${entry.feature}</td><td>${entry.weight.toFixed(4)}</td></tr>`
                    )}
                  </table>
                </div>`
              : html`<span class="muted">No feature weights trained yet.</span>`
            : html`<span class="muted">Reward model weights are not exposed.</span>`}
        </section>
        <section aria-label="Preference evidence">
          <h4>Preferences &amp; evidence</h4>
          ${status.preferences.length
            ? html`<div class="scroll list">
                ${status.preferences.map(
                  (preference) => html`<div class="row-card" data-action="rlfp-preference-row">
                    <div class="row">
                      <span class="pill">${preference.preference}</span>
                      <span class="muted">${timeText(preference.timestamp)} · A ${preference.stepsA} steps · B ${preference.stepsB} steps</span>
                    </div>
                    <span class="muted">A: ${preference.files.A} · B: ${preference.files.B}</span>
                  </div>`
                )}
              </div>`
            : html`<span class="muted">No preference pairs collected yet.</span>`}
        </section>
        <section aria-label="RLFP knobs">
          <h4>Knobs (read-only)</h4>
          ${status.knobs.length
            ? html`<div class="scroll">
                <table>
                  <tr><th>Knob</th><th>Current</th><th>Range</th></tr>
                  ${status.knobs.map(
                    (knob) => html`<tr data-knob=${knob.name}>
                      <td>${knob.name}</td>
                      <td>${knob.current}</td>
                      <td>${knob.min}–${knob.max} step ${knob.step}</td>
                    </tr>`
                  )}
                </table>
              </div>`
            : html`<span class="muted">No tunable knobs exposed.</span>`}
        </section>
      </div>`;
  }
}

@customElement('s-loop-panel')
export class SLoopPanel extends SystemsPanelBase {
  protected requestType = 'loop.status';
  protected heading = 'Loop & decision';
  protected watchStatus(): void {
    this.watch($loopStatus);
    this.watch($agentBudget);
    this.watch($agentDelegations);
  }

  protected override renderBody(): TemplateResult {
    const status = $loopStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('loop')}`;
    if (!status.availability.available) {
      return html`${this.renderHead('unavailable')}
        ${availabilityEmpty(status.availability, 'Loop inspection unavailable')}`;
    }
    const budget = $agentBudget.get();
    const delegations = $agentDelegations.get();
    return html`
      ${this.renderHead(`cycle ${status.cycle} · ${status.contracts.items.length} contracts · ${status.callSites.items.length} call sites`)}
      <div class="body">
        <section aria-label="Loop records">
          <h4>Records, appraisal &amp; repair</h4>
          ${status.records.availability.available
            ? html`<span class="muted">${status.records.count} record(s)</span>`
            : html`<span class="muted" data-action="loop-records-reason">${status.records.availability.reason ?? 'Unavailable.'}</span>`}
          <span class="muted" data-action="loop-self-model-reason">${status.selfModel.reason ?? 'Self-model unavailable.'}</span>
          <span class="muted">vocabulary — contracts: ${status.vocabulary.contractTypes.join(', ')} · records: ${status.vocabulary.recordTypes.join(', ')} · appraisal: ${status.vocabulary.appraisalDimensions.join(', ')}</span>
        </section>
        <section aria-label="Iteration contracts">
          <h4>Contracts (${status.contracts.items.length})</h4>
          ${status.contracts.availability.available
            ? html`<div class="scroll">
                <table>
                  <tr><th>Contract</th><th>Type</th><th>Severity</th><th>State</th><th>Description</th></tr>
                  ${status.contracts.items.map(
                    (contract) => html`<tr data-contract=${contract.id}>
                      <td>${contract.name}</td>
                      <td>${contract.type}</td>
                      <td>${contract.severity}</td>
                      <td>${contract.enabled ? 'enabled' : 'disabled'}</td>
                      <td>${contract.description}</td>
                    </tr>`
                  )}
                </table>
              </div>`
            : html`<span class="muted">${status.contracts.availability.reason ?? 'Unavailable.'}</span>`}
        </section>
        <section aria-label="Decision call sites">
          <h4>Decision axes &amp; call sites</h4>
          <span class="muted">axes ${status.vocabulary.decisionAxes.join(', ')} · positions ${status.vocabulary.decisionPositions.join(', ')} · queries ${status.vocabulary.decisionQueries.join(', ')}</span>
          <div class="list">
            ${status.callSites.items.map(
              (site) => html`<div class="row-card" data-call-site=${site.id}>
                <div class="row">
                  <strong>${site.id}</strong>
                  <span class="pill">${site.query} · ${site.axis} · ${site.position}</span>
                  <span class="muted">budget ${site.budget} · ${site.timeoutMs}ms</span>
                </div>
                <span class="muted">${site.file}</span>
                <span class="muted">${site.rationale}</span>
              </div>`
            )}
          </div>
        </section>
        <section aria-label="Coordination governance and economy">
          <h4>Coordination (read-only)</h4>
          <div class="row">
            <button class="btn" data-action="loop-governance-budget" @click=${() => send({ type: 'governance.budget' })}>Read budget</button>
            <button class="btn" data-action="loop-governance-decisions" @click=${() => send({ type: 'governance.decisions' })}>Read decisions</button>
            <button class="btn" data-action="loop-delegations" @click=${() => send({ type: 'delegation.list' })}>List delegations</button>
          </div>
          ${budget
            ? html`<div class="card" data-action="loop-governance-budget-snapshot">
                <span class="muted">run ${budget.runId || '—'} · tokens ${budget.budget.usedTokens}/${budget.budget.maxTokens} · steps ${budget.budget.usedSteps}/${budget.budget.maxSteps} · pressure ${budget.budget.pressure.toFixed(2)}</span>
                ${budget.decisions.length
                  ? html`<div class="scroll list">
                      ${[...budget.decisions].reverse().slice(0, 12).map(
                        (decision) => html`<div class="row-card" data-action="loop-governance-decision" data-kind=${decision.kind}>
                          <span class="muted">${decision.kind} · run ${decision.runId}</span>
                          <span>${decision.reason}</span>
                        </div>`
                      )}
                    </div>`
                  : html`<span class="muted" data-action="loop-governance-decisions-empty">No budget decisions recorded.</span>`}
              </div>`
            : html`<span class="muted" data-action="loop-governance-budget-reason">No governance budget snapshot loaded (adaptive backend governance surface).</span>`}
          ${delegations.length
            ? html`<div class="scroll list">
                ${delegations.map(
                  (entry) => html`<div class="row-card" data-action="loop-delegation-row" data-child-id=${entry.plan.childId}>
                    <span>${entry.plan.role}: ${entry.plan.task}</span>
                    <span class="muted">child ${entry.plan.childId} · depth ${entry.plan.depth} · max steps ${entry.plan.maxSteps} · ${entry.status}</span>
                  </div>`
                )}
              </div>`
            : html`<span class="muted" data-action="loop-delegation-reason">No delegated runs loaded; peer cooperation delegation has no attached Workspace registry.</span>`}
          <span class="muted" data-action="loop-economy-reason">Economy scheduler state is inspected read-only in the Studio Economy panel (Debug preset); no runtime economy snapshot is attached here.</span>
        </section>
      </div>`;
  }
}

@customElement('s-analysis-panel')
export class SAnalysisPanel extends SystemsPanelBase {
  protected requestType = 'analysis.status';
  protected heading = 'Analysis';
  protected watchStatus(): void {
    this.watch($analysisStatus);
  }

  protected override renderBody(): TemplateResult {
    const status: AnalysisStatus | null = $analysisStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('analysis')}`;
    if (!status.availability.available) {
      return html`${this.renderHead('unavailable')}
        ${availabilityEmpty(status.availability, 'Analysis inspection unavailable')}`;
    }
    const snapshot = status.capabilities.snapshot;
    const quality = status.quality.assessment;
    const issues = [
      ...status.issues.contradictions,
      ...status.issues.inefficiencies,
      ...status.issues.resourceIssues,
      ...status.issues.performanceIssues,
    ];
    return html`
      ${this.renderHead(`${snapshot?.memoryState.concepts ?? 0} concepts · ${issues.length} issue(s)`)}
      <div class="body">
        <section aria-label="Capability snapshot">
          <h4>Capabilities</h4>
          ${status.capabilities.availability.available && snapshot
            ? html`<div class="grid">
                  <div class="card"><span class="muted">Rules</span><strong data-action="analysis-rules">${snapshot.activeRules.join(', ') || '—'}</strong></div>
                  <div class="card"><span class="muted">Tools</span><strong>${snapshot.activeTools.join(', ') || '—'}</strong></div>
                  <div class="card"><span class="muted">LM providers</span><strong>${snapshot.lmProviders.join(', ') || '—'}</strong></div>
                  <div class="card"><span class="muted">Memory</span><strong data-action="analysis-memory">${snapshot.memoryState.concepts} concepts · ${snapshot.memoryState.beliefs} beliefs</strong></div>
                </div>
                <span class="muted">pipeline: ${snapshot.pipelineStages.join(' → ') || '—'}</span>`
            : html`<span class="muted" data-action="analysis-capabilities-reason">${status.capabilities.availability.reason ?? 'Unavailable.'}</span>`}
        </section>
        <section aria-label="Reasoning quality">
          <h4>Quality</h4>
          ${status.quality.availability.available && quality
            ? html`<div class="grid">
                  <div class="card"><span class="muted">Overall</span><strong data-action="analysis-quality-overall">${quality.overall.toFixed(2)}</strong></div>
                  <div class="card"><span class="muted">Coherence</span><strong>${quality.coherence.toFixed(2)}</strong></div>
                  <div class="card"><span class="muted">Relevance</span><strong>${quality.relevance.toFixed(2)}</strong></div>
                  <div class="card"><span class="muted">Completeness</span><strong>${quality.completeness.toFixed(2)}</strong></div>
                </div>`
            : html`<span class="muted" data-action="analysis-quality-reason">${status.quality.availability.reason ?? 'Unavailable.'}</span>`}
        </section>
        <section aria-label="Performance and resources">
          <h4>Performance &amp; resources</h4>
          ${status.performance.availability.available
            ? html`<span class="muted" data-action="analysis-performance">rule ${status.performance.ruleExecution.toFixed(2)}ms · throughput ${status.performance.throughput} · strategies ${status.performance.successfulStrategies.join(', ') || '—'}</span>`
            : html`<span class="muted">${status.performance.availability.reason ?? 'Unavailable.'}</span>`}
          ${status.resources.availability.available
            ? html`<span class="muted" data-action="analysis-resources">concepts ${status.resources.conceptCount} · avg priority ${status.resources.avgConceptPriority.toFixed(2)} · high ${status.resources.highPriorityConcepts} · low ${status.resources.lowPriorityConcepts}${status.resources.memoryUsage.heapUsed !== undefined ? ` · heap ${status.resources.memoryUsage.heapUsed}B` : ''}</span>`
            : html`<span class="muted">${status.resources.availability.reason ?? 'Unavailable.'}</span>`}
        </section>
        <section aria-label="Reasoning patterns">
          <h4>Patterns</h4>
          ${status.patterns.availability.available
            ? html`${status.patterns.frequentPatterns.length
                ? html`<div class="scroll list">
                    ${status.patterns.frequentPatterns.slice(0, 10).map(
                      (pattern) => html`<div class="row-card" data-action="analysis-pattern-row">
                        <strong>${pattern.term}</strong>
                        <span class="muted">freq ${pattern.frequency} · avg priority ${pattern.avgPriority.toFixed(2)}</span>
                      </div>`
                    )}
                  </div>`
                : html`<span class="muted">No repeated term patterns yet.</span>`}
              ${status.patterns.inefficientChains.length
                ? html`<span class="muted" data-action="analysis-inefficient-chains">${status.patterns.inefficientChains.length} slow chain(s)</span>`
                : nothing}`
            : html`<span class="muted">${status.patterns.availability.reason ?? 'Unavailable.'}</span>`}
        </section>
        <section aria-label="Identified issues">
          <h4>Issues</h4>
          ${status.issues.availability.available
            ? issues.length
              ? html`<div class="scroll list">
                  ${issues.map(
                    (issue) => html`<div class="row-card" data-action="analysis-issue-row" data-severity=${issue.severity}>
                      <div class="row">
                        <strong>${issue.type}</strong>
                        <span class="pill ${issue.severity === 'high' ? 'failed' : 'proposed'}">${issue.severity}</span>
                      </div>
                      <span class="muted">${issue.description}</span>
                    </div>`
                  )}
                </div>`
              : html`<span class="muted">No issues identified.</span>`
            : html`<span class="muted" data-action="analysis-issues-reason">${status.issues.availability.reason ?? 'Unavailable.'}</span>`}
        </section>
      </div>`;
  }
}

@customElement('s-rl-panel')
export class SRlPanel extends SystemsPanelBase {
  protected requestType = 'rl.status';
  protected heading = 'RL Baselines';
  protected watchStatus(): void {
    this.watch($rlStatus);
  }

  protected override renderBody(): TemplateResult {
    const status: RlStatus | null = $rlStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('RL baseline')}`;
    if (!status.availability.available) {
      return html`${this.renderHead('unavailable')}
        ${availabilityEmpty(status.availability, 'RL baselines unavailable')}`;
    }
    return html`
      ${this.renderHead(`${status.algorithms.length} baseline algorithm(s)`)}
      <div class="body">
        <section aria-label="RL baseline algorithms">
          <h4>Baseline algorithms (read-only configs)</h4>
          <div class="list">
            ${status.algorithms.map(
              (algorithm) => html`<div class="row-card" data-action="rl-algorithm-row" data-algorithm=${algorithm.id}>
                <div class="row">
                  <strong>${algorithm.name}</strong>
                  <span class="pill ${algorithm.available ? 'on' : 'unavailable'}">${algorithm.available ? 'available' : 'unavailable'}</span>
                  <span class="muted">${algorithm.algorithm} · ${algorithm.habitatType}</span>
                </div>
                <span class="muted">${Object.entries(algorithm.config).map(([key, value]) => `${key}=${value}`).join(' · ')}</span>
                ${algorithm.reason ? html`<span class="muted">${algorithm.reason}</span>` : nothing}
              </div>`
            )}
          </div>
        </section>
        <section aria-label="RL parity harness">
          <h4>Parity harness</h4>
          <span class="muted" data-action="rl-parity-reason">${status.parityHarness.available ? 'available' : status.parityHarness.reason ?? 'Unavailable.'}</span>
        </section>
      </div>`;
  }
}

@customElement('s-focus-panel')
export class SFocusPanel extends SystemsPanelBase {
  protected requestType = 'focus.status';
  protected heading = 'Focus';
  protected watchStatus(): void {
    this.watch($focusStatus);
  }

  protected override renderBody(): TemplateResult {
    const status: FocusStatus | null = $focusStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('focus')}`;
    if (!status.availability.available) {
      return html`${this.renderHead('unavailable')}
        ${availabilityEmpty(status.availability, 'Focus inspection unavailable')}`;
    }
    const library = [
      ['Belief seeding', status.beliefSeeding],
      ['Episode schemas', status.episodeSchemas],
    ] as const;
    const unattached = [
      ['Scheduler', status.scheduler],
      ['Tree', status.tree],
      ['Meta-focus', status.metaFocus],
      ['NAL A/B', status.nalAb],
      ['Schema store', status.schemaStore],
    ] as const;
    return html`
      ${this.renderHead(`${status.bag.items.length} focus item(s) · ${status.games.attached.length} game(s)`)}
      <div class="body">
        <section aria-label="Focus bag">
          <h4>Focus bag</h4>
          ${status.bag.availability.available
            ? html`<span class="muted" data-action="focus-bag-summary">capacity ${status.bag.capacity ?? '—'} · total weight ${status.bag.totalWeight.toFixed(3)}</span>
                ${status.bag.items.length
                  ? html`<div class="scroll">
                      <table>
                        <tr><th>Focus</th><th>Weight</th><th>Tasks</th><th>Memory</th></tr>
                        ${status.bag.items.map(
                          (item) => html`<tr data-action="focus-bag-row" data-focus-id=${item.id}>
                            <td>${item.id}</td>
                            <td>${item.weight.toFixed(3)}</td>
                            <td>${item.tasks}</td>
                            <td>${item.memory}</td>
                          </tr>`
                        )}
                      </table>
                    </div>`
                  : html`<span class="muted">No focus items in the bag yet.</span>`}`
            : html`<span class="muted" data-action="focus-bag-reason">${status.bag.availability.reason ?? 'Unavailable.'}</span>`}
        </section>
        <section aria-label="Game focus">
          <h4>Game focus</h4>
          ${status.games.availability.available
            ? html`<span class="muted" data-action="focus-games">attached: ${status.games.attached.join(', ') || 'none'}</span>
                <span class="muted" data-action="focus-self-meta">self meta-game: ${status.games.selfMetaGame.available ? 'available' : status.games.selfMetaGame.reason ?? 'unavailable'}</span>`
            : html`<span class="muted" data-action="focus-games-reason">${status.games.availability.reason ?? 'Unavailable.'}</span>`}
        </section>
        <section aria-label="Unattached focus components">
          <h4>Unattached components</h4>
          <div class="list">
            ${unattached.map(
              ([label, availability]) => html`<div class="row-card" data-action="focus-component-row" data-component=${label.toLowerCase().replace(/\s+/g, '-')}>
                <div class="row">
                  <strong>${label}</strong>
                  <span class="pill ${availability.available ? 'on' : 'unavailable'}">${availability.available ? 'available' : 'unavailable'}</span>
                </div>
                ${availability.reason ? html`<span class="muted">${availability.reason}</span>` : nothing}
              </div>`
            )}
          </div>
        </section>
        <section aria-label="Focus library functions">
          <h4>Library functions</h4>
          <div class="list">
            ${library.map(
              ([label, availability]) => html`<div class="row-card" data-action="focus-library-row" data-component=${label.toLowerCase().replace(/\s+/g, '-')}>
                <div class="row">
                  <strong>${label}</strong>
                  <span class="pill ${availability.available ? 'on' : 'unavailable'}">${availability.available ? 'available' : 'unavailable'}</span>
                </div>
                ${availability.reason ? html`<span class="muted">${availability.reason}</span>` : nothing}
              </div>`
            )}
          </div>
        </section>
      </div>`;
  }
}

@customElement('s-faculty-panel')
export class SFacultyPanel extends SystemsPanelBase {
  protected requestType = 'faculty.status';
  protected heading = 'Faculties';
  @state() private category = 'all';
  protected watchStatus(): void {
    this.watch($facultyStatus);
  }

  protected override renderBody(): TemplateResult {
    const status: FacultyStatus | null = $facultyStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('faculty')}`;
    if (!status.availability.available) {
      return html`${this.renderHead('unavailable')}
        ${availabilityEmpty(status.availability, 'Faculty catalog unavailable')}`;
    }
    const categories = [...new Set(status.items.map((item) => item.category))].sort();
    const items =
      this.category === 'all'
        ? status.items
        : status.items.filter((item) => item.category === this.category);
    return html`
      ${this.renderHead(`${status.items.length} faculty spec(s) · engine ${status.engine.available ? 'attached' : 'not attached'}`)}
      <div class="body">
        <section aria-label="Faculty engine availability">
          <span class="muted" data-action="faculty-engine-reason">${status.engine.available ? 'Live FacultyEngine attached.' : status.engine.reason ?? 'No live FacultyEngine attached.'}</span>
        </section>
        <section aria-label="Faculty catalog">
          <div class="row">
            <label>Category
              <select data-filter="faculty-category" aria-label="Faculty category" @change=${(event: Event) => (this.category = (event.target as HTMLSelectElement).value)}>
                <option value="all" ?selected=${this.category === 'all'}>all</option>
                ${categories.map((category) => html`<option value=${category} ?selected=${this.category === category}>${category}</option>`)}
              </select>
            </label>
          </div>
          <div class="list">
            ${items.map(
              (item) => html`<div class="row-card" data-action="faculty-row" data-faculty=${item.name} data-category=${item.category}>
                <div class="row">
                  <strong>${item.name}</strong>
                  <span class="pill ${item.enabled ? 'on' : 'unavailable'}">${item.enabled ? 'enabled' : 'disabled'}</span>
                  <span class="pill">${item.category}</span>
                  <span class="muted">priority ${item.priority} · budget ${item.budgetCost} · timeout ${item.timeoutMs}ms</span>
                </div>
                <span class="muted">${item.description}</span>
                <span class="muted">oracle: ${item.oracleOperation} · fallback ${item.hasFallback ? 'available' : 'none'}${item.retry ? ` · retry ${item.retry.attempts}×${item.retry.backoffMs}ms` : ''}</span>
              </div>`
            )}
          </div>
        </section>
      </div>`;
  }
}

@customElement('s-nl-panel')
export class SNlPanel extends SystemsPanelBase {
  protected requestType = 'nl.status';
  protected heading = 'Natural Language';
  protected watchStatus(): void {
    this.watch($nlStatus);
  }

  protected override renderBody(): TemplateResult {
    const status: NlStatus | null = $nlStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('NL')}`;
    if (!status.availability.available) {
      return html`${this.renderHead('unavailable')}
        ${availabilityEmpty(status.availability, 'NL inspection unavailable')}`;
    }
    return html`
      ${this.renderHead(`${status.components.length} pipeline component(s)`)}
      <div class="body">
        <section aria-label="Formalizer availability">
          <h4>Formalizer</h4>
          ${status.formalizer.availability.available
            ? html`<div class="row">
                <span class="pill on">available</span>
                <span class="muted" data-action="nl-formalizer-kind">${status.formalizer.kind ?? 'unknown formalizer'}</span>
                <span class="muted" data-action="nl-formalizer-lm">LM ${status.formalizer.lmAvailable ? 'available' : 'not available'}</span>
              </div>`
            : html`<span class="muted" data-action="nl-formalizer-reason">${status.formalizer.availability.reason ?? 'Unavailable.'}</span>`}
        </section>
        <section aria-label="NL pipeline components">
          <h4>Pipeline components</h4>
          <div class="list">
            ${status.components.map(
              (component) => html`<div class="row-card" data-action="nl-component-row" data-component=${component.id}>
                <div class="row">
                  <strong>${component.name}</strong>
                  <span class="pill ${component.availability.available ? 'on' : 'unavailable'}">${component.availability.available ? 'available' : 'unavailable'}</span>
                </div>
                <span class="muted">${component.description}</span>
                ${component.availability.reason ? html`<span class="muted">${component.availability.reason}</span>` : nothing}
              </div>`
            )}
          </div>
        </section>
      </div>`;
  }
}

@customElement('s-premise-panel')
export class SPremisePanel extends SystemsPanelBase {
  protected requestType = 'premise.status';
  protected heading = 'Premise Strategies';
  protected watchStatus(): void {
    this.watch($premiseStatus);
  }

  protected override renderBody(): TemplateResult {
    const status: PremiseStatus | null = $premiseStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('premise')}`;
    if (!status.availability.available) {
      return html`${this.renderHead('unavailable')}
        ${availabilityEmpty(status.availability, 'Premise inspection unavailable')}`;
    }
    const strategies = [
      ['Term link', status.termLink],
      ['Prolog resolution', status.prologResolution],
      ['Selection', status.selection],
    ] as const;
    return html`
      ${this.renderHead(`${status.primitives.length} primitive(s) · ${status.sources.length} sources · ${status.scorers.length} scorers`)}
      <div class="body">
        <section aria-label="Premise primitives">
          <h4>Primitive strategies</h4>
          <div class="scroll">
            <table>
              <tr><th>Name</th><th>Description</th><th>Sample</th><th>Limit</th><th>Filters</th></tr>
              ${status.primitives.map(
                (primitive) => html`<tr data-action="premise-primitive-row" data-primitive=${primitive.name}>
                  <td>${primitive.name}</td>
                  <td>${primitive.description}</td>
                  <td>${primitive.sampleSize}</td>
                  <td>${primitive.limit}</td>
                  <td>${primitive.filters.map((filter) => (typeof filter === 'string' ? filter : `highConfidence:${filter.highConfidence}`)).join(', ') || '—'}</td>
                </tr>`
              )}
            </table>
          </div>
        </section>
        <section aria-label="Premise pipeline vocabulary">
          <h4>Sources, scorers &amp; filters</h4>
          <span class="muted" data-action="premise-sources">sources: ${status.sources.join(', ')}</span>
          <span class="muted" data-action="premise-scorers">scorers: ${status.scorers.join(', ')}</span>
          <span class="muted" data-action="premise-filters">filters: ${status.filters.join(', ')}</span>
        </section>
        <section aria-label="Premise strategy modules">
          <h4>Strategy modules</h4>
          <div class="list">
            ${strategies.map(
              ([label, availability]) => html`<div class="row-card" data-action="premise-module-row" data-module=${label.toLowerCase().replace(/\s+/g, '-')}>
                <div class="row">
                  <strong>${label}</strong>
                  <span class="pill ${availability.available ? 'on' : 'unavailable'}">${availability.available ? 'available' : 'unavailable'}</span>
                </div>
                ${availability.reason ? html`<span class="muted">${availability.reason}</span>` : nothing}
              </div>`
            )}
          </div>
        </section>
      </div>`;
  }
}

@customElement('s-schema-panel')
export class SSchemaPanel extends SystemsPanelBase {
  protected requestType = 'schema.status';
  protected heading = 'Schema Contracts';
  protected watchStatus(): void {
    this.watch($schemaStatus);
  }

  protected override renderBody(): TemplateResult {
    const status: SchemaStatus | null = $schemaStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('schema')}`;
    if (!status.availability.available) {
      return html`${this.renderHead('unavailable')}
        ${availabilityEmpty(status.availability, 'Schema catalog unavailable')}`;
    }
    return html`
      ${this.renderHead(`${status.contracts.length} schema contract(s)`)}
      <div class="body">
        <section aria-label="Schema contracts">
          <div class="list">
            ${status.contracts.map(
              (contract) => html`<div class="row-card" data-action="schema-contract-row" data-schema=${contract.id}>
                <div class="row">
                  <strong>${contract.name}</strong>
                  <span class="pill ${contract.availability.available ? 'on' : 'unavailable'}">${contract.availability.available ? 'available' : 'unavailable'}</span>
                  <span class="muted">${contract.id}</span>
                </div>
                <span class="muted">${contract.description}</span>
                <span class="muted">source: ${contract.source}</span>
              </div>`
            )}
          </div>
        </section>
      </div>`;
  }
}

@customElement('s-transport-panel')
export class STransportPanel extends SystemsPanelBase {
  protected requestType = 'transport.status';
  protected heading = 'Transports';
  protected watchStatus(): void {
    this.watch($transportStatus);
  }

  protected override renderBody(): TemplateResult {
    const status: TransportStatus | null = $transportStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('transport')}`;
    if (!status.availability.available) {
      return html`${this.renderHead('unavailable')}
        ${availabilityEmpty(status.availability, 'Transport inspection unavailable')}`;
    }
    const available = status.channels.filter((channel) => channel.availability.available).length;
    return html`
      ${this.renderHead(`${available}/${status.channels.length} channel(s) available`)}
      <div class="body">
        <section aria-label="Transport channels">
          <div class="list">
            ${status.channels.map(
              (channel) => html`<div class="row-card" data-action="transport-channel-row" data-channel=${channel.id}>
                <div class="row">
                  <strong>${channel.name}</strong>
                  <span class="pill ${channel.availability.available ? 'on' : 'unavailable'}">${channel.availability.available ? 'available' : 'unavailable'}</span>
                  <span class="muted">${channel.id}</span>
                </div>
                <span class="muted">${channel.description}</span>
                ${channel.availability.reason ? html`<span class="muted">${channel.availability.reason}</span>` : nothing}
              </div>`
            )}
          </div>
        </section>
      </div>`;
  }
}

defineSurface(
  { id: 'autonomy-panel', title: 'Autonomy', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel' },
  SAutonomyPanel
);
defineSurface(
  { id: 'self-panel', title: 'Self Reasoning', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel' },
  SSelfPanel
);
defineSurface(
  { id: 'learning-panel', title: 'Learning & Mining', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel' },
  SLearningPanel
);
defineSurface(
  { id: 'rlfp-panel', title: 'RLFP', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel' },
  SRlfpPanel
);
defineSurface(
  { id: 'loop-panel', title: 'Loop & Decision', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel' },
  SLoopPanel
);
defineSurface(
  { id: 'analysis-panel', title: 'Analysis', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel' },
  SAnalysisPanel
);
defineSurface(
  { id: 'rl-panel', title: 'RL Baselines', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel' },
  SRlPanel
);
defineSurface(
  { id: 'focus-panel', title: 'Focus', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel' },
  SFocusPanel
);
defineSurface(
  { id: 'faculty-panel', title: 'Faculties', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel' },
  SFacultyPanel
);
defineSurface(
  { id: 'nl-panel', title: 'Natural Language', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel' },
  SNlPanel
);
defineSurface(
  { id: 'premise-panel', title: 'Premise Strategies', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel' },
  SPremisePanel
);
defineSurface(
  { id: 'schema-panel', title: 'Schema Contracts', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel' },
  SSchemaPanel
);
defineSurface(
  { id: 'transport-panel', title: 'Transports', group: 'instrument', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel' },
  STransportPanel
);

declare global {
  interface HTMLElementTagNameMap {
    's-autonomy-panel': SAutonomyPanel;
    's-self-panel': SSelfPanel;
    's-learning-panel': SLearningPanel;
    's-rlfp-panel': SRlfpPanel;
    's-loop-panel': SLoopPanel;
    's-analysis-panel': SAnalysisPanel;
    's-rl-panel': SRlPanel;
    's-focus-panel': SFocusPanel;
    's-faculty-panel': SFacultyPanel;
    's-nl-panel': SNlPanel;
    's-premise-panel': SPremisePanel;
    's-schema-panel': SSchemaPanel;
    's-transport-panel': STransportPanel;
  }
}
