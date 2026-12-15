import { css, html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';

@customElement('sg-divider')
export class Divider extends LitElement {
  static override styles = css`
    :host {
      display: block;
    }
    .divider {
      @apply border-t border-gray-200 dark:border-gray-700;
    }
    .divider.vertical {
      @apply border-t-0 border-l h-12 w-px my-0 mx-2;
    }
    .divider.dashed {
      @apply border-dashed;
    }
    .divider.dotted {
      @apply border-dotted;
    }
    .divider.thick {
      @apply border-t-2;
    }
    .with-label {
      @apply flex items-center gap-4;
    }
    .with-label .label {
      @apply px-3 text-sm font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap;
    }
    .with-label::before,
    .with-label::after {
      content: '';
      @apply flex-1 border-t border-gray-200 dark:border-gray-700;
    }
    .with-label.vertical {
      @apply flex-col h-12 w-px;
    }
    .with-label.vertical::before,
    .with-label.vertical::after {
      @apply border-t-0 border-l flex-1;
    }
  `;

  @property({ type: String }) orientation: 'horizontal' | 'vertical' = 'horizontal';
  @property({ type: String }) variant: 'solid' | 'dashed' | 'dotted' = 'solid';
  @property({ type: Boolean }) thick = false;
  @property({ type: String }) label = '';

  override render() {
    const isVertical = this.orientation === 'vertical';
    const hasLabel = !!this.label;
    const classes = {
      divider: true,
      vertical: isVertical,
      dashed: this.variant === 'dashed',
      dotted: this.variant === 'dotted',
      thick: this.thick,
      'with-label': hasLabel,
    };

    if (hasLabel) {
      return html`
        <div class=${classMap(classes)} role="separator" aria-orientation=${this.orientation}>
          ${!isVertical ? html`<span class="label">${this.label}</span>` : ''}
        </div>
      `;
    }

    return html`<hr class=${classMap(classes)} role="separator" aria-orientation=${this.orientation} />`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-divider': Divider;
  }
}
