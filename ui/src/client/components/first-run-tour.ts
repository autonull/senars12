import { css, html, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { Announcer } from '../core/announcer';
import { BaseComponent } from '../core/base-component';
import { $demoMode } from '../core/store';
import { advanceTour, dismissTour, TOUR_INITIAL, TOUR_STEPS, type TourState } from '../core/tour';

const STORAGE_KEY = 'senars:tour:done';

const tourDone = (): boolean => {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch (error) {
    console.warn('[tour] localStorage unavailable', error);
    return false;
  }
};

const markTourDone = (): void => {
  try {
    localStorage.setItem(STORAGE_KEY, '1');
  } catch (error) {
    console.warn('[tour] localStorage unavailable', error);
  }
};

/** Contextual 3-step tour shown after the labeled offline demo starts. */
@customElement('s-first-run-tour')
export class FirstRunTour extends BaseComponent {
  static override styles = css`
    :host {
      position: absolute; right: var(--spacing-scale-4); bottom: var(--spacing-scale-4);
      z-index: 6; max-width: 300px; display: block;
    }
    :host([hidden]) { display: none; }
    .card {
      padding: var(--spacing-scale-3) var(--spacing-scale-4);
      border: 1px solid var(--colors-semantic-border-default);
      border-radius: var(--borderRadius-component-panel);
      background: var(--colors-semantic-bg-panel-solid);
      box-shadow: var(--shadows-panel);
      color: var(--colors-semantic-text-primary);
      font-family: var(--typography-fontFamilies-ui);
      font-size: var(--typography-scale-sm);
    }
    .eyebrow {
      font-size: var(--typography-scale-xs); text-transform: uppercase;
      letter-spacing: 0.06em; color: var(--colors-semantic-text-muted);
    }
    h3 { margin: var(--spacing-scale-1) 0; font-size: var(--typography-scale-base); }
    p { margin: 0 0 var(--spacing-scale-3); color: var(--colors-semantic-text-secondary); line-height: 1.4; }
    .actions { display: flex; justify-content: flex-end; gap: var(--spacing-scale-2); }
    button {
      min-height: 28px; padding: 0 var(--spacing-scale-3);
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: var(--borderRadius-component-button);
      background: transparent; color: var(--colors-semantic-text-secondary);
      font: inherit; font-size: var(--typography-scale-xs); cursor: pointer;
    }
    button.primary {
      color: var(--colors-semantic-accent-primary);
      border-color: var(--colors-semantic-accent-primary);
      background: var(--colors-semantic-accent-primary-subtle);
    }
    button:focus-visible { outline: 2px solid var(--colors-semantic-border-focus); outline-offset: 2px; }
    @media (max-width: 640px) {
      :host { right: var(--spacing-scale-2); bottom: var(--spacing-scale-2); max-width: calc(100vw - 2 * var(--spacing-scale-2)); }
    }
  `;

  @state() private state: TourState = dismissTour();

  override connectedCallback(): void {
    super.connectedCallback();
    this.watchWith($demoMode, (demo) => {
      if (demo && !tourDone()) {
        this.state = TOUR_INITIAL;
        Announcer.getInstance().announce('First-run tour: ask a question');
      } else if (!demo) {
        this.state = dismissTour();
      }
    });
  }

  private finish(): void {
    this.state = dismissTour();
    markTourDone();
  }

  protected override render(): TemplateResult {
    if (!this.state.active) return html``;
    const step = TOUR_STEPS[this.state.index];
    if (!step) return html``;
    const last = this.state.index === TOUR_STEPS.length - 1;
    return html`
      <div class="card" role="region" aria-label="First-run tour" aria-live="polite">
        <div class="eyebrow">Step ${this.state.index + 1} of ${TOUR_STEPS.length}</div>
        <h3>${step.title}</h3>
        <p>${step.detail}</p>
        <div class="actions">
          <button data-action="tour-skip" @click=${() => this.finish()}>Skip</button>
          <button class="primary" data-action="tour-next"
            @click=${() => {
              this.state = last ? dismissTour() : advanceTour(this.state);
              if (last) markTourDone();
            }}>${last ? 'Done' : 'Next'}</button>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    's-first-run-tour': FirstRunTour;
  }
}
