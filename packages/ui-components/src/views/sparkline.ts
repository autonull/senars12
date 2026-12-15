import { css, html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';

@customElement('sg-sparkline')
export class Sparkline extends LitElement {
  static override styles = css`
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .sparkline {
      @apply block;
    }
    .sparkline-container {
      @apply relative inline-flex items-end gap-0.5;
    }
    .sparkline-value {
      @apply text-sm font-mono font-medium;
    }
    .sparkline-label {
      @apply text-xs text-gray-500 dark:text-gray-400;
    }
    .sparkline-trend {
      @apply flex items-center gap-1;
    }
    .trend-up {
      @apply text-green-600 dark:text-green-400;
    }
    .trend-down {
      @apply text-red-600 dark:text-red-400;
    }
  `;

  @property({ type: Array }) data: number[] = [];
  @property({ type: Number }) width = 100;
  @property({ type: Number }) height = 30;
  @property({ type: String }) color = 'rgb(59, 130, 246)';
  @property({ type: Boolean }) fill = true;
  @property({ type: String }) value = '';
  @property({ type: String }) label = '';
  @property({ type: Number }) trend = 0;

  private getMinMax(): { min: number; max: number; range: number } | null {
    if (this.data.length === 0) return null;
    const max = Math.max(...this.data);
    const min = Math.min(...this.data);
    const range = max - min || 1;
    return { min, max, range };
  }

  private getPath(min: number, range: number): string {
    if (this.data.length < 2) return '';

    return this.data
      .map((val, i) => {
        const x = (i / (this.data.length - 1)) * this.width;
        const y = this.height - ((val - min) / range) * this.height;
        return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
      })
      .join(' ');
  }

  private getFillPath(min: number, range: number): string {
    if (this.data.length < 2) return '';

    const points = this.data.map((val, i) => {
      const x = (i / (this.data.length - 1)) * this.width;
      const y = this.height - ((val - min) / range) * this.height;
      return { x, y };
    });

    if (points.length === 0) return '';

    const firstPoint = points[0]!;
    const lastPoint = points[points.length - 1]!;

    let path = `M ${firstPoint.x} ${this.height}`;
    points.forEach((p) => {
      path += ` L ${p.x} ${p.y}`;
    });
    path += ` L ${lastPoint.x} ${this.height} Z`;

    return path;
  }

  override render() {
    const mm = this.getMinMax();
    if (!mm) {
      return html`
        <div class="sparkline-container">
          <svg class="sparkline" width=${this.width} height=${this.height} viewBox="0 0 ${this.width} ${this.height}"></svg>
          <div class="flex flex-col">
            ${this.value ? html`<span class="sparkline-value">${this.value}</span>` : ''}
            ${this.label ? html`<span class="sparkline-label">${this.label}</span>` : ''}
          </div>
        </div>
      `;
    }

    const { min, range } = mm;
    const path = this.getPath(min, range);
    const fillPath = this.getFillPath(min, range);
    const lastX = this.data.length > 1 ? this.width : this.width / 2;
    const lastVal = this.data[this.data.length - 1] ?? 0;
    const lastY = this.height - ((lastVal - min) / range) * this.height;

    return html`
      <div class="sparkline-container">
        <svg class="sparkline" width=${this.width} height=${this.height} viewBox="0 0 ${this.width} ${this.height}">
          ${
            this.fill
              ? html`<path d=${fillPath} fill=${this.color} fill-opacity="0.1" stroke="none"/>`
              : ''
          }
          <path d=${path} stroke=${this.color} stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
          ${
            this.data.length > 0
              ? html`
                <circle
                  cx=${lastX}
                  cy=${lastY}
                  r="3"
                  fill=${this.color}
                />
              `
              : ''
          }
        </svg>
        <div class="flex flex-col">
          ${this.value ? html`<span class="sparkline-value">${this.value}</span>` : ''}
          ${this.label ? html`<span class="sparkline-label">${this.label}</span>` : ''}
        </div>
        ${
          this.trend !== 0
            ? html`
              <div class="sparkline-trend ${this.trend > 0 ? 'trend-up' : 'trend-down'}">
                <sg-icon name=${this.trend > 0 ? 'chevronUp' : 'chevronDown'} size="xs"></sg-icon>
                <span class="text-xs font-medium">${Math.abs(this.trend)}%</span>
              </div>
            `
            : ''
        }
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-sparkline': Sparkline;
  }
}
