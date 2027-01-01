/**
 * Evidence braid view — renders the latest derivation record's evidence
 * lineage as shared vs independent strands over ordered inference steps.
 */
import { css, html, nothing, svg, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { $cognitiveEvents } from '../../core/store';
import { latestDerivationRecord, type DerivationRecordData } from '../../core/derivation';
import { buildEvidenceBraid, type EvidenceBraid } from '../../core/evidence-braid';
import { defineSurface, SurfaceComponent } from '../../core/surface';
const WIDTH = 720;
const ROW = 34;
const STEP_X = 92;
const TOP = 34;
const LABEL_CHARS = 26;

const short = (value: string): string =>
  value.length > LABEL_CHARS ? `${value.slice(0, LABEL_CHARS - 1)}…` : value;

@customElement('s-evidence-braid')
export class SEvidenceBraid extends SurfaceComponent {
  static override styles = css`
    :host { display: block; font-family: var(--typography-fontFamilies-data); font-size: var(--typography-scale-sm); }
    .panel { padding: var(--spacing-scale-3); display: flex; flex-direction: column; gap: var(--spacing-scale-2); }
    h3 { margin: 0; font-size: var(--typography-scale-xs); text-transform: uppercase; letter-spacing: 0.04em; color: var(--colors-semantic-text-secondary); }
    svg { display: block; width: 100%; height: auto; background: var(--colors-semantic-bg-base); border: 1px solid var(--colors-semantic-border-subtle); border-radius: var(--borderRadius-component-panel); }
    .empty, .muted { color: var(--colors-semantic-text-muted); font-size: var(--typography-scale-xs); }
    .summary { display: flex; flex-wrap: wrap; gap: var(--spacing-scale-3); color: var(--colors-semantic-text-secondary); font-size: var(--typography-scale-xs); }
    .summary strong { color: var(--colors-semantic-text-primary); }
    ul { margin: 0; padding-left: var(--spacing-scale-4); color: var(--colors-semantic-text-secondary); font-size: var(--typography-scale-xs); }
  `;

  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($cognitiveEvents);
  }

  private braidFor(record: DerivationRecordData): EvidenceBraid {
    return buildEvidenceBraid(record.steps);
  }

  private renderSvg(record: DerivationRecordData, braid: EvidenceBraid): TemplateResult {
    const stepCount = Math.max(braid.steps.length, 1);
    const width = Math.max(WIDTH, TOP + stepCount * STEP_X + 120);
    const height = TOP + Math.max(braid.strands.length, 1) * ROW + 24;
    const xOf = (index: number): number => TOP + index * STEP_X;
    return svg`<svg viewBox="0 0 ${width} ${height}" role="img"
      aria-label=${`Evidence braid for ${record.goalTerm}: ${braid.uniqueEvidence} unique evidence strands across ${braid.steps.length} steps`}>
      ${braid.steps.map(
        (step, index) => svg`<g data-step=${index}>
          <text x=${xOf(index)} y="16" fill="var(--colors-semantic-text-secondary)" font-size="10">
            ${index + 1}. ${short(step.ruleId)}
          </text>
          <line x1=${xOf(index)} y1=${TOP - 4} x2=${xOf(index)} y2=${height - 20}
            stroke="var(--colors-semantic-border-subtle)" stroke-width="1" stroke-dasharray="2 3" />
        </g>`
      )}
      ${braid.strands.map((strand, row) => {
        const y = TOP + row * ROW + 8;
        const xs = strand.stepIndices.map(xOf);
        const path = xs
          .map((x, i) => `${i === 0 ? 'M' : 'L'}${x},${y}`)
          .join(' ');
        const stroke = strand.dependent || strand.shared
          ? 'var(--colors-primitive-accent-amber)'
          : 'var(--colors-cognitiveLens-belief-primary)';
        return svg`<g data-strand-id=${strand.id} data-shared=${strand.shared} data-dependent=${strand.dependent}>
          <path d=${path} fill="none" stroke=${stroke}
            stroke-width=${strand.shared ? 3 : 1.5}
            stroke-dasharray=${strand.dependent ? '4 3' : 'none'} />
          ${xs.map(
            (x) => svg`<circle cx=${x} cy=${y} r=${strand.shared ? 4 : 3} fill=${stroke} />`
          )}
          <text x=${Math.min(Math.max(...xs) + 10, width - 110)} y=${y + 3}
            fill="var(--colors-semantic-text-muted)" font-size="9"
            data-strand-label=${strand.id}>${short(strand.id)}</text>
        </g>`;
      })}
    </svg>`;
  }

  protected override renderBody(): TemplateResult {
    const record = latestDerivationRecord($cognitiveEvents.get());
    if (!record) {
      return html`<div class="panel" data-action="evidence-braid">
        <p class="empty">No derivation record to braid yet.</p>
      </div>`;
    }
    const braid = this.braidFor(record);
    return html`
      <div class="panel" data-action="evidence-braid" data-laundering=${braid.laundering}>
        <h3>Evidence braid · ${record.goalTerm}</h3>
        ${braid.strands.length === 0
          ? html`<p class="empty">No evidence lineage recorded for this derivation.</p>`
          : this.renderSvg(record, braid)}
        <div class="summary">
          <span>Steps <strong>${braid.steps.length}</strong></span>
          <span>Unique evidence <strong>${braid.uniqueEvidence}</strong></span>
          <span>Repeated appearances <strong>${braid.repeatedEvidence}</strong></span>
          <span>Dependent steps <strong>${braid.dependentSteps}</strong></span>
        </div>
        ${braid.laundering
          ? html`<p class="muted" data-action="braid-warning">Shared lineage detected — repeated evidence is rendered as one strand, not independent support.</p>`
          : nothing}
        <ul aria-label="Strands">
          ${braid.strands.map(
            (strand) => html`<li data-strand=${strand.id}>
              ${strand.id} · ${strand.stepIndices.length} step${strand.stepIndices.length === 1 ? '' : 's'} ·
              ${strand.shared ? 'shared' : 'independent'}${strand.dependent ? ' · dependent' : ''}
            </li>`
          )}
        </ul>
      </div>`;
  }
}

defineSurface(
  {
    id: 'evidence-braid',
    title: 'Evidence Braid',
    group: 'instrument',
    a11y: { role: 'region' },
    capability: 'reasoning',
    placement: 'panel',
  },
  SEvidenceBraid
);

declare global {
  interface HTMLElementTagNameMap {
    's-evidence-braid': SEvidenceBraid;
  }
}
