/**
 * Oracle inspector — honest engine availability plus a bounded run form for
 * executable solver/engine adapters. Never fabricates a run when unavailable.
 */
import {
  ORACLE_ENGINE_CATALOG,
  type OracleEngineHealth,
  type OracleEngineId,
  type OracleLimits,
  type OracleOperationInfo,
  type OracleResultFrame,
} from '@senars/protocol/index';
import { css, html, nothing, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { $oracleEngines, $oracleHistory, $oracleOperations, $oracleResult, generateId, send } from '../../core/index';
import { defineSurface, SurfaceComponent } from '../../core/surface';
import { panelStyles } from '../studio/studio-api';
import '../primitives/empty-state';

const parseOptionalNumber = (text: string): number | undefined => {
  const trimmed = text.trim();
  if (!trimmed) return undefined;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : undefined;
};

@customElement('s-oracle-inspector')
export class SOracleInspector extends SurfaceComponent {
  static override styles = [
    panelStyles,
    css`
      label { display: flex; flex-direction: column; gap: 2px; font-size: var(--typography-scale-xs); color: var(--colors-semantic-text-secondary); }
      .matrix { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: var(--spacing-scale-2); }
      .engine-card { border: 1px solid var(--colors-semantic-border-subtle); border-radius: var(--borderRadius-component-panel); padding: var(--spacing-scale-2); display: flex; flex-direction: column; gap: var(--spacing-scale-1); }
      .engine-card[data-status='available'] { border-color: var(--colors-epistemic-verified-primary); }
      .status { font-size: var(--typography-scale-xs); padding: 1px 6px; border-radius: 999px; border: 1px solid var(--colors-semantic-border-subtle); }
      .status.available, .status.ok { color: var(--colors-epistemic-verified-primary); }
      .status.unavailable, .status.misconfigured, .status.offline { color: var(--colors-epistemic-unknown-primary); }
      .status.failed { color: var(--colors-primitive-error); }
      .field-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: var(--spacing-scale-2); }
      .result { border: 1px solid var(--colors-semantic-border-subtle); border-radius: var(--borderRadius-component-panel); padding: var(--spacing-scale-2); display: flex; flex-direction: column; gap: var(--spacing-scale-1); }
      .history-item { display: flex; gap: var(--spacing-scale-2); align-items: center; padding: 2px 0; border-bottom: 1px solid var(--colors-semantic-border-subtle); font-size: var(--typography-scale-xs); }
      .history-item span:first-child { flex: 1; overflow-wrap: anywhere; }
      .scroll { overflow: auto; max-height: 240px; }
    `,
  ];

  @state() private engine: OracleEngineId = 'engine.z3';
  @state() private input = '(declare-const x Int)\n(assert (= x 1))\n(check-sat)';
  @state() private query = '';
  @state() private timeoutMs = '';
  @state() private maxSteps = '';
  @state() private maxSolutions = '';
  @state() private models = '';
  @state() private pendingId = '';
  @state() private notice = '';

  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($oracleEngines);
    this.watch($oracleOperations);
    this.watch($oracleHistory);
    this.watchWith($oracleResult, (result) => {
      if (result?.id && result.id === this.pendingId) this.pendingId = '';
    });
    send({ type: 'oracle.engines' });
  }

  protected override surfaceApi() {
    return {
      engines: () => $oracleEngines.get(),
      operations: () => $oracleOperations.get(),
      result: () => $oracleResult.get(),
      history: () => $oracleHistory.get(),
      selectedEngine: () => this.engine,
      selectEngine: (engine: OracleEngineId) => {
        this.engine = engine;
        this.notice = '';
      },
      setInput: (input: string) => {
        this.input = input;
      },
      setQuery: (query: string) => {
        this.query = query;
      },
      run: () => this.run(),
    };
  }

  private healthOf(engine: OracleEngineId): OracleEngineHealth | undefined {
    const listed = $oracleEngines.get().find((item) => item.engine === engine);
    if (listed) return listed;
    const entry = ORACLE_ENGINE_CATALOG.find((item) => item.engine === engine);
    if (!entry) return undefined;
    return {
      engine: entry.engine,
      label: entry.label,
      provider: entry.provider,
      status: 'unavailable',
      available: false,
      reason: 'Availability has not been probed yet.',
      required: entry.required,
      specs: [],
    };
  }

  private engineAvailable(): boolean {
    return this.healthOf(this.engine)?.available === true;
  }

  private limits(): OracleLimits | undefined {
    const limits: OracleLimits = {};
    const fields: [keyof OracleLimits, string][] = [
      ['timeoutMs', this.timeoutMs],
      ['maxSteps', this.maxSteps],
      ['maxSolutions', this.maxSolutions],
      ['models', this.models],
    ];
    for (const [key, text] of fields) {
      const value = parseOptionalNumber(text);
      if (value !== undefined) limits[key] = value;
    }
    return Object.keys(limits).length > 0 ? limits : undefined;
  }

  private async run(): Promise<void> {
    if (!this.engineAvailable() || this.pendingId) return;
    const id = generateId('oracle');
    this.pendingId = id;
    this.notice = '';
    const limits = this.limits();
    send({
      type: 'oracle.run',
      id,
      engine: this.engine,
      input: this.input,
      ...(this.query.trim() ? { query: this.query } : {}),
      ...(limits ? { limits } : {}),
    });
  }

  private resultStatus(result: OracleResultFrame): string {
    return result.ok ? 'ok' : (result.error?.code ?? 'failed');
  }

  private renderEngines() {
    const engines = $oracleEngines.get();
    if (engines.length === 0) {
      return html`<s-empty-state
        icon="tool"
        heading="No oracle engines probed"
        description="Refresh to probe the solver and MeTTa adapters and show honest availability."
      ></s-empty-state>`;
    }
    return html`<div class="matrix">
      ${engines.map((entry) => html`
        <div class="engine-card" data-engine=${entry.engine} data-status=${entry.status}>
          <div class="engine-row">
            <strong>${entry.label}</strong>
            <span class="status ${entry.status}">${entry.status}</span>
          </div>
          <span class="muted" data-action="engine-provider">provider: ${entry.provider}</span>
          ${entry.reason ? html`<span class="muted" data-action="engine-reason">${entry.reason}</span>` : nothing}
          ${entry.required ? html`<span class="muted">required: ${entry.required}</span>` : nothing}
          ${entry.specs.length > 0
            ? html`<details>
                <summary>${entry.specs.length} spec(s)</summary>
                ${entry.specs.map((spec) => html`
                  <div class="muted" data-spec=${spec.key}>
                    ${spec.name} · ${spec.provider}
                    ${spec.requiredEnv.length ? ` · env ${spec.requiredEnv.join(', ')}` : ''}
                    ${spec.costMilli !== undefined ? ` · cost ${spec.costMilli}m` : ''}
                    ${spec.maxLatencyMs !== undefined ? ` · latency ${spec.maxLatencyMs}ms` : ''}
                    ${spec.offlineCapable !== undefined ? ` · ${spec.offlineCapable ? 'offline' : 'online'}` : ''}
                  </div>`)}
              </details>`
            : nothing}
        </div>`)}
    </div>`;
  }

  private renderOperations(operations: OracleOperationInfo[]) {
    if (operations.length === 0) return nothing;
    return html`<details open>
      <summary>Operation catalog (${operations.length})</summary>
      <div class="scroll">
        <table>
          <tr><th>Operation</th><th>Provider</th><th>Env</th><th>Budget</th><th>Runnable</th></tr>
          ${operations.map((op) => html`
            <tr data-operation=${op.operation}>
              <td>${op.operation}</td>
              <td>${op.provider}</td>
              <td>${op.requiredEnv.join(', ') || '—'}</td>
              <td>${op.costMilli !== undefined ? `${op.costMilli}m` : '—'} / ${op.maxLatencyMs !== undefined ? `${op.maxLatencyMs}ms` : '—'}${op.offlineCapable ? ' · offline' : ''}</td>
              <td>${op.runnable ? 'yes (engine form)' : 'catalog only'}</td>
            </tr>`)}
        </table>
      </div>
    </details>`;
  }

  private renderResult(result: OracleResultFrame | null) {
    if (!result) return nothing;
    return html`<div class="result" data-action="oracle-result" data-ok=${String(result.ok)}>
      <div class="engine-row">
        <strong>${result.engine}</strong>
        <span class="status ${this.resultStatus(result)}">${this.resultStatus(result)}</span>
        <span class="muted">${result.provider ?? ''} · ${result.durationMs}ms</span>
      </div>
      ${result.limits ? html`<span class="muted" data-action="oracle-limits">limits: ${Object.entries(result.limits).map(([k, v]) => `${k}=${v}`).join(', ')}</span>` : nothing}
      ${result.output ? html`<pre data-action="oracle-output">${result.output}</pre>` : nothing}
      ${result.error
        ? html`<div class="warn" data-action="oracle-error">
            ${result.error.code}: ${result.error.message}
            ${result.error.remedy ? html`<div class="muted">${result.error.remedy}</div>` : nothing}
          </div>`
        : nothing}
    </div>`;
  }

  protected override renderBody(): TemplateResult {
    const engine = this.engine;
    const health = this.healthOf(engine);
    const available = health?.available === true;
    const operations = $oracleOperations.get();
    const result = $oracleResult.get();
    const history = $oracleHistory.get();
    return html`
      <div class="head">
        <strong>Oracle engines</strong>
        <span class="muted">${oracleAvailableCount()}/${$oracleEngines.get().length || ORACLE_ENGINE_CATALOG.length} available</span>
        <button class="btn" data-action="refresh-oracles" @click=${() => send({ type: 'oracle.engines' })}>Refresh</button>
      </div>
      <div class="body">
        <section aria-label="Engine availability">${this.renderEngines()}</section>
        ${this.renderOperations(operations)}
        <section aria-label="Oracle run">
          <div class="engine-row">
            <label>Engine
              <select data-input="oracle-engine" @change=${(e: Event) => {
                this.engine = (e.target as HTMLSelectElement).value as OracleEngineId;
                this.notice = '';
              }}>
                ${ORACLE_ENGINE_CATALOG.map((entry) => html`
                  <option value=${entry.engine} ?selected=${entry.engine === this.engine}>${entry.label}</option>`)}
              </select>
            </label>
            <span class="status ${health?.status ?? 'unavailable'}" data-action="selected-engine-status">${health?.status ?? 'unavailable'}</span>
          </div>
          ${!available && health?.reason ? html`<div class="muted" data-action="oracle-unavailable-reason">${health.reason}</div>` : nothing}
          <label>Input
            <textarea data-input="oracle-input" rows="5" .value=${this.input}
              @input=${(e: Event) => {
                this.input = (e.target as HTMLTextAreaElement).value;
              }}></textarea>
          </label>
          <label>Query (Tau Prolog / MeTTa fallback)
            <input data-input="oracle-query" .value=${this.query}
              @input=${(e: Event) => {
                this.query = (e.target as HTMLInputElement).value;
              }} />
          </label>
          <div class="field-grid">
            <label>timeoutMs
              <input data-limit="timeoutMs" .value=${this.timeoutMs}
                @input=${(e: Event) => {
                  this.timeoutMs = (e.target as HTMLInputElement).value;
                }} />
            </label>
            <label>maxSteps
              <input data-limit="maxSteps" .value=${this.maxSteps}
                @input=${(e: Event) => {
                  this.maxSteps = (e.target as HTMLInputElement).value;
                }} />
            </label>
            <label>maxSolutions
              <input data-limit="maxSolutions" .value=${this.maxSolutions}
                @input=${(e: Event) => {
                  this.maxSolutions = (e.target as HTMLInputElement).value;
                }} />
            </label>
            <label>models
              <input data-limit="models" .value=${this.models}
                @input=${(e: Event) => {
                  this.models = (e.target as HTMLInputElement).value;
                }} />
            </label>
          </div>
          <div class="engine-row">
            <button class="btn" data-action="run-oracle" ?disabled=${!available || Boolean(this.pendingId)} @click=${() => void this.run()}>
              ${this.pendingId ? 'Running…' : 'Run'}
            </button>
            ${this.notice ? html`<span class="muted">${this.notice}</span>` : nothing}
          </div>
        </section>
        ${this.renderResult(result)}
        ${history.length > 0
          ? html`<section aria-label="Oracle history">
              <h4>Recent runs</h4>
              ${history.slice(0, 8).map((item) => html`
                <div class="history-item" data-oracle-history>
                  <span>${item.engine}${item.output ? ` · ${item.output.slice(0, 60)}` : ''}${item.error ? ` · ${item.error.message}` : ''}</span>
                  <span class="muted">${item.ok ? 'ok' : item.error?.code ?? 'failed'} · ${item.durationMs}ms</span>
                </div>`)}
            </section>`
          : nothing}
      </div>`;
  }
}

const oracleAvailableCount = (): number =>
  $oracleEngines.get().filter((entry) => entry.available).length;

defineSurface(
  {
    id: 'oracle-inspector',
    title: 'Oracle Engines',
    group: 'instrument',
    a11y: { role: 'region' },
    capability: 'reasoning',
    placement: 'panel',
  },
  SOracleInspector
);

declare global {
  interface HTMLElementTagNameMap {
    's-oracle-inspector': SOracleInspector;
  }
}
