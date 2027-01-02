import { html, nothing, type TemplateResult } from 'lit';
import { customElement } from 'lit/decorators.js';
import { $autonomyStatus, $knowledgeAudit, $learningStatus, $rlfpStatus, $selfStatus, send } from '../../../core/index';
import { SystemsPanelBase, availabilityEmpty, timeText, renderProposal, type SystemsStatusRequestType } from './base';

@customElement('s-autonomy-panel')
export class SAutonomyPanel extends SystemsPanelBase {
  protected requestType: SystemsStatusRequestType = 'autonomy.status';
  protected heading = 'Autonomy';

  protected override renderBody(): TemplateResult {
    const status = $autonomyStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('autonomy')}`;
    if (!status.availability.available) {
      return this.renderUnavailable(status.availability, 'Autonomy runtime unavailable');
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
  protected requestType: SystemsStatusRequestType = 'self.status';
  protected heading = 'Self-reasoning';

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
  protected requestType: SystemsStatusRequestType = 'learning.status';
  protected heading = 'Learning & mining';

  protected override renderBody(): TemplateResult {
    const status = $learningStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('learning')}`;
    if (!status.availability.available) {
      return this.renderUnavailable(status.availability, 'Learning inspection unavailable');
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
  protected requestType: SystemsStatusRequestType = 'rlfp.status';
  protected heading = 'RLFP';

  protected override renderBody(): TemplateResult {
    const status = $rlfpStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('RLFP')}`;
    if (!status.availability.available) {
      return this.renderUnavailable(status.availability, 'RLFP unavailable');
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
