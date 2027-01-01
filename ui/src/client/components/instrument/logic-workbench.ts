/**
 * Logic workbench — deterministic axiomatic proof/model/counterexample/check/
 * convert surface with honest engine availability and persisted workspace blocks.
 */
import { LOGIC_ENGINE_CATALOG, type LogicConvertTarget, type LogicEngineHealth, type LogicEngineId, type LogicLimits, type LogicOperation, type LogicResultFrame } from '@senars/protocol/index';
import { css, html, nothing, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { $logicEngines, $logicHistory, $logicResult, eventBus, generateId, send } from '../../core/index';
import { LOGIC_OPERATION_DEFS, logicOperationLabel } from '../../core/logic-commands';
import { defineSurface, SurfaceComponent } from '../../core/surface';
import { panelStyles } from '../studio/studio-api';
import '../primitives/empty-state';

const PROVE_PROGRAM =
  'parent(john, mary). parent(mary, ann). ancestor(X, Y) :- parent(X, Y). ancestor(X, Y) :- parent(X, Z), ancestor(Z, Y).';
const PROVE_GOAL = 'ancestor(john, ann)';
const FORMULA = '{"predicate":"P","args":[],"negated":false}';
const CONVERT_INPUT = 'cat --> animal';

const parseOptionalNumber = (text: string): number | undefined => {
  const trimmed = text.trim();
  if (!trimmed) return undefined;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : undefined;
};

const resultPayload = (result: LogicResultFrame): string =>
  result.verdict
    ? JSON.stringify(result.verdict, null, 2)
    : result.output ?? JSON.stringify(result.error ?? result, null, 2);

const resultStatus = (result: LogicResultFrame): string =>
  result.verdict?.status ?? (result.ok ? 'ok' : (result.error?.code ?? 'failed'));

@customElement('s-logic-workbench')
export class SLogicWorkbench extends SurfaceComponent {
  static override styles = [
    panelStyles,
    css`
      .tabs { display: flex; gap: 2px; flex-wrap: wrap; border-bottom: 1px solid var(--colors-semantic-border-subtle); padding: 0 var(--spacing-scale-2); }
      .tab { border: 0; border-bottom: 2px solid transparent; background: transparent; padding: var(--spacing-scale-2); color: var(--colors-semantic-text-secondary); cursor: pointer; font: inherit; font-size: var(--typography-scale-xs); }
      .tab[aria-selected='true'] { color: var(--colors-semantic-accent-primary); border-bottom-color: var(--colors-semantic-accent-primary); font-weight: var(--typography-fontWeights-semibold); }
      label { display: flex; flex-direction: column; gap: 2px; font-size: var(--typography-scale-xs); color: var(--colors-semantic-text-secondary); }
      .field-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: var(--spacing-scale-2); }
      .engine-row { display: flex; align-items: center; gap: var(--spacing-scale-2); flex-wrap: wrap; }
      .status { font-size: var(--typography-scale-xs); padding: 1px 6px; border-radius: 999px; border: 1px solid var(--colors-semantic-border-subtle); }
      .status.available, .status.proved { color: var(--colors-epistemic-verified-primary); }
      .status.unavailable, .status.unknown { color: var(--colors-epistemic-unknown-primary); }
      .status.refuted, .status.failed { color: var(--colors-primitive-error); }
      .verdict { border: 1px solid var(--colors-semantic-border-subtle); border-radius: var(--borderRadius-component-panel); padding: var(--spacing-scale-2); display: flex; flex-direction: column; gap: var(--spacing-scale-2); }
      .history-item { display: flex; gap: var(--spacing-scale-2); align-items: center; padding: 2px 0; border-bottom: 1px solid var(--colors-semantic-border-subtle); font-size: var(--typography-scale-xs); }
      .history-item span:first-child { flex: 1; overflow-wrap: anywhere; }
    `,
  ];

  @state() private operation: LogicOperation = 'prove';
  @state() private engine: LogicEngineId = 'axiomatic';
  @state() private program = PROVE_PROGRAM;
  @state() private goal = PROVE_GOAL;
  @state() private formula = FORMULA;
  @state() private certificate = '';
  @state() private convertInput = CONVERT_INPUT;
  @state() private convertTo: LogicConvertTarget = 'json';
  @state() private maxDepth = '';
  @state() private maxSolutions = '';
  @state() private maxDomainSize = '';
  @state() private maxModels = '';
  @state() private timeoutMs = '';
  @state() private pendingId = '';
  @state() private notice = '';

  private stopSelect?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($logicEngines);
    this.watch($logicHistory);
    this.watchWith($logicResult, (result) => {
      if (result?.id && result.id === this.pendingId) this.pendingId = '';
    });
    this.stopSelect = eventBus.on('logic:select', ({ operation }) => {
      if (LOGIC_OPERATION_DEFS.some((entry) => entry.id === operation)) {
        this.operation = operation as LogicOperation;
        this.notice = '';
      }
    });
    send({ type: 'logic.engines' });
  }

  override disconnectedCallback(): void {
    this.stopSelect?.();
    this.stopSelect = undefined;
    super.disconnectedCallback();
  }

  protected override surfaceApi() {
    return {
      operation: () => this.operation,
      select: (operation: LogicOperation) => this.setOperation(operation),
      engines: () => $logicEngines.get(),
      history: () => $logicHistory.get(),
      result: () => $logicResult.get(),
      run: () => this.run(),
    };
  }

  private healthOf(engine: LogicEngineId): LogicEngineHealth | undefined {
    const listed = $logicEngines.get().find((item) => item.engine === engine);
    if (listed) return listed;
    const entry = LOGIC_ENGINE_CATALOG.find((item) => item.engine === engine);
    if (!entry) return undefined;
    return entry.engine === 'axiomatic'
      ? { engine: entry.engine, label: entry.label, kind: entry.kind, status: 'available', available: true }
      : {
          engine: entry.engine,
          label: entry.label,
          kind: entry.kind,
          status: 'unavailable',
          available: false,
          reason: 'Availability has not been probed yet.',
        };
  }

  private engineAvailable(): boolean {
    return this.healthOf(this.engine)?.available === true;
  }

  private setOperation(operation: LogicOperation): void {
    this.operation = operation;
    this.notice = '';
  }

  private limits(): LogicLimits | undefined {
    const limits: LogicLimits = {};
    const fields: [keyof LogicLimits, string][] = [
      ['maxDepth', this.maxDepth],
      ['maxSolutions', this.maxSolutions],
      ['maxDomainSize', this.maxDomainSize],
      ['maxModels', this.maxModels],
      ['timeoutMs', this.timeoutMs],
    ];
    for (const [key, text] of fields) {
      const value = parseOptionalNumber(text);
      if (value !== undefined) limits[key] = value;
    }
    return Object.keys(limits).length > 0 ? limits : undefined;
  }

  private async run(): Promise<void> {
    if (!this.engineAvailable() || this.pendingId) return;
    const id = generateId('logic');
    this.pendingId = id;
    this.notice = '';
    const limits = this.limits();
    const base = {
      id,
      engine: this.engine,
      ...(limits ? { limits } : {}),
    };
    switch (this.operation) {
      case 'prove':
        send({ type: 'logic.prove', ...base, program: this.program, goal: this.goal });
        break;
      case 'model':
        send({ type: 'logic.model', ...base, formula: this.formula });
        break;
      case 'counterexample':
        send({ type: 'logic.counterexample', ...base, formula: this.formula });
        break;
      case 'check':
        send({ type: 'logic.check', id, engine: this.engine, certificate: this.certificate });
        break;
      case 'convert':
        send({ type: 'logic.convert', id, engine: this.engine, input: this.convertInput, to: this.convertTo });
        break;
    }
  }

  private loadExample(): void {
    this.notice = '';
    switch (this.operation) {
      case 'prove':
        this.program = PROVE_PROGRAM;
        this.goal = PROVE_GOAL;
        break;
      case 'model':
      case 'counterexample':
        this.formula = FORMULA;
        break;
      case 'check': {
        const proved = $logicHistory.get().find(
          (item) => item.verdict?.status === 'proved' && item.operation === 'prove'
        );
        const certificate =
          proved?.verdict?.status === 'proved' ? proved.verdict.certificate : undefined;
        if (!certificate) {
          this.notice = 'Run Prove first to generate a certificate.';
          break;
        }
        this.certificate = JSON.stringify(certificate, null, 2);
        break;
      }
      case 'convert':
        this.convertInput = CONVERT_INPUT;
        this.convertTo = 'json';
        break;
    }
  }

  private checkCertificate(certificate: unknown): void {
    if (certificate === undefined) return;
    const id = generateId('logic');
    this.pendingId = id;
    this.certificate = JSON.stringify(certificate, null, 2);
    this.notice = '';
    send({ type: 'logic.check', id, engine: 'axiomatic', certificate: this.certificate });
  }

  private copyResult(result: LogicResultFrame): void {
    const text = resultPayload(result);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text);
      this.notice = 'Copied result JSON.';
    }
  }

  private exportResult(result: LogicResultFrame): void {
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return;
    const blob = new Blob([resultPayload(result)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `logic-${result.operation}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  private renderLimits(): TemplateResult {
    const field = (label: string, key: string, value: string, set: (value: string) => void) =>
      html`<label>${label}<input data-limit=${key} .value=${value} @input=${(event: Event) => set((event.target as HTMLInputElement).value)} /></label>`;
    if (this.operation === 'prove') {
      return html`<div class="field-grid" aria-label="Bounds">
        ${field('Max depth', 'maxDepth', this.maxDepth, (v) => (this.maxDepth = v))}
        ${field('Max solutions', 'maxSolutions', this.maxSolutions, (v) => (this.maxSolutions = v))}
        ${field('Timeout ms', 'timeoutMs', this.timeoutMs, (v) => (this.timeoutMs = v))}
      </div>`;
    }
    if (this.operation === 'model' || this.operation === 'counterexample') {
      return html`<div class="field-grid" aria-label="Bounds">
        ${field('Max domain', 'maxDomainSize', this.maxDomainSize, (v) => (this.maxDomainSize = v))}
        ${field('Max models', 'maxModels', this.maxModels, (v) => (this.maxModels = v))}
        ${field('Timeout ms', 'timeoutMs', this.timeoutMs, (v) => (this.timeoutMs = v))}
      </div>`;
    }
    return html``;
  }

  private renderFields(): TemplateResult {
    switch (this.operation) {
      case 'prove':
        return html`
          <label>Program
            <textarea data-input="program" aria-label="Program" .value=${this.program} @input=${(event: Event) => (this.program = (event.target as HTMLTextAreaElement).value)}></textarea>
          </label>
          <label>Goal
            <input data-input="goal" aria-label="Goal" .value=${this.goal} @input=${(event: Event) => (this.goal = (event.target as HTMLInputElement).value)} />
          </label>`;
      case 'model':
      case 'counterexample':
        return html`<label>Formula JSON
          <textarea data-input="formula" aria-label="Formula JSON" .value=${this.formula} @input=${(event: Event) => (this.formula = (event.target as HTMLTextAreaElement).value)}></textarea>
        </label>`;
      case 'check':
        return html`<label>Certificate JSON
          <textarea data-input="certificate" aria-label="Certificate JSON" .value=${this.certificate} @input=${(event: Event) => (this.certificate = (event.target as HTMLTextAreaElement).value)}></textarea>
        </label>`;
      case 'convert':
        return html`
          <label>Input
            <input data-input="convert-input" aria-label="Input" .value=${this.convertInput} @input=${(event: Event) => (this.convertInput = (event.target as HTMLInputElement).value)} />
          </label>
          <label>Target
            <select data-input="convert-to" aria-label="Convert target" @change=${(event: Event) => (this.convertTo = (event.target as HTMLSelectElement).value as LogicConvertTarget)}>
              ${(['json', 'narsese', 'prolog', 'tptp'] as const).map((target) => html`<option value=${target} ?selected=${this.convertTo === target}>${target}</option>`)}
            </select>
          </label>`;
    }
  }

  private renderResult(): TemplateResult {
    const result = $logicResult.get();
    if (!result) {
      return html`<s-empty-state icon="tool" heading="Run a deterministic logic check" description="Choose an operation, load an example, and run it against the axiomatic core. Proofs return re-checkable certificates."></s-empty-state>`;
    }
    const status = resultStatus(result);
    const persisted = result.ok && ['prove', 'model', 'counterexample', 'check'].includes(result.operation);
    return html`
      <div class="verdict" data-action="logic-result" data-operation=${result.operation} data-status=${status}>
        <div class="row">
          <strong>${logicOperationLabel(result.operation)}</strong>
          <span class="status ${status}">${status}</span>
          <span class="muted">${result.engine} · ${result.durationMs} ms</span>
          <span class="muted">${persisted ? 'Saved to workspace' : ''}</span>
          <button class="btn" data-action="copy-result" @click=${() => this.copyResult(result)}>Copy JSON</button>
          <button class="btn" data-action="export-result" @click=${() => this.exportResult(result)}>Export JSON</button>
        </div>
        ${result.limits && Object.keys(result.limits).length > 0
          ? html`<div class="muted" data-action="logic-limits">Limits: ${Object.entries(result.limits).map(([key, value]) => `${key}=${value}`).join(', ')}</div>`
          : nothing}
        ${result.error
          ? html`<div class="err" data-action="logic-error" data-code=${result.error.code}>
              ${result.error.message}${result.error.remedy ? html`<div class="muted">${result.error.remedy}</div>` : nothing}
            </div>`
          : nothing}
        ${result.verdict?.status === 'proved'
          ? html`
              <div class="row">
                <span>Certificate generated${result.operation === 'prove' ? ` · ${result.verdict.certificate && typeof result.verdict.certificate === 'object' && 'proof' in result.verdict.certificate ? `${(result.verdict.certificate as { proof: unknown[] }).proof.length} steps` : ''}` : ''}</span>
                <button class="btn" data-action="logic-check" @click=${() => this.checkCertificate(result.verdict?.status === 'proved' ? result.verdict.certificate : undefined)}>Check independently</button>
              </div>
              <pre data-action="logic-certificate">${JSON.stringify(result.verdict.certificate, null, 2)}</pre>`
          : nothing}
        ${result.verdict?.status === 'refuted'
          ? html`<pre data-action="logic-countermodel">${JSON.stringify(result.verdict.countermodel, null, 2)}</pre>`
          : nothing}
        ${result.verdict?.status === 'unknown'
          ? html`<p class="muted" data-action="logic-unknown">${result.verdict.reason}</p>`
          : nothing}
        ${result.output !== undefined
          ? html`<pre data-action="logic-output">${result.output}</pre>`
          : nothing}
      </div>`;
  }

  protected override renderBody(): TemplateResult {
    const engines = LOGIC_ENGINE_CATALOG.map((entry) => this.healthOf(entry.engine)!);
    const health = this.healthOf(this.engine);
    const history = $logicHistory.get().slice(0, 12);
    return html`
      <div class="head">
        <strong>Logic Workbench</strong>
        <span class="muted">Deterministic axiomatic core</span>
        <button class="btn" data-action="refresh-engines" @click=${() => send({ type: 'logic.engines' })}>Refresh engines</button>
      </div>
      <div class="tabs" role="tablist" aria-label="Logic operations">
        ${LOGIC_OPERATION_DEFS.map(
          (entry) => html`<button class="tab" role="tab" data-operation=${entry.id} aria-selected=${this.operation === entry.id ? 'true' : 'false'} @click=${() => this.setOperation(entry.id)}>${entry.label}</button>`
        )}
      </div>
      <div class="body">
        <div class="engine-row">
          <label>Engine
            <select data-input="engine" aria-label="Logic engine" @change=${(event: Event) => (this.engine = (event.target as HTMLSelectElement).value as LogicEngineId)}>
              ${engines.map(
                (item) => html`<option value=${item.engine} ?selected=${this.engine === item.engine}>${item.label}${item.available ? '' : ' · unavailable'}</option>`
              )}
            </select>
          </label>
          <span class="status ${health?.status ?? 'unavailable'}" data-action="engine-status">${health?.available ? 'available' : health?.status ?? 'unavailable'}</span>
          ${health && !health.available && health.reason ? html`<span class="muted" data-action="engine-reason">${health.reason}</span>` : nothing}
          <button class="btn" data-action="load-example" @click=${() => this.loadExample()}>Load example</button>
        </div>
        ${this.notice ? html`<div class="muted" data-action="logic-notice">${this.notice}</div>` : nothing}
        ${this.renderFields()}
        ${this.renderLimits()}
        <div class="row">
          <button class="btn" data-action="run-logic" ?disabled=${!this.engineAvailable() || Boolean(this.pendingId)} @click=${() => void this.run()}>
            ${this.pendingId ? 'Running…' : `Run ${logicOperationLabel(this.operation)}`}
          </button>
          ${!this.engineAvailable() ? html`<span class="muted">Selected engine is unavailable — choose Axiomatic SLD.</span>` : nothing}
        </div>
        <section aria-label="Result">${this.renderResult()}</section>
        <section aria-label="Engine availability">
          <h4>Engine availability</h4>
          ${engines.map(
            (item) => html`<div class="history-item" data-engine=${item.engine} data-status=${item.status}>
              <span>${item.label}</span>
              <span class="status ${item.status}">${item.status}</span>
              <span class="muted">${item.reason ?? item.required ?? ''}</span>
            </div>`
          )}
        </section>
        <section aria-label="History">
          <h4>History</h4>
          ${history.length === 0
            ? html`<p class="muted">No logic runs yet.</p>`
            : history.map(
                (item) => html`<div class="history-item" data-history-id=${item.id ?? ''}>
                  <span>${logicOperationLabel(item.operation)} · ${resultStatus(item)}</span>
                  <span class="muted">${item.engine}</span>
                  <span class="muted">${item.durationMs} ms</span>
                </div>`
              )}
        </section>
      </div>`;
  }
}

defineSurface(
  {
    id: 'logic-workbench',
    title: 'Logic Workbench',
    group: 'instrument',
    a11y: { role: 'region' },
    capability: 'reasoning',
    placement: 'panel',
  },
  SLogicWorkbench
);

declare global {
  interface HTMLElementTagNameMap {
    's-logic-workbench': SLogicWorkbench;
  }
}
