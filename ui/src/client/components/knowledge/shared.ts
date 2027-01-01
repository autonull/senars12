import { css, html, type CSSResultGroup, type TemplateResult } from 'lit';
import { BaseComponent } from '../../core/base-component';
import { $cognitiveEvents, $connectionState } from '../../core/store';
import { eventBus } from '../../core/events';
import { refreshKnowledge, type KnowledgeQuery } from '../../core/knowledge-refresh';
import { glyphFor } from '../../utils/glyph-registry';
import { observePaneVisibility } from '../pane-visibility';

export const knowledgeStyles = css`
  :host { display: block; height: 100%; min-height: 0; overflow: hidden; color: var(--colors-semantic-text-primary); font-size: var(--typography-scale-sm); }
  .panel { height: 100%; min-height: 0; overflow-y: auto; padding: var(--spacing-scale-3); box-sizing: border-box; }
  .toolbar { display: flex; align-items: center; gap: var(--spacing-scale-2); flex-wrap: wrap; margin-bottom: var(--spacing-scale-3); }
  h2 { margin: 0 var(--spacing-scale-2) 0 0; font-size: var(--typography-scale-lg); }
  h3 {
    font-size: var(--typography-scale-xs); margin: var(--spacing-scale-3) 0 var(--spacing-scale-2);
    color: var(--colors-semantic-text-secondary); text-transform: uppercase; letter-spacing: 0.04em;
  }
  button {
    min-height: 26px; padding: 0 var(--spacing-scale-3);
    background: var(--colors-semantic-bg-base); color: var(--colors-semantic-text-secondary);
    cursor: pointer; font: inherit;
    border: 1px solid var(--colors-semantic-border-subtle); border-radius: 999px;
    transition: var(--transitions-fast);
  }
  button:hover { color: var(--colors-semantic-text-primary); border-color: var(--colors-semantic-border-default); }
  button:focus-visible { outline: 2px solid var(--colors-semantic-focus-ring); outline-offset: 1px; }
  button[aria-selected='true'] {
    background: var(--colors-semantic-accent-primary-subtle);
    border-color: var(--colors-semantic-accent-primary); color: var(--colors-semantic-accent-primary);
    font-weight: var(--typography-fontWeights-semibold);
  }
  .row {
    display: flex; align-items: center; flex-wrap: wrap; gap: var(--spacing-scale-2);
    padding: var(--spacing-scale-2) var(--spacing-scale-3);
    border-bottom: 1px solid var(--colors-semantic-border-subtle);
  }
  .row:hover { background: var(--colors-semantic-bg-panel-hover); }
  .id, .mono { font-family: var(--typography-fontFamilies-data, monospace); }
  .muted { color: var(--colors-semantic-text-muted); }
  .warn { color: var(--colors-primitive-accent-amber); }
  .glyph { flex: none; }
  /* One neutral claim stripe (TODO36 §3.2): truth is numeric, never traffic lights. */
  .bar {
    width: 3px; align-self: stretch; flex: none; border-radius: 2px;
    background: var(--colors-semantic-border-default);
  }
  pre, textarea {
    margin: 8px 0; padding: 8px; width: 100%; box-sizing: border-box;
    min-height: 80px; max-height: 220px; overflow: auto;
    background: var(--colors-semantic-bg-base); color: inherit;
    border: 1px solid var(--colors-semantic-border-subtle); border-radius: 4px;
    font: inherit; font-family: var(--typography-fontFamilies-data, monospace);
  }
  .proof-steps {
    margin: var(--spacing-scale-2) 0; padding-left: var(--spacing-scale-4);
    font-family: var(--typography-fontFamilies-data, monospace);
  }
  .proof-rule { color: var(--colors-semantic-accent-primary); }
  .verify-result { margin: var(--spacing-scale-2) 0; font-size: var(--typography-scale-xs); font-weight: var(--typography-fontWeights-semibold); }
  .verify-result.ok { color: var(--colors-epistemic-verified-primary); }
  .verify-result.fail { color: var(--colors-primitive-error); }
  input[type='text'], input:not([type]) {
    min-height: 28px; padding: 2px var(--spacing-scale-2);
    background: var(--colors-semantic-bg-base); color: inherit;
    border: 1px solid var(--colors-semantic-border-subtle); border-radius: var(--borderRadius-component-input);
    font: inherit;
  }
`;

export const glyphMeta = (id: string) => glyphFor(id) ?? glyphFor('unknown')!;

export const glyphSpan = (id: string, title: string) => {
  const meta = glyphMeta(id);
  return html`<span class="glyph" style="color:var(--${meta.hue.replace(/\./g, '-')})" title=${title} aria-hidden="true">${meta.glyph}</span>`;
};

/**
 * Shared base for every Knowledge tab surface: connection/resync/cognition
 * refresh coalescing, active-only work, and a common panel shell. Subclasses
 * bind only the atoms they render and render their ready content.
 */
export abstract class KnowledgeSurfaceBase extends BaseComponent {
  static override styles: CSSResultGroup = knowledgeStyles;

  protected abstract readonly queries: readonly KnowledgeQuery[];
  protected abstract bindAtoms(): void;
  protected abstract renderContent(): TemplateResult;
  protected paneName = 'knowledge';

  private activityKnown = false;
  private active = true;
  private visible = true;
  private loaded = false;
  private refreshTimer: ReturnType<typeof setTimeout> | undefined;
  private stopVisibility?: () => void;
  private resyncUnsub?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    this.bindAtoms();
    this.stopVisibility = observePaneVisibility(this, this.paneName);
    this.watchWith($connectionState, (state) => {
      if (state === 'connected' && this.shown()) this.scheduleRefresh(0);
    });
    this.watchWith($cognitiveEvents, () => this.scheduleRefresh());
    this.resyncUnsub = eventBus.on('workspace:resync', () => this.scheduleRefresh());
    queueMicrotask(() => {
      if (!this.isConnected) return;
      if (!this.activityKnown && this.styleVisible()) this.refreshNow();
    });
  }

  override disconnectedCallback(): void {
    clearTimeout(this.refreshTimer);
    this.refreshTimer = undefined;
    this.stopVisibility?.();
    this.stopVisibility = undefined;
    this.resyncUnsub?.();
    this.resyncUnsub = undefined;
    super.disconnectedCallback();
  }

  /** Layout hosts deliver active/visible through the shared activation contract. */
  setSurfaceActivity(active: boolean, visible: boolean): void {
    this.activityKnown = true;
    this.active = active;
    this.visible = visible;
    if (this.shown()) this.refreshNow();
  }

  private shown(): boolean {
    return this.active && this.visible;
  }

  private styleVisible(): boolean {
    if (!this.isConnected || this.hidden) return false;
    if (typeof getComputedStyle !== 'function') return true;
    const style = getComputedStyle(this);
    return style.display !== 'none' && style.visibility !== 'hidden';
  }

  private refreshNow(): void {
    this.loaded = true;
    refreshKnowledge(this.queries);
  }

  private scheduleRefresh(delay = 900): void {
    if (!this.shown() || this.refreshTimer !== undefined) return;
    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = undefined;
      if (this.shown()) this.refreshNow();
    }, delay);
  }

  protected override render(): TemplateResult {
    return html`<div class="panel" data-action="knowledge-surface">${this.renderContent()}</div>`;
  }
}
