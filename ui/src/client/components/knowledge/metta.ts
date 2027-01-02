import { html, nothing, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { send } from '../../core/index';
import { $mettaResult, $mettaStatus } from '../../core/store';
import { defineSurface } from '../../core/surface';
import { DEFAULT_VISIBLE_ROWS, visibleRows } from '../../utils/virtual-list';
import { KnowledgeSurfaceBase, knowledgeStyles } from './shared';
@customElement('s-knowledge-metta')
export class KnowledgeMetta extends KnowledgeSurfaceBase {
  static override styles = knowledgeStyles;
  protected readonly queries = ['metta'] as const;
  @state() private mettaDraft = '';
  @state() private mettaMode: 'auto' | 'filter' | 'eval' = 'auto';
  @state() private mettaSpace = 'nar-beliefs';
  @state() private mettaDefineDraft = '';
  @state() private shownAtoms = DEFAULT_VISIBLE_ROWS;
  protected bindAtoms(): void {
    this.watch($mettaResult);
    this.watch($mettaStatus);
  }
  override connectedCallback(): void {
    super.connectedCallback();
    send({ type: 'knowledge.metta.status' });
    send({ type: 'knowledge.metta.query', query: '' });
  }
  private spaceParam(): { space?: string } {
    const space = this.mettaSpace.trim();
    return space && space !== 'nar-beliefs' ? { space } : {};
  }
  private query(): void {
    const mode = this.mettaMode === 'auto' ? undefined : this.mettaMode;
    send({
      type: 'knowledge.metta.query',
      query: this.mettaDraft,
      ...(mode ? { mode } : {}),
      ...this.spaceParam(),
    });
  }
  private define(): void {
    const query = this.mettaDefineDraft.trim();
    if (!query) return;
    send({ type: 'knowledge.metta.query', query, mode: 'define', ...this.spaceParam() });
  }
  private reset(): void {
    send({ type: 'knowledge.metta.query', query: '', mode: 'reset', ...this.spaceParam() });
  }
  private renderStatus(): TemplateResult | typeof nothing {
    const status = $mettaStatus.get();
    if (!status) return nothing;
    return html`
      <div class="muted" data-action="metta-health">
        Engine ${status.engine.id} · ${status.engine.status}${status.engine.reason ? ` — ${status.engine.reason}` : ''}
      </div>
      <div class="muted" data-action="metta-operations">
        ${status.operations.map(
          (op) => html`<span data-metta-operation=${op.id}>
            ${op.id}: ${
              op.availability.available
                ? `available${op.stateless ? ' (stateless)' : ''}`
                : `unavailable${op.availability.reason ? ` — ${op.availability.reason}` : ''}`
            }
          </span> `
        )}
      </div>
    `;
  }
  private renderSpaceToolbar(): TemplateResult {
    const status = $mettaStatus.get();
    const spaces = status?.spaces.length
      ? status.spaces
      : [
          {
            id: 'nar-beliefs',
            source: 'nar-beliefs' as const,
            atomCount: 0,
            availability: { available: true },
          },
        ];
    return html`
      <div class="toolbar">
        <select aria-label="MeTTa query mode" data-action="metta-mode"
          @change=${(e: Event) => {
            this.mettaMode = (e.target as HTMLSelectElement).value as 'auto' | 'filter' | 'eval';
          }}>
          <option value="auto" ?selected=${this.mettaMode === 'auto'}>Auto</option>
          <option value="filter" ?selected=${this.mettaMode === 'filter'}>Filter</option>
          <option value="eval" ?selected=${this.mettaMode === 'eval'}>Evaluate</option>
        </select>
        <select aria-label="MeTTa space" data-action="metta-space"
          @change=${(e: Event) => {
            this.mettaSpace = (e.target as HTMLSelectElement).value;
          }}>
          ${spaces.map(
            (space) => html`<option value=${space.id} ?selected=${this.mettaSpace === space.id}
              ?disabled=${!space.availability.available}>
              ${space.id} (${space.atomCount} atom${space.atomCount === 1 ? '' : 's'})${space.availability.available ? '' : ' — unavailable'}
            </option>`
          )}
        </select>
      </div>
    `;
  }
  private renderDefine(): TemplateResult | typeof nothing {
    const defineOp = $mettaStatus.get()?.operations.find((op) => op.id === 'define');
    if (!defineOp || !defineOp.availability.available) {
      return defineOp?.availability.reason
        ? html`<p class="muted" data-action="metta-define-note">Define/rewrite: ${defineOp.availability.reason}</p>`
        : nothing;
    }
    return html`
      <h4>Define / rewrite</h4>
      <div class="toolbar">
        <input aria-label="MeTTa definition" data-action="metta-define-input" placeholder="(= (add $x 0) $x)"
          .value=${this.mettaDefineDraft} @input=${(e: Event) => {
            this.mettaDefineDraft = (e.target as HTMLInputElement).value;
          }}
          @keydown=${(e: KeyboardEvent) => {
            if (e.key === 'Enter') this.define();
          }} />
        <button data-action="metta-define" @click=${() => this.define()}>Define</button>
        <button data-action="metta-reset" @click=${() => this.reset()}>Reset</button>
      </div>
    `;
  }
  private renderRules(): TemplateResult | typeof nothing {
    const rules = $mettaStatus.get()?.rules ?? [];
    if (!rules.length) return nothing;
    return html`
      <h4>Definitions</h4>
      <div data-action="metta-rules">
        ${rules.map((rule) => html`<div class="row mono" data-metta-rule=${rule}>${rule}</div>`)}
      </div>
    `;
  }
  protected override renderContent(): TemplateResult {
    const metta = $mettaResult.get();
    const format = metta?.format;
    return html`
      <h3>MeTTa space</h3>
      ${this.renderStatus()}
      <div class="toolbar">
        <input aria-label="MeTTa query" data-action="metta-input" placeholder="Filter atoms or evaluate (+ 2 2)"
          .value=${this.mettaDraft} @input=${(e: Event) => {
            this.mettaDraft = (e.target as HTMLInputElement).value;
          }}
          @keydown=${(e: KeyboardEvent) => {
            if (e.key === 'Enter') this.query();
          }} />
        <button data-action="metta-query" @click=${() => this.query()}>Query</button>
      </div>
      ${this.renderSpaceToolbar()}
      ${this.renderDefine()}
      ${this.renderRules()}
      ${
        metta?.unavailable
          ? html`<p class="warn" data-action="metta-unavailable">MeTTa is unavailable: ${metta.error ?? 'no engine for this backend'}</p>`
          : metta?.error
            ? html`<p class="warn" data-action="metta-error">${metta.error}</p>`
            : nothing
      }
      ${
        metta && !metta.unavailable
          ? html`<div class="muted" data-action="metta-format">
            ${
              metta.result
                ? format === 'define'
                  ? 'Definition stored (session)'
                  : format === 'reset'
                    ? 'Definitions cleared'
                    : `Result (${format ?? 'eval'})`
                : `${format ?? 'list'}${metta.result ? '' : ` · ${metta.atoms.length} atom(s)`}`
            }
            ${metta.space ? ` · space ${metta.space}` : ''}
          </div>`
          : nothing
      }
      ${metta?.result ? html`<pre data-action="metta-result">${metta.result}</pre>` : nothing}
      ${
        metta?.trace?.length
          ? html`<div class="muted" data-action="metta-trace-label">Rewrite trace</div>
            <pre data-action="metta-trace">${metta.trace.join('\n')}</pre>`
          : nothing
      }
      ${
        metta?.atoms.length === 0 && !metta.result && !metta.error && !metta.unavailable
          ? html`<p class="muted">No matching atoms.</p>`
          : nothing
      }
      ${(() => {
        const slice = visibleRows(metta?.atoms ?? [], this.shownAtoms);
        return html`${slice.items.map(
          (atom) => html`<div class="row mono" data-metta-atom=${atom}>${atom}</div>`
        )}
        ${
          slice.hidden > 0
            ? html`<button data-action="atoms-more" @click=${() => (this.shownAtoms = slice.next)}>Show ${slice.hidden} more</button>`
            : ''
        }`;
      })()}
    `;
  }
}
defineSurface(
  { id: 'knowledge-metta', title: 'MeTTa', group: 'knowledge', placement: 'panel' },
  KnowledgeMetta
);
declare global {
  interface HTMLElementTagNameMap {
    's-knowledge-metta': KnowledgeMetta;
  }
}
