import { css, html, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { BaseComponent } from '../../core/base-component';

const loadPanels = async (): Promise<void> => {
  await import('./systems-panels');
};

const lazyStyles = css`
  :host { display: block; height: 100%; min-height: 0; }
  .placeholder { display: flex; align-items: center; justify-content: center; height: 100%; color: var(--colors-semantic-text-muted); font-size: var(--typography-scale-sm); }
  s-autonomy-panel, s-self-panel, s-learning-panel, s-rlfp-panel, s-loop-panel, s-analysis-panel, s-rl-panel, s-focus-panel, s-faculty-panel, s-nl-panel, s-premise-panel, s-schema-panel, s-transport-panel { display: block; height: 100%; min-height: 0; }
`;

abstract class LazySystemsPanel extends BaseComponent {
  static override styles = lazyStyles;
  @state() protected loaded = false;

  protected abstract label: string;

  override async connectedCallback(): Promise<void> {
    super.connectedCallback();
    if (this.loaded) return;
    await loadPanels();
    this.loaded = true;
  }

  protected renderLazy(tag: TemplateResult): TemplateResult {
    return this.loaded ? tag : html`<div class="placeholder">Loading ${this.label}…</div>`;
  }
}

@customElement('lazy-autonomy-panel')
export class LazyAutonomyPanel extends LazySystemsPanel {
  protected label = 'autonomy inspector';
  protected override render(): TemplateResult {
    return this.renderLazy(html`<s-autonomy-panel></s-autonomy-panel>`);
  }
}

@customElement('lazy-self-panel')
export class LazySelfPanel extends LazySystemsPanel {
  protected label = 'self-reasoning inspector';
  protected override render(): TemplateResult {
    return this.renderLazy(html`<s-self-panel></s-self-panel>`);
  }
}

@customElement('lazy-learning-panel')
export class LazyLearningPanel extends LazySystemsPanel {
  protected label = 'learning inspector';
  protected override render(): TemplateResult {
    return this.renderLazy(html`<s-learning-panel></s-learning-panel>`);
  }
}

@customElement('lazy-rlfp-panel')
export class LazyRlfpPanel extends LazySystemsPanel {
  protected label = 'RLFP inspector';
  protected override render(): TemplateResult {
    return this.renderLazy(html`<s-rlfp-panel></s-rlfp-panel>`);
  }
}

@customElement('lazy-loop-panel')
export class LazyLoopPanel extends LazySystemsPanel {
  protected label = 'loop and decision inspector';
  protected override render(): TemplateResult {
    return this.renderLazy(html`<s-loop-panel></s-loop-panel>`);
  }
}

@customElement('lazy-analysis-panel')
export class LazyAnalysisPanel extends LazySystemsPanel {
  protected label = 'analysis inspector';
  protected override render(): TemplateResult {
    return this.renderLazy(html`<s-analysis-panel></s-analysis-panel>`);
  }
}

@customElement('lazy-rl-panel')
export class LazyRlPanel extends LazySystemsPanel {
  protected label = 'RL baseline inspector';
  protected override render(): TemplateResult {
    return this.renderLazy(html`<s-rl-panel></s-rl-panel>`);
  }
}

@customElement('lazy-focus-panel')
export class LazyFocusPanel extends LazySystemsPanel {
  protected label = 'focus inspector';
  protected override render(): TemplateResult {
    return this.renderLazy(html`<s-focus-panel></s-focus-panel>`);
  }
}

@customElement('lazy-faculty-panel')
export class LazyFacultyPanel extends LazySystemsPanel {
  protected label = 'faculty catalog';
  protected override render(): TemplateResult {
    return this.renderLazy(html`<s-faculty-panel></s-faculty-panel>`);
  }
}

@customElement('lazy-nl-panel')
export class LazyNlPanel extends LazySystemsPanel {
  protected label = 'NL pipeline inspector';
  protected override render(): TemplateResult {
    return this.renderLazy(html`<s-nl-panel></s-nl-panel>`);
  }
}

@customElement('lazy-premise-panel')
export class LazyPremisePanel extends LazySystemsPanel {
  protected label = 'premise strategy inspector';
  protected override render(): TemplateResult {
    return this.renderLazy(html`<s-premise-panel></s-premise-panel>`);
  }
}

@customElement('lazy-schema-panel')
export class LazySchemaPanel extends LazySystemsPanel {
  protected label = 'schema contract catalog';
  protected override render(): TemplateResult {
    return this.renderLazy(html`<s-schema-panel></s-schema-panel>`);
  }
}

@customElement('lazy-transport-panel')
export class LazyTransportPanel extends LazySystemsPanel {
  protected label = 'transport inspector';
  protected override render(): TemplateResult {
    return this.renderLazy(html`<s-transport-panel></s-transport-panel>`);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lazy-autonomy-panel': LazyAutonomyPanel;
    'lazy-self-panel': LazySelfPanel;
    'lazy-learning-panel': LazyLearningPanel;
    'lazy-rlfp-panel': LazyRlfpPanel;
    'lazy-loop-panel': LazyLoopPanel;
    'lazy-analysis-panel': LazyAnalysisPanel;
    'lazy-rl-panel': LazyRlPanel;
    'lazy-focus-panel': LazyFocusPanel;
    'lazy-faculty-panel': LazyFacultyPanel;
    'lazy-nl-panel': LazyNlPanel;
    'lazy-premise-panel': LazyPremisePanel;
    'lazy-schema-panel': LazySchemaPanel;
    'lazy-transport-panel': LazyTransportPanel;
  }
}
