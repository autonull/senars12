/**
 * Arcade workbench — deterministic seeded episodes over the shared game
 * registry with board frames, scorecard and reasoner-only cognitive
 * explanations (NAL veto justifications, proposals, schema advisories).
 */
import type {
  ArcadeArmId,
  ArcadeEpisode,
  ArcadeResultFrame,
} from '@senars/protocol/index';
import { css, html, nothing, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import {
  $arcadeCatalog,
  $arcadeHistory,
  $arcadeResult,
  eventBus,
  generateId,
  send,
} from '../../core/index';
import { defineSurface, SurfaceComponent } from '../../core/surface';
import { panelStyles } from '../studio/studio-api';
import '../primitives/empty-state';

const numberOrUndefined = (text: string): number | undefined => {
  const trimmed = text.trim();
  if (!trimmed) return undefined;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : undefined;
};

const frameFor = (episode: ArcadeEpisode | undefined, index: number) => {
  if (!episode || episode.frames.length === 0) return undefined;
  const safe = Math.max(0, Math.min(index, episode.frames.length - 1));
  return episode.frames[safe];
};

@customElement('s-arcade-workbench')
export class SArcadeWorkbench extends SurfaceComponent {
  static override styles = [
    panelStyles,
    css`
      .controls { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: var(--spacing-scale-2); }
      label { display: flex; flex-direction: column; gap: 2px; font-size: var(--typography-scale-xs); color: var(--colors-semantic-text-secondary); }
      .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: var(--spacing-scale-2); }
      .card { border: 1px solid var(--colors-semantic-border-subtle); border-radius: var(--borderRadius-component-panel); padding: var(--spacing-scale-2); display: flex; flex-direction: column; gap: 2px; }
      .card strong { font-size: var(--typography-scale-sm); }
      .pill { align-self: flex-start; font-size: var(--typography-scale-xs); padding: 1px 6px; border-radius: 999px; border: 1px solid var(--colors-semantic-border-subtle); }
      .pill.on, .pill.ok, .pill.good { color: var(--colors-epistemic-verified-primary); }
      .pill.off, .pill.bad { color: var(--colors-epistemic-unknown-primary); }
      .pill.warn { color: var(--colors-primitive-accent-amber); }
      .episodes { display: flex; gap: var(--spacing-scale-1); flex-wrap: wrap; }
      .episode { font-size: var(--typography-scale-xs); }
      .episode[aria-pressed='true'] { border-color: var(--colors-semantic-accent-primary); color: var(--colors-semantic-accent-primary); }
      .board { margin: 0; padding: var(--spacing-scale-2); border: 1px solid var(--colors-semantic-border-subtle); border-radius: var(--borderRadius-component-panel); background: var(--colors-semantic-bg-panel); font-family: var(--typography-fontFamilies-mono); font-size: var(--typography-scale-xs); white-space: pre; overflow: auto; min-height: 4rem; }
      .scrubber { display: flex; align-items: center; gap: var(--spacing-scale-2); flex-wrap: wrap; }
      .scrubber input[type='range'] { flex: 1; min-width: 120px; }
      .scroll { overflow: auto; max-height: 240px; }
      .list { display: flex; flex-direction: column; gap: var(--spacing-scale-1); }
      .row-card { border: 1px solid var(--colors-semantic-border-subtle); border-radius: var(--borderRadius-component-panel); padding: var(--spacing-scale-2); display: flex; flex-direction: column; gap: 2px; }
      section { display: flex; flex-direction: column; gap: var(--spacing-scale-2); }
      h4 { margin: 0; font-size: var(--typography-scale-sm); }
      .history-item { display: flex; gap: var(--spacing-scale-2); align-items: center; padding: 2px 0; border-bottom: 1px solid var(--colors-semantic-border-subtle); font-size: var(--typography-scale-xs); }
      .history-item span:first-child { flex: 1; overflow-wrap: anywhere; }
    `,
  ];

  @state() private game = 'snake';
  @state() private arm: ArcadeArmId = 'random';
  @state() private seed = '7';
  @state() private episodes = '1';
  @state() private maxSteps = '150';
  @state() private pendingId = '';
  @state() private notice = '';
  @state() private selectedEpisode = 0;
  @state() private frameIndex = 0;

  private stopSelect?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($arcadeCatalog);
    this.watch($arcadeHistory);
    this.watchWith($arcadeResult, (result) => {
      if (result?.id && result.id === this.pendingId) this.pendingId = '';
      if (result) this.selectDefaultFrame(result);
    });
    this.stopSelect = eventBus.on('arcade:select', ({ game, arm }) => {
      if (game) this.game = game;
      if (arm) this.arm = arm as ArcadeArmId;
      this.notice = '';
    });
    send({ type: 'arcade.catalog' });
  }

  override disconnectedCallback(): void {
    this.stopSelect?.();
    this.stopSelect = undefined;
    super.disconnectedCallback();
  }

  protected override surfaceApi() {
    return {
      game: () => this.game,
      arm: () => this.arm,
      seed: () => this.seed,
      episodes: () => this.episodes,
      catalog: () => $arcadeCatalog.get(),
      result: () => $arcadeResult.get(),
      selectEpisode: (index: number) => this.selectEpisode(index),
      selectFrame: (index: number) => this.selectFrame(index),
      run: () => this.run(),
    };
  }

  private selectDefaultFrame(result: ArcadeResultFrame): void {
    this.selectedEpisode = 0;
    const episode = result.episodes[0];
    this.frameIndex = episode ? Math.max(0, episode.frames.length - 1) : 0;
  }

  private selectEpisode(index: number): void {
    const result = $arcadeResult.get();
    const episode = result?.episodes[index];
    if (!episode) return;
    this.selectedEpisode = index;
    this.frameIndex = Math.max(0, episode.frames.length - 1);
  }

  private selectFrame(index: number): void {
    const result = $arcadeResult.get();
    const episode = result?.episodes[this.selectedEpisode];
    if (!episode) return;
    this.frameIndex = Math.max(0, Math.min(index, episode.frames.length - 1));
  }

  private showResult(result: ArcadeResultFrame): void {
    $arcadeResult.set(result);
    this.selectDefaultFrame(result);
  }

  private armAvailable(): boolean {
    return $arcadeCatalog.get().arms.find((entry) => entry.id === this.arm)?.available === true;
  }

  private run(): void {
    if (this.pendingId || !this.game || !this.armAvailable()) return;
    const id = generateId('arcade');
    this.pendingId = id;
    this.notice = '';
    const seed = numberOrUndefined(this.seed);
    const episodes = numberOrUndefined(this.episodes);
    const maxSteps = numberOrUndefined(this.maxSteps);
    send({
      type: 'arcade.run',
      id,
      game: this.game,
      arm: this.arm,
      ...(seed !== undefined ? { seed } : {}),
      ...(episodes !== undefined ? { episodes } : {}),
      ...(maxSteps !== undefined ? { maxSteps } : {}),
    });
  }

  private renderControls(): TemplateResult {
    const { games, arms } = $arcadeCatalog.get();
    const selectedGame = games.find((entry) => entry.name === this.game);
    const selectedArm = arms.find((entry) => entry.id === this.arm);
    return html`
      <section aria-label="Arcade configuration">
        <div class="controls">
          <label>Game
            <select data-action="arcade-game" .value=${this.game}
              @change=${(event: Event) => (this.game = (event.target as HTMLSelectElement).value)}>
              ${games.map(
                (entry) => html`<option value=${entry.name} ?selected=${entry.name === this.game}>
                  ${entry.name}${entry.heuristic ? ' · heuristic' : ''}
                </option>`
              )}
            </select>
          </label>
          <label>Arm
            <select data-action="arcade-arm" .value=${this.arm}
              @change=${(event: Event) => (this.arm = (event.target as HTMLSelectElement).value as ArcadeArmId)}>
              ${arms.map(
                (entry) => html`<option value=${entry.id} ?selected=${entry.id === this.arm} ?disabled=${!entry.available}>
                  ${entry.label}${entry.available ? '' : ' — unavailable'}
                </option>`
              )}
            </select>
          </label>
          <label>Seed
            <input data-action="arcade-seed" type="number" min="0" .value=${this.seed}
              @input=${(event: Event) => (this.seed = (event.target as HTMLInputElement).value)} />
          </label>
          <label>Episodes
            <input data-action="arcade-episodes" type="number" min="1" max="5" .value=${this.episodes}
              @input=${(event: Event) => (this.episodes = (event.target as HTMLInputElement).value)} />
          </label>
          <label>Max steps
            <input data-action="arcade-max-steps" type="number" min="1" max="300" .value=${this.maxSteps}
              @input=${(event: Event) => (this.maxSteps = (event.target as HTMLInputElement).value)} />
          </label>
        </div>
        <div class="row">
          <button class="btn" data-action="arcade-run" ?disabled=${Boolean(this.pendingId) || !this.game || !this.armAvailable()}
            @click=${() => this.run()}>
            ${this.pendingId ? 'Running…' : 'Run episode'}
          </button>
          <button class="btn" data-action="arcade-refresh" @click=${() => send({ type: 'arcade.catalog' })}>Refresh catalog</button>
          ${selectedArm && !selectedArm.available
            ? html`<span class="muted" data-action="arcade-arm-reason">${selectedArm.reason ?? 'Arm unavailable.'}</span>`
            : nothing}
        </div>
        ${selectedGame
          ? html`<span class="muted" data-action="arcade-game-description">${selectedGame.description}</span>
              <span class="muted" data-action="arcade-action-legend">${selectedGame.actionLegend}</span>`
          : html`<s-empty-state icon="tool" heading="No games in the catalog" description="Refresh the arcade catalog to list deterministic games."></s-empty-state>`}
      </section>`;
  }

  private renderScorecard(result: ArcadeResultFrame): TemplateResult {
    const score = result.scorecard;
    if (!score || result.episodes.length === 0) return html``;
    const card = (label: string, value: string, action: string) => html`
      <div class="card" data-action=${action}>
        <span class="muted">${label}</span>
        <strong>${value}</strong>
      </div>`;
    return html`
      <section aria-label="Scorecard">
        <h4>Scorecard</h4>
        <div class="cards">
          ${card('Episodes', String(score.episodes), 'arcade-score-episodes')}
          ${card('Mean reward', score.meanReward.toFixed(3), 'arcade-score-mean')}
          ${card('Total reward', score.totalReward.toFixed(3), 'arcade-score-total')}
          ${card('Std dev', score.stdReward.toFixed(3), 'arcade-score-std')}
          ${card('Mean steps', score.meanSteps.toFixed(1), 'arcade-score-steps')}
          ${card('Success rate', `${Math.round(score.successRate * 100)}%`, 'arcade-score-success')}
        </div>
        <span class="muted">termination: ${Object.entries(score.terminationReasons)
          .map(([reason, count]) => `${reason} ×${count}`)
          .join(' · ') || '—'}</span>
      </section>`;
  }

  private renderEpisode(result: ArcadeResultFrame): TemplateResult {
    const episode = result.episodes[this.selectedEpisode];
    if (!episode) return html``;
    const frame = frameFor(episode, this.frameIndex);
    return html`
      <section aria-label="Episode board">
        <div class="row">
          <h4>Board</h4>
          <div class="episodes" role="group" aria-label="Episodes">
            ${result.episodes.map(
              (item) => html`<button class="btn episode" data-action="arcade-episode" data-episode=${item.index}
                aria-pressed=${item.index === this.selectedEpisode ? 'true' : 'false'}
                @click=${() => this.selectEpisode(item.index)}>
                ep ${item.index + 1} · seed ${item.seed} · ${item.totalReward.toFixed(2)}
              </button>`
            )}
          </div>
        </div>
        <div class="scrubber">
          <button class="btn" data-action="arcade-prev-frame" ?disabled=${this.frameIndex <= 0}
            @click=${() => this.selectFrame(this.frameIndex - 1)}>Prev</button>
          <input aria-label="Frame" data-action="arcade-frame" type="range"
            min="0" max=${Math.max(0, episode.frames.length - 1)} .value=${String(this.frameIndex)}
            @input=${(event: Event) => this.selectFrame(Number((event.target as HTMLInputElement).value))} />
          <button class="btn" data-action="arcade-next-frame" ?disabled=${this.frameIndex >= episode.frames.length - 1}
            @click=${() => this.selectFrame(this.frameIndex + 1)}>Next</button>
          <span class="muted" data-action="arcade-frame-meta">
            step ${frame?.step ?? 0}/${episode.steps} · action ${frame?.action || '—'} · reward ${(frame?.reward ?? 0).toFixed(3)} · terminal ${frame?.terminal ? 'yes' : 'no'}
          </span>
        </div>
        <pre class="board" data-action="arcade-board" aria-label="Game board">${frame?.board ?? ''}</pre>
        <span class="muted" data-action="arcade-episode-meta">
          seed ${episode.seed} · ${episode.steps} step(s) · total reward ${episode.totalReward.toFixed(3)} · ${episode.reason}
        </span>
      </section>`;
  }

  private renderCognitive(result: ArcadeResultFrame): TemplateResult {
    const cognitive = result.cognitive;
    if (!cognitive) return html``;
    return html`
      <section aria-label="Cognitive explanation">
        <div class="row">
          <h4>Cognitive explanation</h4>
          <span class="pill on" data-action="arcade-reasoner-only">reasoner-only</span>
        </div>
        <div class="cards">
          <div class="card" data-action="arcade-veto-total">
            <span class="muted">NAL vetoes</span><strong>${cognitive.vetoStats.totalVetos}</strong>
          </div>
          <div class="card" data-action="arcade-veto-rate">
            <span class="muted">Veto rate</span><strong>${cognitive.vetoStats.vetoRate.toFixed(3)}</strong>
          </div>
        </div>
        <h4>Veto justifications</h4>
        ${cognitive.vetoJustifications.length === 0
          ? html`<span class="muted">No NAL veto justification recorded for this run.</span>`
          : html`<div class="scroll list">
              ${cognitive.vetoJustifications.map(
                (record) => html`<div class="row-card" data-action="arcade-veto-row" data-action-name=${record.action}>
                  <div class="row">
                    <strong>${record.action}</strong>
                    <span class="muted">${record.ruleId ?? 'rule'}</span>
                    ${record.truth
                      ? html`<span class="muted">truth f=${record.truth.frequency.toFixed(2)} c=${record.truth.confidence.toFixed(2)}</span>`
                      : nothing}
                  </div>
                  <span class="muted">${record.premise ?? '?'} → ${record.conclusion ?? record.goalTerm}</span>
                </div>`
              )}
            </div>`}
        <h4>Schema advisories</h4>
        ${cognitive.schemaAdvisories.length === 0
          ? html`<span class="muted">No schema advisory promoted yet (needs at least two samples per action).</span>`
          : html`<div class="row">
              ${cognitive.schemaAdvisories.map(
                (advisory) => html`<span class="pill ${advisory.kind}" data-action="arcade-advisory" data-advisory-action=${advisory.action}>
                  ${advisory.action} → ${advisory.kind} (${advisory.meanReward.toFixed(2)})
                </span>`
              )}
            </div>`}
        <h4>Action proposals &amp; decisions</h4>
        ${cognitive.panel.length === 0
          ? html`<span class="muted">No panel decisions recorded.</span>`
          : html`<div class="scroll list">
              ${[...cognitive.panel].reverse().slice(0, 40).map(
                (entry) => html`<div class="row-card" data-action="arcade-panel-row">
                  <div class="row">
                    <span class="muted">ep ${entry.episode + 1} · cycle ${entry.cycle}</span>
                    <span>proposals: ${entry.proposalActions.join(', ') || '—'}</span>
                    <span class="pill ${entry.vetoedBy ? 'warn' : 'ok'}">${entry.vetoedBy ? `vetoed by ${entry.vetoedBy}` : entry.source}</span>
                  </div>
                  <span class="muted">selected ${entry.selected ?? '—'} · executed ${entry.executed ?? '—'} · reward ${entry.reward.toFixed(3)}${entry.handover ? ' · handover' : ''}</span>
                </div>`
              )}
            </div>`}
      </section>`;
  }

  private renderHistory(): TemplateResult {
    const history = $arcadeHistory.get();
    return html`
      <section aria-label="Arcade history">
        <h4>History</h4>
        ${history.length === 0
          ? html`<span class="muted">No arcade runs yet.</span>`
          : history.map(
              (item) => html`<button class="history-item btn" data-action="arcade-history-row"
                data-game=${item.game} data-arm=${item.arm}
                @click=${() => this.showResult(item)}>
                <span>${item.game} · ${item.arm} · seed ${item.seed}</span>
                <span class="muted">${item.ok ? `${item.episodes.length} ep · mean ${(item.scorecard?.meanReward ?? 0).toFixed(2)}` : item.error?.code ?? 'failed'}</span>
                <span class="muted">${item.durationMs.toFixed(0)} ms</span>
              </button>`
            )}
      </section>`;
  }

  protected override renderBody(): TemplateResult {
    const result = $arcadeResult.get();
    return html`
      <div class="head">
        <strong>Arcade</strong>
        <span class="muted">${result?.ok && result.scorecard ? `${result.game}/${result.arm} · mean ${result.scorecard.meanReward.toFixed(2)}` : 'deterministic seeded games'}</span>
        <button class="btn" data-action="arcade-refresh-catalog" @click=${() => send({ type: 'arcade.catalog' })}>Refresh</button>
      </div>
      <div class="body">
        ${this.renderControls()}
        ${this.notice ? html`<span class="muted" data-action="arcade-notice">${this.notice}</span>` : nothing}
        ${result && !result.ok
          ? html`<div class="row-card" data-action="arcade-error" data-error-code=${result.error?.code ?? 'internal'}>
              <strong>${result.error?.code ?? 'error'}</strong>
              <span>${result.error?.message ?? 'Arcade run failed.'}</span>
              ${result.error?.remedy ? html`<span class="muted">${result.error.remedy}</span>` : nothing}
            </div>`
          : nothing}
        ${result?.ok
          ? html`${this.renderScorecard(result)}${this.renderEpisode(result)}${this.renderCognitive(result)}`
          : nothing}
        ${this.renderHistory()}
      </div>`;
  }
}

defineSurface(
  {
    id: 'arcade-workbench',
    title: 'Arcade Workbench',
    group: 'instrument',
    a11y: { role: 'region' },
    capability: 'reasoning',
    placement: 'panel',
  },
  SArcadeWorkbench
);

declare global {
  interface HTMLElementTagNameMap {
    's-arcade-workbench': SArcadeWorkbench;
  }
}
