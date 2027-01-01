/**
 * Drives & calibration inspector — shows observed drive urgency and the honest
 * calibration stamp. No calibration record means "uncalibrated", never a
 * fabricated score.
 */
import { css, html, nothing, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { $calibration, $drives, type CalibrationReading, type DriveReading } from '../../core/drives';
import { defineSurface, SurfaceComponent } from '../../core/surface';

@customElement('s-drive-inspector')
export class SDriveInspector extends SurfaceComponent {
  static override styles = css`
    :host { display: block; font-family: var(--typography-fontFamilies-data); font-size: var(--typography-scale-sm); }
    .panel { display: flex; flex-direction: column; gap: var(--spacing-scale-3); padding: var(--spacing-scale-3); }
    h3 {
      margin: 0; font-size: var(--typography-scale-xs); text-transform: uppercase;
      letter-spacing: 0.04em; color: var(--colors-semantic-text-secondary);
    }
    .empty { color: var(--colors-semantic-text-muted); font-size: var(--typography-scale-xs); }
    .drive {
      display: grid; grid-template-columns: minmax(120px, 1fr) minmax(80px, 1fr) 48px;
      gap: var(--spacing-scale-2);
      align-items: center; padding: var(--spacing-scale-1) 0;
    }
    .drive-name { color: var(--colors-semantic-text-primary); overflow-wrap: anywhere; }
    .drive-meter {
      height: 6px; border-radius: var(--borderRadius-scale-full);
      background: var(--colors-semantic-border-subtle); overflow: hidden;
    }
    .drive-fill {
      height: 100%; background: var(--colors-cognitiveLens-belief-primary);
      border-radius: inherit;
    }
    .drive-value { font-variant-numeric: tabular-nums; color: var(--colors-semantic-text-secondary); text-align: right; }
    .calibration {
      display: flex; flex-direction: column; gap: var(--spacing-scale-1);
      padding-top: var(--spacing-scale-2); border-top: 1px solid var(--colors-semantic-border-subtle);
    }
    .calibration.uncalibrated { color: var(--colors-epistemic-unknown-primary); }
    .digest { color: var(--colors-semantic-text-muted); font-size: var(--typography-scale-xs); overflow-wrap: anywhere; }
  `;

  @state() private drives: readonly DriveReading[] = [];
  @state() private calibration: CalibrationReading | null = null;

  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($drives);
    this.watch($calibration);
  }

  protected override renderBody(): TemplateResult {
    const drives = $drives.get();
    const calibration = $calibration.get();
    return html`
      <div class="panel" data-action="drive-inspector">
        <section aria-label="Drives">
          <h3>Drives</h3>
          ${drives.length === 0
            ? html`<p class="empty" data-action="drives-empty">No drive telemetry observed yet.</p>`
            : drives.map(
                (drive) => html`<div class="drive" data-drive=${drive.id}>
                  <span class="drive-name">${drive.id}</span>
                  <div
                    class="drive-meter"
                    role="progressbar"
                    aria-label=${`${drive.id} urgency`}
                    aria-valuemin="0"
                    aria-valuemax="1"
                    aria-valuenow=${drive.urgency.toFixed(2)}
                  >
                    <div class="drive-fill" style="width:${Math.round(drive.urgency * 100)}%"></div>
                  </div>
                  <span class="drive-value">${drive.urgency.toFixed(2)}</span>
                </div>`
              )}
        </section>
        <section class="calibration ${calibration ? '' : 'uncalibrated'}" aria-label="Calibration">
          <h3>Calibration</h3>
          ${calibration
            ? html`<span data-action="calibration-state">Calibrated · ${calibration.version}</span>
                ${calibration.digest
                  ? html`<span class="digest">digest ${calibration.digest}</span>`
                  : nothing}
                ${calibration.encoderDigest
                  ? html`<span class="digest">encoder ${calibration.encoderDigest}</span>`
                  : nothing}
                ${calibration.modelDigest
                  ? html`<span class="digest">model ${calibration.modelDigest}</span>`
                  : nothing}`
            : html`<span data-action="calibration-state">◌ Uncalibrated — no calibration record observed.</span>
                <span class="digest">Reported values are uncalibrated; no score is fabricated.</span>`}
        </section>
      </div>
    `;
  }
}

defineSurface(
  {
    id: 'drive-inspector',
    title: 'Drives & Calibration',
    group: 'instrument',
    a11y: { role: 'region' },
    capability: 'reasoning',
    placement: 'panel',
  },
  SDriveInspector
);

declare global {
  interface HTMLElementTagNameMap {
    's-drive-inspector': SDriveInspector;
  }
}
