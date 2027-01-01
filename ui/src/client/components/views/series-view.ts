import { css, html, svg } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { BaseComponent } from '../../core/base-component';
import { registerViewAdapter } from '../../core/view-adapter';
import type { Budget, SeriesDataset, SeriesDatum, ViewSelection } from '../../core/view-spec';
import { theme } from '../../utils/theme';
import { type ViewOptions, viewOptionsFor } from '../../core/view-options';
import { linePoints } from './series-geometry';

const HEIGHT = 60;

/** Renders a `SeriesDataset` as a full SVG line chart with a legend. */
@customElement('s-series')
export class SeriesView extends BaseComponent {
  static override styles = css`
    :host {
      display: block;
    }
    .chart {
      display: block;
      width: 100%;
      height: 100%;
      min-height: 24px;
    }
    .empty {
      padding: var(--spacing-scale-3);
      color: var(--colors-semantic-text-muted);
      font-size: var(--typography-scale-xs);
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: var(--spacing-scale-3);
      list-style: none;
      margin: var(--spacing-scale-1) 0 0;
      padding: 0;
      font-family: var(--typography-fontFamilies-data);
      font-size: 0.6rem;
      color: var(--colors-semantic-text-secondary);
    }
    .legend li {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      display: inline-block;
    }
    .grid {
      stroke: var(--colors-semantic-border-subtle);
      stroke-width: 0.5;
    }
    .fill {
      opacity: 0.1;
    }
  `;
  @property({ attribute: false }) data: SeriesDataset | null = null;
  @property({ attribute: false }) budget: Budget = 'full';
  @property({ attribute: false }) selection: ViewSelection | null = null;
  @property({ attribute: false }) options: ViewOptions = viewOptionsFor('series');

  override render() {
    const series = this.data?.series ?? [];
    if (series.length === 0)
      return html`<div class="empty">No series yet — chart values appear once the source reports them.</div>`;
    return html`
      <svg class="chart" viewBox="0 0 100 ${HEIGHT}" preserveAspectRatio="none"
        role="img" aria-label="Series chart">
        ${this.options.grid
          ? [0.25, 0.5, 0.75].map(
              (fraction) => svg`<line class="grid" x1="0" y1=${(fraction * HEIGHT).toFixed(2)}
                x2="100" y2=${(fraction * HEIGHT).toFixed(2)} vector-effect="non-scaling-stroke" />`
            )
          : ''}
        ${this.options.fill ? series.map((s) => this.fill(s)) : ''}
        ${series.map((s) => this.line(s))}
      </svg>
      ${
        this.options.legend
          ? html`<ul class="legend">
              ${series.map(
                (s) => html`<li>
                  <span class="dot" style="background:${s.color ?? theme.colors.info}"></span>${s.label}
                </li>`
              )}
            </ul>`
          : ''
      }
    `;
  }

  private fill(s: SeriesDatum) {
    return svg`<polygon class="fill" points="0,${HEIGHT} ${linePoints(s.values, HEIGHT)} 100,${HEIGHT}"
      fill=${s.color ?? theme.colors.info} />`;
  }

  private line(s: SeriesDatum) {
    return svg`<polyline class="line" points=${linePoints(s.values, HEIGHT)} fill="none"
      stroke=${s.color ?? theme.colors.info} vector-effect="non-scaling-stroke" />`;
  }
}

registerViewAdapter({
  shape: 'series',
  tag: 's-series',
  budgets: ['full'],
  interactions: ['select', 'highlight'],
  optionKeys: ['grid', 'fill', 'legend'],
});
