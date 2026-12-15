import { css, html, LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';

interface SeriesData {
  label: string;
  data: number[];
  color?: string;
}

type ChartType = 'line' | 'bar';

@customElement('sg-series-view')
export class SeriesView extends LitElement {
  static override styles = css`
    :host {
      display: block;
      height: 100%;
    }
    .series-view {
      @apply h-full w-full;
    }
    .chart-container {
      @apply h-full w-full;
    }
    canvas {
      @apply h-full w-full;
    }
  `;

  @property({ type: Array }) series: SeriesData[] = [];
  @property({ type: Array }) labels: string[] = [];
  @property({ type: String }) type: ChartType = 'line';
  @property({ type: Boolean }) stacked = false;
  @property({ type: Boolean }) showLegend = true;
  @property({ type: Boolean }) showGrid = true;
  @property({ type: Number }) height = 300;
  @state() private _chart: unknown = null;

  private async initChart() {
    if (this._chart) {
      (this._chart as { destroy: () => void }).destroy();
    }

    const { Chart, registerables } = await import('chart.js');
    Chart.register(...registerables);

    const canvas = this.shadowRoot?.querySelector('canvas') as HTMLCanvasElement;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const colors = [
      'rgb(59, 130, 246)',
      'rgb(22, 163, 74)',
      'rgb(249, 115, 22)',
      'rgb(236, 72, 153)',
      'rgb(139, 92, 246)',
      'rgb(234, 179, 8)',
      'rgb(20, 184, 166)',
      'rgb(244, 63, 94)',
    ];

    const datasets = this.series.map((s, i) => ({
      label: s.label,
      data: s.data,
      borderColor: s.color || colors[i % colors.length],
      backgroundColor: s.color ? `${s.color}33` : `${colors[i % colors.length]}33`,
      fill: this.type === 'line',
      tension: 0.3,
      pointRadius: 3,
      pointHoverRadius: 5,
    }));

    this._chart = new Chart(ctx, {
      type: this.type,
      data: {
        labels: this.labels,
        datasets,
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          mode: 'index',
          intersect: false,
        },
        plugins: {
          legend: {
            display: this.showLegend,
            position: 'top',
            labels: {
              usePointStyle: true,
              padding: 20,
            },
          },
          tooltip: {
            enabled: true,
          },
        },
        scales: {
          x: {
            display: true,
            grid: {
              display: this.showGrid,
            },
          },
          y: {
            display: true,
            grid: {
              display: this.showGrid,
            },
            beginAtZero: true,
          },
        },
      },
    });
  }

  override connectedCallback() {
    super.connectedCallback();
    this.initChart();
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    if (this._chart) {
      (this._chart as { destroy: () => void }).destroy();
      this._chart = null;
    }
  }

  override willUpdate(changed: Map<string, unknown>) {
    if (
      changed.has('series') ||
      changed.has('labels') ||
      changed.has('type') ||
      changed.has('stacked')
    ) {
      this.initChart();
    }
  }

  override render() {
    return html`
      <div class="series-view">
        <div class="chart-container">
          <canvas></canvas>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sg-series-view': SeriesView;
  }
}
