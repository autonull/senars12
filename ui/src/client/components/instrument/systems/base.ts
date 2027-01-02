import type { ImprovementProposal, SystemsAvailability } from '@senars/protocol/index';
import { css, html, nothing, type TemplateResult } from 'lit';
import { send } from '../../../core/index';
import { SurfaceComponent } from '../../../core/surface';
import { panelStyles } from '../../studio/studio-api';
import '../../primitives/empty-state';
import type { SystemsStatusRequestType } from '../../../../shared/systems-status';

export type { SystemsStatusRequestType };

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

export const availabilityEmpty = (availability: SystemsAvailability, heading: string) =>
  availability.available
    ? nothing
    : html`<s-empty-state
        icon="tool"
        heading=${heading}
        description=${availability.reason ?? 'This subsystem is not available on the active runtime.'}
      ></s-empty-state>`;

export const timeText = (value: number | null): string =>
  value === null ? '—' : new Date(value).toLocaleString();

export abstract class SystemsPanelBase extends SurfaceComponent {
  static override styles = systemsStyles;

  protected abstract requestType: SystemsStatusRequestType;
  protected abstract heading: string;

  override connectedCallback(): void {
    super.connectedCallback();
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

  protected renderUnavailable(availability: SystemsAvailability, heading: string): TemplateResult {
    return html`${this.renderHead('unavailable')}${availabilityEmpty(availability, heading)}`;
  }

  protected renderPending(name: string): TemplateResult {
    return html`<s-empty-state
      icon="tool"
      heading=${`No ${name} snapshot yet`}
      description="Refresh to inspect the current read-only runtime state."
    ></s-empty-state>`;
  }
}

export const renderProposal = (proposal: ImprovementProposal, prefix: string): TemplateResult => html`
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
