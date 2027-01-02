import { html, type TemplateResult } from 'lit';
import { dispatchCommand } from '../../core/commands';
import {
  $controlMode,
  $lmProvider,
  $pendingInput,
  $reasoningRunning,
  $runTerminations,
  $webllmActive,
  capabilityGate,
  narsBackend,
  providerLabel,
} from '../../core/index';
import { switchLmProvider } from '../../core/lm-transport';
import { renderRunControls } from './controls';

export function renderComposerStatusRow(options: {
  readonly webllmAvailable: boolean;
}): TemplateResult {
  const controlMode = $controlMode.get();
  const reasoningRunning = $reasoningRunning.get();
  const pendingInput = $pendingInput.get();
  const terminations = $runTerminations.get();
  const provider = $lmProvider.get();
  const modelConfigured = provider.available && provider.id !== 'unknown';
  const isWebLLM = provider.id === 'webllm';
  const reasoningEnabled = capabilityGate('reasoning');
  const lmEnabled = capabilityGate('language') || capabilityGate('lmTranslator');
  const showRunLocally = lmEnabled && options.webllmAvailable && !$webllmActive.get() && !isWebLLM;
  const runLocallyBtn = showRunLocally
    ? html`
        <button
          class="action-btn"
          @click=${() => switchLmProvider('webllm')}
          title="Switch to local WebGPU inference"
        >
          <s-icon name="globe" size="10"></s-icon> Run locally
        </button>`
    : '';

  return html`
    <div class="status-row">
      <div class="status-cluster">
        <div class="status-item">
          <span class="status-dot ${modelConfigured ? 'connected' : 'standalone'}"></span>
          <button class="provider-chip" data-action="provider" title="Choose a provider or model" @click=${() => dispatchCommand('overlay.provider')}>
            ${modelConfigured ? `LM: ${providerLabel(provider.id)}` : 'No model'}
          </button>
          <span>${provider.model ?? ''}</span>
          ${provider.stale ? html`<s-icon name="warning" size="10"></s-icon>` : ''}
          ${isWebLLM ? html`<span class="provider-chip"><s-icon name="globe" size="10"></s-icon> Local</span>` : ''}
          ${runLocallyBtn}
        </div>
        <div class="status-item">
          <button class="control-mode-btn ${controlMode ? 'active' : ''}"
            @click=${() => dispatchCommand('control.mode.toggle')}
            title=${controlMode ? 'Control mode: ON (click to disable)' : 'Control mode: OFF (click to enable)'}>
            <s-icon name="controlMode" size="12"></s-icon>
          </button>
          ${renderRunControls({
            controlMode: controlMode && reasoningEnabled,
            canRun: narsBackend.caps.canRun,
            canStep: narsBackend.caps.canStep,
            reasoningRunning,
            terminations,
            onDispatch: (intent) => dispatchCommand(intent),
          })}
        </div>
        <contradiction-badge class="contradiction-badge-host"></contradiction-badge>
        <s-icon name="lens" size="14"></s-icon>
      </div>
      ${
        pendingInput
          ? html`<span class="pending-input" data-action="pending">
            Pending: ${pendingInput.slice(0, 60)}
            <button title="Clear pending input" @click=${() => $pendingInput.set(null)}>×</button>
          </span>`
          : ''
      }
      <div class="status-cluster">
        <s-outcome-markers></s-outcome-markers>
        <details class="status-more">
          <summary aria-label="More composer actions" title="More composer actions">⋯</summary>
          <div class="status-menu" role="menu">
            <button class="palette-btn" data-action="offline-demo" @click=${() => dispatchCommand('demo.start')} title="Run the labeled offline demo">
              <s-icon name="play" size="12"></s-icon>
              <span>Demo</span>
            </button>
          </div>
        </details>
      </div>
    </div>
  `;
}
