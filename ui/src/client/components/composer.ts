/**
 * The one composer (TODO17 §9.2) — a mode picks the schema, a placement picks
 * the chrome. `docked` is the always-visible bottom-bar instance (with the LM
 * status row); `floating` is the agent-positioned overlay. Event routing
 * gives each emit exactly one visible response: `composer:focus`/`prefill`
 * land on the docked instance when one is mounted (the floating instance
 * stays inert), `composer:open` opens the floating instance.
 *
 * Replaces the former `bottom-bar` + `composer-focus` copies, which
 * triplicated mode/decomposition/suggestion logic over `core/composer-modes`.
 */

import { unique } from '@senars/util/collections';
import { css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { estimateTokens } from '../../shared/index';
import { BaseComponent } from '../core/base-component';
import { dispatchCommand } from '../core/commands';
import {
  $capabilities,
  $connectionState,
  $controlMode,
  $graphNodes,
  $lmProvider,
  $pendingInput,
  $reasoningRunning,
  $runTerminations,
  $webllmActive,
  $webllmAvailable,
  $workspaceGraph,
  addAgentMessage,
  addUnparsedEntry,
  addUserMessage,
  availableComposerModes,
  COMPOSER_MODE_CATALOG,
  type ComposerMode,
  DEFAULT_COMPOSER_MODE,
  decomposeForMode,
  eventBus,
  type InputSegment,
  narsBackend,
  newOutcomeId,
  type Outcome,
  outcomeFor,
  type ParseResolution,
  parseInput,
  type ParserProposal,
  providerLabel,
  recordOutcome,
  registerCommand,
  resolveTaskEntry,
  addTaskEntry,
  submitReasoningTask,
} from '../core/index';
import { refreshLmStatus, switchLmProvider } from '../core/lm-transport';
import './contradiction-badge';
import './primitives/icon';

export type ComposerPlacement = 'docked' | 'floating';

const MAX_HISTORY = 50;
const SLASH_COMMANDS = [
  { id: '/lens', label: '/lens belief|goal|contradiction — Switch cognitive lens' },
  { id: '/focus', label: '/focus <term> — Focus on a concept' },
  { id: '/config', label: '/config <key> <value> — Set a config value' },
  { id: '/clear', label: '/clear — Clear chat history' },
  { id: '/help', label: '/help — Show available commands' },
];

interface Suggestion {
  id: string;
  label: string;
  type: 'slash' | 'mention';
}

const inputHistory: string[] = [];
let historyIndex = -1;

@customElement('senars-composer')
export class SenarsComposer extends BaseComponent {
  static override styles = css`
    :host {
      display: block;
    }
    :host([placement='docked']) {
      box-sizing: border-box;
      max-width: 100%;
      background: var(--colors-semantic-bg-panel-solid);
      border-top: 1px solid var(--colors-semantic-border-subtle);
      padding: var(--spacing-scale-3) var(--spacing-scale-4);
    }
    :host([placement='floating']) {
      position: fixed;
      z-index: var(--zIndex-layers-tooltip);
      pointer-events: none;
      transition: opacity 0.15s ease-out, transform 0.15s ease-out;
    }
    :host([hidden]) {
      display: none;
    }
    .bar {
      display: flex; flex-direction: column; gap: var(--spacing-scale-2);
      max-width: 900px; margin: 0 auto; width: 100%;
    }
    .composer-row {
      display: flex; align-items: flex-end; gap: var(--spacing-scale-2);
      flex-wrap: wrap;
    }
    .composer {
      pointer-events: auto;
      background: var(--colors-semantic-bg-panel-solid);
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: var(--borderRadius-component-panel);
      box-shadow: var(--shadows-panel);
      padding: var(--spacing-scale-2);
      display: flex;
      flex-direction: column;
      gap: var(--spacing-scale-2);
      box-sizing: border-box;
      min-width: min(320px, 100%);
      max-width: 600px;
      width: 100%;
    }
    .composer-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--spacing-scale-2);
    }
    .composer-title {
      font-family: var(--typography-fontFamilies-ui);
      font-size: var(--typography-scale-sm);
      font-weight: var(--typography-fontWeights-semibold);
      color: var(--colors-semantic-text-primary);
    }
    .composer-close {
      background: transparent;
      border: none;
      color: var(--colors-semantic-text-muted);
      cursor: pointer;
      padding: var(--spacing-scale-1);
      border-radius: var(--borderRadius-component-button);
      font-size: 1.2rem;
      line-height: 1;
      transition: var(--transitions-fast);
    }
    .composer-close:hover {
      color: var(--colors-semantic-accent-primary);
      background: var(--colors-semantic-bg-subtle);
    }
    .drag-handle {
      cursor: grab;
      padding: var(--spacing-scale-1);
      color: var(--colors-semantic-text-muted);
      font-size: 1rem;
      user-select: none;
    }
    .drag-handle:active {
      cursor: grabbing;
    }
    .input-wrapper {
      display: flex; flex-direction: column; gap: var(--spacing-scale-1);
      position: relative;
    }
    .composer-row .input-wrapper {
      flex: 1; min-width: 0;
    }
    textarea {
      background: var(--colors-semantic-bg-base);
      border: 1px solid var(--colors-semantic-border-subtle);
      color: var(--colors-semantic-text-primary);
      padding: var(--spacing-scale-3) var(--spacing-scale-4);
      font-family: var(--typography-fontFamilies-ui);
      font-size: var(--typography-scale-sm);
      line-height: 1.5;
      border-radius: var(--borderRadius-component-input);
      resize: none;
      outline: none;
      transition: var(--transitions-fast);
      min-height: 44px;
      max-height: 200px;
      overflow-y: auto;
      width: 100%;
      box-sizing: border-box;
    }
    textarea:focus {
      border-color: var(--colors-semantic-border-focus);
      box-shadow: 0 0 0 1px var(--colors-semantic-border-focus);
    }
    .composer-footer {
      display: flex; justify-content: space-between; align-items: center;
      gap: var(--spacing-scale-1); flex-wrap: wrap;
      padding: 0 var(--spacing-scale-1);
    }
    .modes {
      display: flex; gap: var(--spacing-scale-1); flex-wrap: wrap;
    }
    .modes button {
      background: transparent; border: 1px solid var(--colors-semantic-border-subtle);
      color: var(--colors-semantic-text-secondary);
      padding: var(--spacing-scale-1) var(--spacing-scale-3);
      font-family: var(--typography-fontFamilies-data);
      font-size: var(--typography-scale-xs);
      border-radius: 999px; cursor: pointer;
      transition: var(--transitions-fast);
    }
    .modes button:hover { border-color: var(--colors-semantic-border-default); color: var(--colors-semantic-text-primary); }
    .modes button[aria-pressed='true'] {
      background: var(--colors-semantic-accent-primary);
      color: var(--colors-semantic-text-on-accent); border-color: transparent;
    }
    .token-count {
      font-family: var(--typography-fontFamilies-data);
      font-size: var(--typography-scale-xxs);
      color: var(--colors-semantic-text-muted);
      white-space: nowrap;
    }
    .suggestions {
      background: var(--colors-semantic-bg-elevated);
      border: 1px solid var(--colors-semantic-border-default);
      border-radius: var(--borderRadius-component-input);
      box-shadow: var(--shadows-panel);
      max-height: 160px; overflow-y: auto;
      margin-top: var(--spacing-scale-1);
    }
    .suggestion {
      padding: var(--spacing-scale-2) var(--spacing-scale-3);
      font-family: var(--typography-fontFamilies-data);
      font-size: var(--typography-scale-xs);
      color: var(--colors-semantic-text-primary);
      cursor: pointer; display: flex; align-items: center; gap: var(--spacing-scale-2);
    }
    .suggestion:hover, .suggestion.selected {
      background: var(--colors-semantic-bg-panel-hover);
    }
    .suggestion-type {
      font-size: var(--typography-scale-xxxs);
      color: var(--colors-semantic-text-muted);
      text-transform: uppercase;
      padding: 1px 4px; border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: 3px;
    }
    .decomposition {
      display: flex; flex-wrap: wrap; gap: var(--spacing-scale-1);
    }
    .parser-proposal {
      display: flex; flex-wrap: wrap; align-items: center; gap: var(--spacing-scale-2);
      padding: var(--spacing-scale-2) var(--spacing-scale-3);
      border: 1px solid var(--colors-semantic-border-default);
      border-radius: var(--borderRadius-component-input);
      background: var(--colors-semantic-bg-panel-solid);
      font-size: var(--typography-scale-xs);
      color: var(--colors-semantic-text-secondary);
    }
    .parser-proposal code { font-family: var(--typography-fontFamilies-data); color: var(--colors-semantic-text-primary); }
    .parser-provenance { color: var(--colors-semantic-text-muted); }
    .parser-proposal button, .outcome button {
      min-height: 28px; padding: 0 var(--spacing-scale-3);
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: var(--borderRadius-component-button);
      background: transparent; color: var(--colors-semantic-accent-primary);
      font: inherit; cursor: pointer;
    }
    .parser-proposal button:hover, .outcome button:hover { border-color: var(--colors-semantic-accent-primary); }
    .outcome {
      display: flex; flex-direction: column; gap: 2px;
      padding: var(--spacing-scale-2) var(--spacing-scale-3);
      border-left: 3px solid var(--colors-semantic-border-default);
      background: var(--colors-semantic-bg-panel-solid);
      font-size: var(--typography-scale-xs);
      color: var(--colors-semantic-text-secondary);
    }
    .outcome[data-status='refused'], .outcome[data-status='error'], .outcome[data-status='unparsed'] {
      border-left-color: var(--colors-primitive-error);
    }
    .outcome[data-status='ok'] { border-left-color: var(--colors-primitive-success); }
    .outcome-cause { color: var(--colors-semantic-text-muted); }
    .segment {
      display: inline-flex; align-items: center; gap: var(--spacing-scale-1);
      max-width: 100%; padding: 1px var(--spacing-scale-2);
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: 999px;
      font-family: var(--typography-fontFamilies-data);
      font-size: var(--typography-scale-xxs);
      color: var(--colors-semantic-text-secondary);
      overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
    }
    .segment-kind {
      text-transform: uppercase; letter-spacing: 0.06em;
      font-size: var(--typography-scale-xxxs); color: var(--colors-semantic-text-muted);
    }
    .contexts {
      display: flex; align-items: center; gap: var(--spacing-scale-2);
      flex-wrap: wrap; padding: 2px 2px 0;
    }
    .context-label {
      color: var(--colors-semantic-text-muted);
      text-transform: uppercase; letter-spacing: 0.06em;
      font-size: 0.55rem;
    }
    .context {
      display: inline-flex; align-items: center; gap: 4px;
      padding: 0 var(--spacing-scale-2);
      border-radius: 999px;
      border: 1px solid var(--colors-semantic-accent-primary);
      font-family: var(--typography-fontFamilies-data);
      font-size: var(--typography-scale-xs);
      color: var(--colors-semantic-text-secondary);
    }
    .context-title {
      overflow: hidden; white-space: nowrap; text-overflow: ellipsis; max-width: 32ch;
    }
    .context-clear {
      background: transparent; border: none; color: var(--colors-semantic-text-muted);
      cursor: pointer; font-size: 0.85rem; line-height: 1; padding: 0;
    }
    .context-clear:hover { color: var(--colors-semantic-accent-primary); }
    .actions {
      display: flex; align-items: center; gap: var(--spacing-scale-2); flex-shrink: 0;
    }
    .action-btn {
      background: transparent; border: 1px solid var(--colors-semantic-border-subtle);
      color: var(--colors-semantic-text-secondary);
      padding: var(--spacing-scale-2) var(--spacing-scale-3);
      font-size: var(--typography-scale-sm);
      border-radius: var(--borderRadius-component-button);
      cursor: pointer; font-family: var(--typography-fontFamilies-ui);
      transition: var(--transitions-fast); white-space: nowrap;
    }
    .action-btn:hover {
      border-color: var(--colors-semantic-accent-primary); color: var(--colors-semantic-accent-primary);
    }
    .action-btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .send-btn {
      background: var(--colors-semantic-accent-primary);
      color: var(--colors-semantic-text-on-accent); border: none;
      padding: var(--spacing-scale-3) var(--spacing-scale-5);
      font-weight: var(--typography-fontWeights-semibold); cursor: pointer;
      font-family: var(--typography-fontFamilies-ui);
      font-size: var(--typography-scale-sm);
      border-radius: var(--borderRadius-component-button); transition: var(--transitions-fast);
    }
    .send-btn:hover { background: var(--colors-semantic-accent-primary-dim); }
    .send-btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .status-row {
      display: flex; align-items: center; justify-content: space-between;
      gap: var(--spacing-scale-3); flex-wrap: wrap;
      padding-top: var(--spacing-scale-1); border-top: 1px solid var(--colors-semantic-border-subtle);
    }
    .status-cluster {
      display: flex; align-items: center; gap: var(--spacing-scale-3); flex-wrap: wrap;
    }
    .status-item {
      display: flex; align-items: center; gap: var(--spacing-scale-1);
      font-family: var(--typography-fontFamilies-data); font-size: var(--typography-scale-xs);
      color: var(--colors-semantic-text-secondary);
    }
    .status-dot {
      width: 6px; height: 6px; border-radius: 50%;
      background: var(--colors-semantic-status-disconnected);
    }
    .status-dot.connected { background: var(--colors-semantic-status-connected); }
    .status-dot.connecting { background: var(--colors-semantic-status-connecting); }
    .status-dot.reconnecting { background: var(--colors-semantic-status-reconnecting); }
    .status-dot.standalone { background: var(--colors-semantic-status-connecting); }
    .pending-input {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 2px var(--spacing-scale-2); border-radius: 999px;
      font-size: var(--typography-scale-xxxs);
      color: var(--colors-semantic-text-primary);
      background: var(--colors-primitive-accent-amber-dim, rgba(216, 166, 87, 0.16));
      border: 1px solid var(--colors-primitive-accent-amber);
    }
    .pending-input button {
      background: none; border: none; color: inherit; cursor: pointer; padding: 0 2px;
    }
    .provider-chip {
      padding: 1px var(--spacing-scale-2); border-radius: 999px;
      font-size: var(--typography-scale-xxxs); color: var(--colors-semantic-text-muted);
      background: var(--colors-semantic-bg-base); border: 1px solid var(--colors-semantic-border-subtle);
    }
    .control-mode-btn {
      padding: var(--spacing-scale-1) var(--spacing-scale-3); border-radius: 999px;
      font-size: var(--typography-scale-xs); font-family: var(--typography-fontFamilies-ui);
      cursor: pointer; border: 1px solid var(--colors-semantic-border-subtle);
      background: transparent; color: var(--colors-semantic-text-secondary);
      transition: var(--transitions-fast);
    }
    .control-mode-btn:hover {
      background: var(--colors-semantic-bg-subtle);
      color: var(--colors-semantic-text-primary);
    }
    .control-mode-btn.active {
      background: var(--colors-primitive-accent-amber);
      color: var(--colors-semantic-bg-base);
      border-color: var(--colors-primitive-accent-amber);
    }
    .run-btn, .step-btn {
      margin-left: var(--spacing-scale-1);
      padding: var(--spacing-scale-1) var(--spacing-scale-3); border-radius: 999px;
      font-size: var(--typography-scale-xs); font-family: var(--typography-fontFamilies-ui);
      cursor: pointer; border: 1px solid var(--colors-semantic-border-subtle);
      background: transparent; color: var(--colors-semantic-text-secondary);
      transition: var(--transitions-fast);
    }
    .run-btn:hover, .step-btn:hover {
      background: var(--colors-semantic-bg-subtle);
      color: var(--colors-semantic-text-primary);
    }
    .run-btn:disabled { opacity: 0.5; cursor: default; }
    .abort-btn {
      padding: var(--spacing-scale-1) var(--spacing-scale-3); border-radius: var(--borderRadius-component-button);
      font-size: var(--typography-scale-xs); font-family: var(--typography-fontFamilies-ui);
      background: var(--colors-semantic-accent-red); color: var(--colors-semantic-text-on-accent);
      border: none; cursor: pointer; transition: var(--transitions-fast);
    }
    .abort-btn:hover { filter: brightness(1.2); }
    .run-termination {
      display: inline-flex; align-items: center; gap: var(--spacing-scale-1);
      padding: var(--spacing-scale-1) var(--spacing-scale-2); border-radius: 999px;
      font-family: var(--typography-fontFamilies-data); font-size: var(--typography-scale-xs);
      color: var(--colors-primitive-accent-amber);
      border: 1px solid var(--colors-primitive-accent-amber);
    }
    .palette-btn {
      background: var(--colors-semantic-bg-base);
      border: 1px solid var(--colors-semantic-border-subtle);
      color: var(--colors-semantic-text-secondary);
      padding: var(--spacing-scale-1) var(--spacing-scale-3);
      font-size: var(--typography-scale-xs);
      font-family: var(--typography-fontFamilies-ui);
      border-radius: var(--borderRadius-component-button);
      cursor: pointer;
      transition: var(--transitions-fast);
    }
    .palette-btn:hover {
      border-color: var(--colors-semantic-accent-primary);
      color: var(--colors-semantic-accent-primary);
    }
    .settings-btn {
      background: transparent;
      border: 1px solid var(--colors-semantic-border-subtle);
      color: var(--colors-semantic-text-secondary);
      padding: var(--spacing-scale-1) var(--spacing-scale-3);
      font-size: var(--typography-scale-xs);
      font-family: var(--typography-fontFamilies-ui);
      border-radius: var(--borderRadius-component-button);
      cursor: pointer;
      transition: var(--transitions-fast);
    }
    .settings-btn:hover {
      border-color: var(--colors-semantic-accent-primary);
      color: var(--colors-semantic-accent-primary);
    }
    .contradiction-badge-host { flex-shrink: 0; }
    /* P8.2 target sizes: every interactive control is at least 28px tall. */
    .action-btn, .send-btn, .provider-chip, .control-mode-btn,
    .run-btn, .step-btn, .abort-btn, .palette-btn, .settings-btn,
    .pending-input button {
      min-height: 28px;
    }
    .pending-input button { min-width: 28px; }
  `;
  @property({ reflect: true }) placement: ComposerPlacement = 'floating';

  @state() private composing = false;
  @state() private textareaValue = '';
  @state() private mode: ComposerMode = DEFAULT_COMPOSER_MODE;
  @state() private contextRefs: string[] = [];
  @state() private decomposition: InputSegment[] = [];
  @state() private pendingProposal: ParserProposal | null = null;
  @state() private lastOutcome: Outcome | null = null;
  @state() private parseNote: string | null = null;
  @state() private showSuggestions = false;
  @state() private suggestionIndex = -1;
  @state() private suggestions: Suggestion[] = [];
  @state() private isDragging = false;
  @state() private position = { x: 0, y: 0 };
  @state() private isOpen = false;
  @state() private webllmAvailable = false;

  #unsubs: Array<() => void> = [];
  #dragStart = { x: 0, y: 0 };
  #positionStart = { x: 0, y: 0 };

  private get docked(): boolean {
    return this.placement === 'docked';
  }

  /** A docked sibling in the same tree owns focus/prefill (one visible response). */
  private hasDockedInstance(): boolean {
    const selector = 'senars-composer[placement="docked"]';
    const root = this.getRootNode() as { querySelector?: (s: string) => unknown };
    if (root.querySelector?.(selector)) return true;
    return document.querySelector(selector) !== null;
  }

  override connectedCallback() {
    super.connectedCallback();
    this.watch($graphNodes);
    this.watch($workspaceGraph);
    if (this.docked) {
      this.watch($connectionState);
      this.watch($controlMode);
      this.watchWith($reasoningRunning, (running) => {
        if (!running) this.flushPendingInput();
      });
      this.watch($pendingInput);
      this.watch($runTerminations);
      this.watch($lmProvider);
      this.watch($webllmAvailable);
      this.webllmAvailable = 'gpu' in navigator;
      refreshLmStatus();
    }
    this.watchWith($capabilities, (capabilities) => {
      if (!availableComposerModes(capabilities).some((m) => m.id === this.mode)) {
        this.mode = DEFAULT_COMPOSER_MODE;
      }
      if (this.docked) this.requestUpdate();
    });
    this.#unsubs = [
      eventBus.on('composer:focus', this.onComposerFocus),
      eventBus.on('composer:open', this.onComposerOpen),
      eventBus.on('composer:mode', this.onComposerMode),
      eventBus.on('composer:prefill', this.onComposerPrefill),
      eventBus.on('overlay:close', ({ id }) => {
        if (id === 'composer' && !this.docked) this.close();
      }),
    ];
  }

  override disconnectedCallback() {
    for (const unsubscribe of this.#unsubs) unsubscribe();
    this.#unsubs = [];
    window.removeEventListener('mousemove', this.#onDragMove);
    window.removeEventListener('mouseup', this.#onDragEnd);
    super.disconnectedCallback();
  }

  private applyRefsMode(refs?: string[], mode?: string) {
    if (refs?.length) this.contextRefs = unique(refs);
    if (mode && availableComposerModes($capabilities.get()).some((m) => m.id === mode)) {
      this.mode = mode as ComposerMode;
    }
  }

  private onComposerFocus = ({ refs, mode }: { refs?: string[]; mode?: string }) => {
    if (!this.docked && this.hasDockedInstance()) return;
    this.applyRefsMode(refs, mode);
    if (this.docked) this.focusInput();
    else this.open();
  };

  private onComposerOpen = ({
    position,
  }: {
    position?: { x: number; y: number };
    anchor?: string;
  }) => {
    if (this.docked) return;
    if (position) this.position = position;
    this.open();
  };

  private onComposerMode = ({ mode }: { mode: string }) => {
    if (availableComposerModes($capabilities.get()).some((m) => m.id === mode)) {
      this.mode = mode as ComposerMode;
      this.decomposition = decomposeForMode(this.textareaValue, this.mode);
    }
  };

  private onComposerPrefill = ({
    content,
    mode,
    refs,
    submit,
  }: {
    content: string;
    mode?: string;
    refs?: string[];
    submit?: boolean;
  }) => {
    if (!this.docked && this.hasDockedInstance()) return;
    if (content) this.textareaValue = content;
    this.applyRefsMode(refs, mode);
    this.decomposition = decomposeForMode(this.textareaValue, this.mode);
    if (submit) {
      void this.sendMessage();
      return;
    }
    if (this.docked) this.focusInput();
    else this.open();
  };

  open(position?: { x: number; y: number }) {
    if (this.docked) {
      this.focusInput();
      return;
    }
    if (position) this.position = position;
    this.isOpen = true;
    this.style.left = `${this.position.x}px`;
    this.style.top = `${this.position.y}px`;
    this.requestUpdate();
    requestAnimationFrame(() => this.focusInput());
  }

  close() {
    if (!this.docked) this.isOpen = false;
    this.textareaValue = '';
    this.contextRefs = [];
    this.decomposition = [];
    this.composing = false;
    this.showSuggestions = false;
    this.requestUpdate();
  }

  toggle(position?: { x: number; y: number }) {
    if (!this.docked && this.isOpen) this.close();
    else this.open(position);
  }

  focusInput = () => {
    requestAnimationFrame(() => {
      const ta = this.shadowRoot?.querySelector('textarea');
      (ta as HTMLTextAreaElement | undefined)?.focus();
    });
  };
  override render() {
    if (!this.docked && !this.isOpen) return html``;

    const tokens = estimateTokens(this.textareaValue);
    const hasContent = !!this.textareaValue.trim();
    const canHistoryUp = inputHistory.length > 0;
    const graph = $workspaceGraph.get();
    const contexts = this.contextRefs.map((id) => ({ id, block: graph.blocks.get(id) }));

    const inputBlock = html`
      <div class="input-wrapper">
        ${
          this.showSuggestions
            ? html`
          <div class="suggestions">
            ${this.suggestions.map(
              (s, i) => html`
              <div class="suggestion ${classMap({ selected: i === this.suggestionIndex })}"
                @mousedown=${() => this.applySuggestion(s)}
                @mouseenter=${() => (this.suggestionIndex = i)}>
                <span class="suggestion-type">${s.type}</span>
                <span>${s.label}</span>
              </div>`
            )}
          </div>`
            : ''
        }
        ${
          contexts.length
            ? html`<div class="contexts">
            <span class="context-label">↳ Context</span>
            ${contexts.map(
              ({ id, block }) => html`<span class="context">
                <span class="context-title">${block?.title ?? block?.text ?? id}</span>
                <button
                  class="context-clear"
                  title="Remove context"
                  @click=${() => (this.contextRefs = this.contextRefs.filter((ref) => ref !== id))}
                >×</button>
              </span>`
            )}
          </div>`
            : ''
        }
        <textarea
          class="chat-input"
          placeholder=${COMPOSER_MODE_CATALOG[this.mode]?.hint}
          .value=${this.textareaValue}
          @keydown=${this.onKeyDown}
          @focus=${() => (this.composing = true)}
          @blur=${() => {
            this.composing = false;
            setTimeout(() => {
              this.showSuggestions = false;
            }, 200);
          }}
          @input=${this.onInput}
        ></textarea>
        ${
          this.decomposition.length > 1 ||
          (this.decomposition[0] !== undefined && this.decomposition[0].kind !== 'claim')
            ? html`<div class="decomposition" aria-label="Extracted input structure">
              ${this.decomposition.map(
                (segment) => html`<span class="segment" data-kind=${segment.kind}>
                  <span class="segment-kind">${segment.kind}</span>${segment.text}
                </span>`
              )}
            </div>`
            : ''
        }
        ${
          this.pendingProposal
            ? html`<div class="parser-proposal" data-action="parser-proposal">
                <span class="parser-provenance">
                  ${this.pendingProposal.provenance.parserLabel} ·
                  ${Math.round(this.pendingProposal.confidence * 100)}%
                </span>
                <code>${this.pendingProposal.text}</code>
                <button type="button" data-action="confirm-proposal" @click=${() => void this.confirmProposal()}>
                  Admit
                </button>
                <button type="button" data-action="dismiss-proposal" @click=${() => (this.pendingProposal = null)}>
                  Dismiss
                </button>
              </div>`
            : ''
        }
        ${
          this.parseNote
            ? html`<div class="parser-provenance" data-action="parser-status">${this.parseNote}</div>`
            : ''
        }
        ${
          this.lastOutcome && this.lastOutcome.status !== 'pending'
            ? html`<div class="outcome" data-action="outcome" data-status=${this.lastOutcome.status} role="status">
                <span>${this.lastOutcome.message}</span>
                ${this.lastOutcome.cause ? html`<span class="outcome-cause">${this.lastOutcome.cause}</span>` : ''}
                ${this.lastOutcome.remedy ? html`<span class="outcome-cause">${this.lastOutcome.remedy}</span>` : ''}
              </div>`
            : ''
        }
        <div class="composer-footer">
          <div class="modes" role="group" aria-label="Composer mode">
            ${availableComposerModes($capabilities.get()).map(
              (mode) => html`<button
                data-mode=${mode.id}
                aria-pressed=${this.mode === mode.id}
                @click=${() => this.setMode(mode.id as ComposerMode)}
              >${mode.label}</button>`
            )}
          </div>
          <span class="token-count">~${tokens}/4096 tokens</span>
        </div>
      </div>
    `;

    const actions = html`
      <div class="actions">
        <button class="action-btn" @click=${() => {
          if (canHistoryUp) {
            historyIndex = Math.max(0, historyIndex - 1);
            this.textareaValue = inputHistory[historyIndex] ?? '';
          }
        }} ?disabled=${!canHistoryUp} title="History">
          <s-icon name="history" size="12"></s-icon>
        </button>
        <button class="send-btn" @click=${this.sendMessage} ?disabled=${!hasContent}>
          <s-icon name="send" size="14"></s-icon>
          <span style="margin-left:4px">Send</span>
        </button>
      </div>
    `;

    if (!this.docked) {
      return html`
        <div class="composer ${this.isDragging ? 'dragging' : ''}">
          <div class="composer-header">
            <div class="drag-handle" title="Drag to move" @mousedown=${this.#onDragStart}>
              <s-icon name="more" size="14"></s-icon>
            </div>
            <span class="composer-title">Composer</span>
            <button class="composer-close" @click=${this.close} aria-label="Close composer">
              <s-icon name="closeX" size="14"></s-icon>
            </button>
          </div>
          ${inputBlock}
          ${actions}
        </div>
      `;
    }

    const connectionState = $connectionState.get();
    const controlMode = $controlMode.get();
    const reasoningRunning = $reasoningRunning.get();
    const pendingInput = $pendingInput.get();
    const terminations = $runTerminations.get();
    const provider = $lmProvider.get();
    const modelConfigured = provider.available && provider.id !== 'unknown';
    const isWebLLM = provider.id === 'webllm';
    const showRunLocally = this.webllmAvailable && !$webllmActive.get() && !isWebLLM;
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
      <div class="bar">
        <div class="composer-row">
          ${inputBlock}
          ${actions}
        </div>
        <div class="status-row">
          <div class="status-cluster">
            <div class="status-item">
              <span class="status-dot ${connectionState}"></span>
              <span>${connectionState}</span>
            </div>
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
              ${
                controlMode
                  ? html`
                    ${
                      narsBackend.caps.canRun
                        ? html`<button
                          class="run-btn"
                          ?disabled=${reasoningRunning}
                          @click=${() => dispatchCommand('reasoning.run')}
                          title="Run the reasoner"
                        >
                          <s-icon name="play" size="12"></s-icon>
                          <span style="margin-left:4px">Run</span>
                        </button>`
                        : ''
                    }
                    ${
                      narsBackend.caps.canStep
                        ? html`<button
                          class="step-btn"
                          @click=${() => dispatchCommand('reasoning.step')}
                          title="Step one reasoning cycle"
                        >
                          <s-icon name="stepForward" size="12"></s-icon>
                          <span style="margin-left:4px">Step</span>
                        </button>`
                        : ''
                    }
                    ${
                      reasoningRunning
                        ? html`<button
                          class="abort-btn"
                          @click=${() => dispatchCommand('reasoning.abort')}
                          title="Abort reasoning run"
                        >
                          <s-icon name="abort" size="12"></s-icon>
                          <span style="margin-left:4px">Abort</span>
                        </button>`
                        : ''
                    }
                    ${
                      terminations.length
                        ? html`<span
                          class="run-termination"
                          title=${terminations.map((t) => `${t.scope}: ${t.reason}`).join(' · ')}
                        >
                          <s-icon name="warning" size="10"></s-icon>
                          ${terminations[0]?.scope}
                        </span>`
                        : ''
                    }
                  `
                  : ''
              }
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
            <button class="palette-btn" @click=${() => dispatchCommand('overlay.palette')} title="Command palette (⌘K)">
              <s-icon name="palette" size="14"></s-icon>
            </button>
            <button class="settings-btn" @click=${() => dispatchCommand('overlay.settings')} title="Settings">
              <s-icon name="settings" size="14"></s-icon>
            </button>
          </div>
        </div>
      </div>
    `;
  }
  #onDragStart = (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (!target.closest('.drag-handle') && !target.closest('.composer-header')) return;

    e.preventDefault();
    this.isDragging = true;
    this.#dragStart = { x: e.clientX, y: e.clientY };
    this.#positionStart = { ...this.position };
    this.style.cursor = 'grabbing';
    window.addEventListener('mousemove', this.#onDragMove);
    window.addEventListener('mouseup', this.#onDragEnd);
  };

  #onDragMove = (e: MouseEvent) => {
    if (!this.isDragging) return;
    const dx = e.clientX - this.#dragStart.x;
    const dy = e.clientY - this.#dragStart.y;
    this.position = {
      x: this.#positionStart.x + dx,
      y: this.#positionStart.y + dy,
    };
    this.style.left = `${this.position.x}px`;
    this.style.top = `${this.position.y}px`;
  };

  #onDragEnd = () => {
    this.isDragging = false;
    this.style.cursor = '';
    window.removeEventListener('mousemove', this.#onDragMove);
    window.removeEventListener('mouseup', this.#onDragEnd);
  };

  private autoResize(ta: HTMLTextAreaElement) {
    const max = this.docked ? 120 : 200;
    ta.style.height = '44px';
    ta.style.height = `${Math.min(ta.scrollHeight, max)}px`;
  }

  private getSuggestions(text: string): Suggestion[] {
    const cursor =
      (this.shadowRoot?.querySelector('textarea') as HTMLTextAreaElement)?.selectionStart ??
      text.length;
    const before = text.slice(0, cursor);

    const slashMatch = before.match(/(^|\s)(\/\w*)$/);
    const slashPrefix = slashMatch?.[2];
    if (slashPrefix) {
      const query = slashPrefix.toLowerCase();
      return SLASH_COMMANDS.filter((c) => c.id.startsWith(query)).map((c) => ({
        id: c.id,
        label: c.label,
        type: 'slash' as const,
      }));
    }

    const atMatch = before.match(/(^|\s)(@\w*)$/);
    const atPrefix = atMatch?.[2];
    if (atPrefix) {
      const query = atPrefix.slice(1).toLowerCase();
      const nodes = $graphNodes.get();
      return [...nodes.entries()]
        .filter(
          ([_, n]) =>
            n && (n.label?.toLowerCase().includes(query) || n.term?.toLowerCase().includes(query))
        )
        .slice(0, 10)
        .map(([id, n]) => ({ id, label: n.term ?? n.label ?? id, type: 'mention' as const }));
    }

    return [];
  }

  private applySuggestion(sug: Suggestion) {
    const ta = this.shadowRoot?.querySelector('textarea') as HTMLTextAreaElement;
    const cursor = ta?.selectionStart ?? this.textareaValue.length;
    const before = this.textareaValue.slice(0, cursor);
    const prefix =
      sug.type === 'slash'
        ? before.replace(/\/\w*$/, sug.id)
        : before.replace(/@\w*$/, `@${sug.label} `);
    this.textareaValue = prefix + this.textareaValue.slice(cursor);
    this.showSuggestions = false;
    this.suggestions = [];
    requestAnimationFrame(() => {
      if (ta) {
        ta.focus();
        this.autoResize(ta);
      }
    });
  }

  private setMode(mode: ComposerMode) {
    this.mode = mode;
    this.decomposition = decomposeForMode(this.textareaValue, mode);
  }

  private flushPendingInput(): void {
    const pending = $pendingInput.get();
    if (!pending) return;
    $pendingInput.set(null);
    void this.processInput(pending, this.mode, this.contextRefs);
  }

  private clearInput(): void {
    this.textareaValue = '';
    this.contextRefs = [];
    this.decomposition = [];
    this.composing = false;
    this.showSuggestions = false;
    if (!this.docked) this.isOpen = false;
  }

  private async sendMessage(): Promise<void> {
    const content = this.textareaValue.trim();
    if (!content) return;
    if ($reasoningRunning.get()) {
      $pendingInput.set(content);
      this.textareaValue = '';
      this.decomposition = [];
      return;
    }
    inputHistory.push(content);
    if (inputHistory.length > MAX_HISTORY) inputHistory.shift();
    historyIndex = inputHistory.length;

    const mode = this.mode;
    const refs = this.contextRefs;
    this.clearInput();
    await this.processInput(content, mode, refs);
  }

  private async processInput(
    content: string,
    mode: ComposerMode,
    refs: string[]
  ): Promise<void> {
    this.parseNote = 'Parsing…';
    this.pendingProposal = null;
    const resolution = await parseInput(content, { mode });
    this.parseNote = null;

    if (resolution.status === 'needs-confirmation' && resolution.proposal) {
      this.pendingProposal = resolution.proposal;
      this.textareaValue = content;
      this.contextRefs = refs;
      this.decomposition = decomposeForMode(content, mode);
      return;
    }
    if (resolution.status !== 'accepted' || !resolution.proposal) {
      this.recordUnparsed(content, resolution);
      return;
    }
    await this.submitProposal(resolution.proposal, content, refs);
  }

  private async confirmProposal(): Promise<void> {
    const proposal = this.pendingProposal;
    if (!proposal) return;
    const original = this.textareaValue.trim() || proposal.text;
    const refs = this.contextRefs;
    this.pendingProposal = null;
    this.clearInput();
    await this.submitProposal(proposal, original, refs);
  }

  private async submitProposal(
    proposal: ParserProposal,
    originalText: string,
    refs: string[]
  ): Promise<void> {
    const controlMode =
      proposal.taskType === 'question' ? 'question' : proposal.taskType === 'goal' ? 'goal' : 'belief';
    const userMode = controlMode === 'belief' ? 'believe' : controlMode;
    const outcomeId = newOutcomeId('submit');
    const taskEntryId = `task:${outcomeId}`;
    addTaskEntry({
      id: taskEntryId,
      taskType: proposal.taskType,
      text: proposal.text,
      correlationId: outcomeId,
    });
    addUserMessage(originalText, userMode, refs);

    const result = await submitReasoningTask({ term: proposal.text, mode: controlMode }, 'composer', outcomeId);
    resolveTaskEntry(
      taskEntryId,
      result.ok ? 'admitted' : 'refused',
      result.ok ? undefined : { reason: result.message, remedy: 'Inspect the refusal or retry the submission.' }
    );
    this.lastOutcome = outcomeFor(outcomeId) ?? null;
    this.parseNote = `Parser: ${proposal.provenance.parserLabel} · ${Math.round(proposal.confidence * 100)}%`;

    if (result.ok) {
      if (controlMode === 'question') {
        const answer = result.answer?.answer ?? '(no answer was derived)';
        const { frequency, confidence } = result.answer ?? {};
        const truth =
          frequency !== undefined && confidence !== undefined
            ? ` (f=${frequency.toFixed(2)}, c=${confidence.toFixed(2)})`
            : '';
        addAgentMessage(`${answer}${truth}`, userMode);
      } else {
        addAgentMessage(controlMode === 'goal' ? 'Goal accepted' : 'Belief accepted', userMode);
      }
      return;
    }
    addAgentMessage(result.message ?? 'The engine rejected that.', userMode);
  }

  private recordUnparsed(content: string, resolution: ParseResolution): void {
    const outcomeId = newOutcomeId('unparsed');
    const entry = addUnparsedEntry({
      text: content,
      reason: resolution.reason ?? 'No parser could formalize this input.',
      attempts: resolution.attempts,
      template: resolution.template,
      correlationId: outcomeId,
    });
    this.lastOutcome = recordOutcome({
      id: outcomeId,
      intent: 'parser.parse',
      status: 'unparsed',
      pane: 'composer',
      message: entry.reason,
      cause: `Parser chain: ${resolution.attempts.map((attempt) => `${attempt.parserId}=${attempt.status}`).join(', ')}`,
      remedy: entry.template
        ? `Edit or send the suggested Narsese template: ${entry.template}`
        : 'Use Narsese syntax or configure an LM provider.',
      retry: 'composer.prefill',
      correlationId: entry.id,
    });
    this.parseNote = `Unparsed · ${resolution.attempts.length} parser attempt(s)`;
  }

  private onInput(e: Event) {
    const ta = e.target as HTMLTextAreaElement;
    this.textareaValue = ta.value;
    if (this.pendingProposal) this.pendingProposal = null;
    this.parseNote = null;
    this.decomposition = decomposeForMode(ta.value, this.mode);
    this.autoResize(ta);

    const suggestions = this.getSuggestions(ta.value);
    this.showSuggestions = suggestions.length > 0;
    this.suggestions = suggestions;
    this.suggestionIndex = -1;
  }

  private onKeyDown(e: KeyboardEvent) {
    const ta = e.target as HTMLTextAreaElement;

    if (e.key === 'Enter' && !e.shiftKey && !this.showSuggestions) {
      e.preventDefault();
      this.sendMessage();
      return;
    }

    if (e.key === 'Escape') {
      if (this.showSuggestions) {
        this.showSuggestions = false;
        this.suggestions = [];
        return;
      }
      ta.blur();
      if (!this.docked) this.close();
      return;
    }

    if (this.showSuggestions) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        this.suggestionIndex = Math.min(this.suggestionIndex + 1, this.suggestions.length - 1);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        this.suggestionIndex = Math.max(this.suggestionIndex - 1, -1);
        return;
      }
      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault();
        if (this.suggestionIndex >= 0 && this.suggestionIndex < this.suggestions.length) {
          const sug = this.suggestions[this.suggestionIndex];
          if (sug) this.applySuggestion(sug);
        }
        return;
      }
    }

    if (e.key === 'ArrowUp' && !ta.value) {
      e.preventDefault();
      if (historyIndex > 0) {
        historyIndex--;
        this.textareaValue = inputHistory[historyIndex] ?? '';
        requestAnimationFrame(() => this.autoResize(ta));
      }
      return;
    }

    if (e.key === 'ArrowDown' && !ta.value && historyIndex < inputHistory.length - 1) {
      e.preventDefault();
      historyIndex++;
      this.textareaValue = inputHistory[historyIndex] ?? '';
      requestAnimationFrame(() => this.autoResize(ta));
      return;
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'senars-composer': SenarsComposer;
  }
}

registerCommand({
  id: 'composer.focus',
  title: 'Focus composer',
  group: 'Compose',
  keywords: 'input ask type message mode',
  run: (args) =>
    eventBus.emit('composer:focus', {
      refs: args?.refs as string[] | undefined,
      mode: args?.mode as string | undefined,
    }),
});

registerCommand({
  id: 'composer.open',
  title: 'Open composer at position',
  group: 'Compose',
  keywords: 'composer open position',
  run: (args) =>
    eventBus.emit('composer:open', {
      position: args?.position as { x: number; y: number } | undefined,
      anchor: args?.anchor as string | undefined,
    }),
  parse: (args) => ({
    position: args?.position as { x: number; y: number } | undefined,
    anchor: args?.anchor as string | undefined,
  }),
});

registerCommand({
  id: 'composer.close',
  title: 'Close composer',
  group: 'Compose',
  keywords: 'composer close dismiss',
  run: () => {
    const root = document.querySelector('app-layout')?.shadowRoot ?? document;
    const composer = root.querySelector<SenarsComposer>('senars-composer[placement="floating"]');
    composer?.close();
  },
});



