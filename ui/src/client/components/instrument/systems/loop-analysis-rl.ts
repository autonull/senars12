import type { AnalysisStatus, RlStatus } from '@senars/protocol/index';
import { html, nothing, type TemplateResult } from 'lit';
import { customElement } from 'lit/decorators.js';
import { $analysisStatus, $loopStatus, $rlStatus, send } from '../../../core/index';
import { $agentBudget, $agentDelegations } from '../../../core/store';
import { SystemsPanelBase, type SystemsStatusRequestType } from './base';

@customElement('s-loop-panel')
export class SLoopPanel extends SystemsPanelBase {
  protected requestType: SystemsStatusRequestType = 'loop.status';
  protected heading = 'Loop & decision';

  protected override renderBody(): TemplateResult {
    const status = $loopStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('loop')}`;
    if (!status.availability.available) {
      return this.renderUnavailable(status.availability, 'Loop inspection unavailable');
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
  protected requestType: SystemsStatusRequestType = 'analysis.status';
  protected heading = 'Analysis';

  protected override renderBody(): TemplateResult {
    const status: AnalysisStatus | null = $analysisStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('analysis')}`;
    if (!status.availability.available) {
      return this.renderUnavailable(status.availability, 'Analysis inspection unavailable');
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
  protected requestType: SystemsStatusRequestType = 'rl.status';
  protected heading = 'RL Baselines';

  protected override renderBody(): TemplateResult {
    const status: RlStatus | null = $rlStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('RL baseline')}`;
    if (!status.availability.available) {
      return this.renderUnavailable(status.availability, 'RL baselines unavailable');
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
