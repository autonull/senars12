import { html, nothing, type TemplateResult } from 'lit';
import type { ComposerModeEntry } from '../../core/index';
import '../../components/primitives/icon';

type RunTermination = { readonly scope: string; readonly reason: string };

export interface ModeControlsOptions {
  readonly modes: readonly ComposerModeEntry[];
  readonly activeMode: string;
  readonly onSelect: (mode: string) => void;
}

export const renderModeControls = ({
  modes,
  activeMode,
  onSelect,
}: ModeControlsOptions): TemplateResult => html`
  <div class="modes" role="group" aria-label="Composer mode">
    ${modes.map(
      (mode) => html`
        <button
          data-mode=${mode.id}
          aria-pressed=${activeMode === mode.id}
          @click=${() => onSelect(mode.id)}
        >
          ${mode.label}
        </button>
      `
    )}
  </div>
`;

export interface ComposerActionsOptions {
  readonly hasContent: boolean;
  readonly canHistoryUp: boolean;
  readonly onHistory: () => void;
  readonly onSend: () => void;
}

export const renderComposerActions = ({
  hasContent,
  canHistoryUp,
  onHistory,
  onSend,
}: ComposerActionsOptions): TemplateResult => html`
  <div class="actions">
    <button
      class="action-btn"
      @click=${onHistory}
      ?disabled=${!canHistoryUp}
      aria-label="History"
      title="History"
    >
      <s-icon name="history" size="12"></s-icon>
    </button>
    <button class="send-btn" data-action="composer-send" @click=${onSend} ?disabled=${!hasContent}>
      <s-icon name="send" size="14"></s-icon>
      <span style="margin-left:4px">Send</span>
    </button>
  </div>
`;

export interface RunControlsOptions {
  readonly controlMode: boolean;
  readonly canRun: boolean;
  readonly canStep: boolean;
  readonly reasoningRunning: boolean;
  readonly terminations: readonly RunTermination[];
  readonly onDispatch: (intent: string) => void;
}

export const renderRunControls = ({
  controlMode,
  canRun,
  canStep,
  reasoningRunning,
  terminations,
  onDispatch,
}: RunControlsOptions): TemplateResult | typeof nothing => {
  if (!controlMode) return nothing;
  return html`
    ${
      canRun
        ? html`
          <button
            class="run-btn"
            ?disabled=${reasoningRunning}
            @click=${() => onDispatch('reasoning.run')}
            title="Run the reasoner"
          >
            <s-icon name="play" size="12"></s-icon>
            <span style="margin-left:4px">Run</span>
          </button>
        `
        : nothing
    }
    ${
      canStep
        ? html`
          <button
            class="step-btn"
            @click=${() => onDispatch('reasoning.step')}
            title="Step one reasoning cycle"
          >
            <s-icon name="stepForward" size="12"></s-icon>
            <span style="margin-left:4px">Step</span>
          </button>
        `
        : nothing
    }
    ${
      reasoningRunning
        ? html`
          <button
            class="abort-btn"
            @click=${() => onDispatch('reasoning.abort')}
            title="Abort reasoning run"
          >
            <s-icon name="abort" size="12"></s-icon>
            <span style="margin-left:4px">Abort</span>
          </button>
        `
        : nothing
    }
    ${
      terminations.length
        ? html`
          <span
            class="run-termination"
            title=${terminations.map((term) => `${term.scope}: ${term.reason}`).join(' · ')}
          >
            <s-icon name="warning" size="10"></s-icon>
            ${terminations[0]?.scope}
          </span>
        `
        : nothing
    }
  `;
};
