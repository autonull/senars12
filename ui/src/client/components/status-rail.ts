/**
 * Status rail (TODO34 P1) — the mission-control top strip over live atoms:
 * connection, reasoning cycles, AIKR budget pressure, live contradictions.
 * Every value is computed from its atom; when a budget source has not
 * reported, the rail says so (◌ unknown) instead of inventing a gauge.
 * Glyphs come from the glyph registry and always carry a text label.
 */
import { css, html, nothing, type TemplateResult } from 'lit';
import { customElement } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import {
  $agentBudget,
  $cognitiveMetrics,
  $connectionState,
  $cycleCount,
  $cycleState,
  $knowledgeContradictions,
  $memoryBudget,
} from '../core/store';
import { glyphText } from '../utils/glyph-registry';

const hueVar = (token: string): string => `var(--${token.replace(/\./g, '-')})`;

const CONNECTION_LABEL: Record<string, string> = {
  connected: 'Connected',
  connecting: 'Connecting',
  reconnecting: 'Reconnecting',
  disconnected: 'Disconnected',
  standalone: 'Standalone',
};

@customElement('s-status-rail')
export class StatusRail extends BaseComponent {
  static override styles = css`
    :host {
      display: flex; align-items: center; gap: var(--spacing-scale-2);
      padding: 0 var(--spacing-scale-3); min-height: 100%;
      background: var(--colors-semantic-bg-panel);
      border-bottom: 1px solid var(--colors-semantic-border-subtle);
      font-variant-numeric: var(--typography-numericFeatures);
      overflow: hidden; white-space: nowrap;
    }
    .badge {
      display: inline-flex; align-items: center; gap: var(--spacing-scale-1);
      font-size: var(--typography-scale-xs); color: var(--colors-semantic-text-secondary);
    }
    .badge .glyph { font-size: var(--typography-scale-sm); line-height: 1; }
    .dot { width: 8px; height: 8px; border-radius: var(--borderRadius-scale-full); flex: none; }
    .dot.connected { background: var(--colors-semantic-status-connected); }
    .dot.connecting { background: var(--colors-semantic-status-connecting); }
    .dot.reconnecting { background: var(--colors-semantic-status-reconnecting); }
    .dot.disconnected { background: var(--colors-semantic-status-disconnected); }
    .dot.standalone { background: var(--colors-epistemic-unknown-primary); }
    .bar {
      width: 72px; height: 6px; border-radius: var(--borderRadius-scale-full);
      background: var(--colors-semantic-bg-panel-hover); overflow: hidden; flex: none;
    }
    .bar > i { display: block; height: 100%; background: var(--colors-primitive-warning); }
    .hot { color: var(--colors-cognitiveLens-contradiction-primary); font-weight: var(--typography-fontWeights-semibold); }
    .unknown { color: var(--colors-epistemic-unknown-primary); }
    .sep { width: 1px; height: 14px; background: var(--colors-semantic-border-subtle); flex: none; }
  `;

  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($connectionState);
    this.watch($cycleCount);
    this.watch($cycleState);
    this.watch($cognitiveMetrics);
    this.watch($knowledgeContradictions);
    this.watch($agentBudget);
    this.watch($memoryBudget);
  }

  private budget(): TemplateResult {
    const glyph = html`<span class="glyph" style="color:${hueVar('colors.primitive.warning')}" aria-hidden="true">${glyphText('budget')}</span>`;
    const agent = $agentBudget.get();
    if (agent) {
      const pct = Math.round(Math.min(1, Math.max(0, agent.budget.pressure)) * 100);
      return html`<span class="badge" title="Agent run budget: ${agent.budget.usedSteps}/${agent.budget.maxSteps} steps, ${agent.budget.usedTokens}/${agent.budget.maxTokens} tokens">
        ${glyph}<span>Budget</span>
        <span class="bar" role="progressbar" aria-label="Budget pressure" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${pct}><i style="width:${pct}%;background:${pct > 80 ? 'var(--colors-primitive-error)' : 'var(--colors-primitive-warning)'}"></i></span>
        <span>${pct}%</span></span>`;
    }
    const memory = $memoryBudget.get();
    if (memory.maxChars) {
      const pct = Math.round(Math.min(1, (memory.usedChars ?? 0) / memory.maxChars) * 100);
      return html`<span class="badge" title="Memory context: ${memory.usedChars ?? 0}/${memory.maxChars} chars${memory.overflow ? ' (overflow)' : ''}">
        ${glyph}<span>Context</span>
        <span class="bar" role="progressbar" aria-label="Memory budget" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${pct}><i style="width:${pct}%;background:${memory.overflow ? 'var(--colors-primitive-error)' : 'var(--colors-primitive-warning)'}"></i></span>
        <span>${pct}%</span></span>`;
    }
    return html`<span class="badge unknown" title="No budget source has reported yet">
      <span class="glyph" aria-hidden="true">${glyphText('unknown')}</span><span>Budget unknown</span></span>`;
  }

  protected override render(): TemplateResult {
    const connection = $connectionState.get();
    const contradictions =
      $cognitiveMetrics.get()?.contradictionCount ?? $knowledgeContradictions.get().length;
    return html`
      <span class="badge" title="Kernel connection: ${CONNECTION_LABEL[connection] ?? connection}">
        <span class="dot ${connection}"></span><span>${CONNECTION_LABEL[connection] ?? connection}</span>
      </span>
      <span class="sep" aria-hidden="true"></span>
      <span class="badge" title="Reasoning cycles (${$cycleState.get()})">
        <span class="glyph" style="color:${hueVar('colors.surfaceKind.notebook.primary')}" aria-hidden="true">${glyphText('cycles')}</span>
        <span>Cycles</span><span>${$cycleCount.get()}</span>
      </span>
      <span class="sep" aria-hidden="true"></span>
      ${this.budget()}
      <span class="sep" aria-hidden="true"></span>
      <span class="badge ${contradictions > 0 ? 'hot' : ''}" title="Live contradictions in scope">
        <span class="glyph" style="color:${hueVar('colors.cognitiveLens.contradiction.primary')}" aria-hidden="true">${glyphText('contradiction')}</span>
        <span>Contradictions</span><span>${contradictions}</span>
      </span>
      ${nothing}
    `;
  }
}
