import { css, html, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import { dispatchCommand } from '../core/commands';
import { $focusStack, eventBus, setActiveLayout } from '../core/index';
import { focusRefId, type FocusRef } from '../framework/coordinates';
import { layoutRegistry } from '../utils/layout-registry';

/** Compact SpaceGraph-native HUD: one floating control surface over the 3D canvas. */
@customElement('s-space-hud')
export class SpaceHud extends BaseComponent {
  static override styles = css`
    :host {
      position: absolute;
      top: var(--spacing-scale-3);
      left: var(--spacing-scale-3);
      z-index: 5;
      display: block;
    }
    .hud {
      display: flex;
      align-items: center;
      gap: var(--spacing-scale-2);
      padding: var(--spacing-scale-2) var(--spacing-scale-3);
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: var(--borderRadius-component-panel);
      background: var(--colors-semantic-bg-panel-solid);
      box-shadow: var(--shadows-panel);
      font-family: var(--typography-fontFamilies-data);
      font-size: var(--typography-scale-xs);
      backdrop-filter: blur(10px);
    }
    input, select {
      background: var(--colors-semantic-bg-base);
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: var(--borderRadius-component-button);
      color: var(--colors-semantic-text-primary);
      font: inherit;
      padding: 4px 8px;
      outline: none;
    }
    input { width: 150px; transition: var(--transitions-fast); }
    input:focus { width: 210px; border-color: var(--colors-semantic-border-focus); }
    input::placeholder { color: var(--colors-semantic-text-muted); }
    button {
      background: transparent;
      border: 1px solid transparent;
      border-radius: var(--borderRadius-component-button);
      color: var(--colors-semantic-text-secondary);
      font: inherit;
      min-height: 28px;
      padding: 0 var(--spacing-scale-2);
      cursor: pointer;
      white-space: nowrap;
      transition: var(--transitions-fast);
    }
    button:hover { color: var(--colors-semantic-text-primary); background: var(--colors-semantic-bg-panel-hover); }
    button[aria-pressed='true'] {
      color: var(--colors-semantic-accent-primary);
      border-color: var(--colors-semantic-accent-primary);
      background: var(--colors-semantic-accent-primary-subtle);
    }
    .sep { width: 1px; height: 16px; background: var(--colors-semantic-border-subtle); }
    .trail { display: flex; align-items: center; gap: 4px; max-width: 260px; overflow: hidden; }
    .trail button {
      max-width: 120px; overflow: hidden; text-overflow: ellipsis;
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: 999px; padding: 0 var(--spacing-scale-2); min-height: 28px;
    }
    .trail button[aria-current='page'] {
      color: var(--colors-semantic-accent-primary);
      border-color: var(--colors-semantic-accent-primary);
    }
    @media (max-width: 900px) {
      .trail { display: none; }
    }
    @media (max-width: 640px) {
      .hud { gap: var(--spacing-scale-1); padding: var(--spacing-scale-1) var(--spacing-scale-2); }
      input { width: 96px; }
      input:focus { width: 140px; }
      .desktop-only { display: none; }
    }
  `;

  @state() private minimap = false;
  @state() private peek = false;
  @state() private lasso = false;
  @state() private telemetry = false;
  @state() private layout = layoutRegistry.getForScope('concept');
  @state() private trail: FocusRef[] = [];

  override connectedCallback(): void {
    super.connectedCallback();
    eventBus.on('graph:minimap-toggle', this.onMinimapToggle);
    this.trail = [...$focusStack.history(), $focusStack.current()];
    this.#unsubscribeTrail = $focusStack.subscribe(() => {
      this.trail = [...$focusStack.history(), $focusStack.current()];
    });
  }

  #unsubscribeTrail?: () => void;

  override disconnectedCallback(): void {
    this.#unsubscribeTrail?.();
    eventBus.off('graph:minimap-toggle', this.onMinimapToggle);
    super.disconnectedCallback();
  }

  private goBack(steps = 1): void {
    for (let i = 0; i < steps && $focusStack.canGoBack(); i += 1) $focusStack.back();
  }

  private onMinimapToggle = (): void => {
    this.minimap = !this.minimap;
  };

  private onSearch = (event: Event): void => {
    eventBus.emit('graph:search', (event.target as HTMLInputElement).value);
  };

  private onLayout = (event: Event): void => {
    const id = (event.target as HTMLSelectElement).value;
    this.layout = id;
    setActiveLayout(id);
    eventBus.emit('graph:layout', id);
  };

  protected override render(): TemplateResult {
    return html`
      <div class="hud" role="toolbar" aria-label="Graph controls">
        <input type="search" placeholder="Search nodes…" aria-label="Search nodes" @input=${this.onSearch} />
        <span class="sep" aria-hidden="true"></span>
        <select aria-label="Graph layout" title="Graph layout" .value=${this.layout} @change=${this.onLayout}>
          ${layoutRegistry
            .layoutsFor('concept')
            .map((layout) => html`<option value=${layout.id}>${layout.label}</option>`)}
        </select>
        <button data-action="focus-back" title="Back to previous focus (Backspace)"
          ?disabled=${!$focusStack.canGoBack()} @click=${() => this.goBack()}>Back</button>
        <nav class="trail" aria-label="Focus trail">
          ${this.trail.map((ref, index) => {
            const id = focusRefId(ref);
            const steps = this.trail.length - 1 - index;
            return html`<button data-action="focus-trail" data-index=${index}
              aria-current=${String(steps === 0) ? 'page' : 'false'}
              title=${id ?? 'Focus'} ?disabled=${steps === 0}
              @click=${() => this.goBack(steps)}>${id ?? 'Mind'}</button>`;
          })}
        </nav>
        <button title="Fit graph to viewport" @click=${() => eventBus.emit('graph:fit')}>Fit</button>
        <button class="desktop-only" title="Toggle minimap" aria-pressed=${String(this.minimap)}
          @click=${() => eventBus.emit('graph:minimap-toggle')}>Minimap</button>
        <button class="desktop-only" data-action="peek-toggle" title="Hover magnifier"
          aria-pressed=${String(this.peek)}
          @click=${() => {
            this.peek = !this.peek;
            eventBus.emit('graph:peek-toggle');
          }}>Peek</button>
        <button class="desktop-only" data-action="lasso-toggle" title="Lasso select (or Shift+drag)"
          aria-pressed=${String(this.lasso)}
          @click=${() => {
            this.lasso = !this.lasso;
            eventBus.emit('graph:lasso-toggle');
          }}>Lasso</button>
        <button class="desktop-only" data-action="telemetry-toggle" title="Optional live telemetry overlay"
          aria-pressed=${String(this.telemetry)}
          @click=${() => {
            this.telemetry = !this.telemetry;
            eventBus.emit('graph:telemetry-toggle');
          }}>Telemetry</button>
        <span class="sep" aria-hidden="true"></span>
        <button title="Open tools panel" @click=${() => eventBus.emit('drawer:open', { section: 'chat' })}>Panels</button>
        <button class="desktop-only" title="Command palette (⌘K)" @click=${() => dispatchCommand('overlay.palette')}>⌘K</button>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    's-space-hud': SpaceHud;
  }
}
