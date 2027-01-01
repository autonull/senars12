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
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { estimateTokens } from '../../shared/index';
import { BaseComponent } from '../core/base-component';
import { dispatchCommand } from '../core/commands';
import {
  COMPOSER_DRAFT_ID,
  draftEntryFor,
  removeDraftEntry,
  saveDraftEntry,
} from '../core/document';
import {
  $capabilities,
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
  addTaskEntry,
  addUnparsedEntry,
  addUserMessage,
  availableComposerModes,
  COMPOSER_MODE_CATALOG,
  type ComposerMode,
  capabilityGate,
  DEFAULT_COMPOSER_MODE,
  decomposeForMode,
  eventBus,
  type InputSegment,
  narsBackend,
  newOutcomeId,
  type Outcome,
  outcomeFor,
  type ParseResolution,
  type ParserProposal,
  parseInput,
  providerLabel,
  recordOutcome,
  registerCommand,
  resolveTaskEntry,
  submitReasoningTask,
} from '../core/index';
import { refreshLmStatus, switchLmProvider } from '../core/lm-transport';
import { renderComposerActions, renderModeControls, renderRunControls } from './composer/controls';
import { renderInputEditor } from './composer/input';
import { renderOutcome, renderParserProposal, renderParserStatus } from './composer/parser-status';
import { applySuggestionToText, type Suggestion, suggestionsFor } from './composer/suggestions';
import { dispatchSlashCommand } from '../core/slash-commands';
import { observePaneVisibility } from './pane-visibility';
import './contradiction-badge';
import './outcome-markers';
import './primitives/icon';

export type ComposerPlacement = 'docked' | 'floating';

const MAX_HISTORY = 50;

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
    /* Docked: the composer cell spans the pane width — use it instead of
       centering a 900px column with dead margins on both sides. */
    :host([placement='docked']) .bar {
      max-width: none;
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
      background: var(--colors-semantic-bg-panel);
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
      /* Own line: with basis 0% the input collapses against the nowrap mode
         pills in narrow/wide containers alike (mission docked cell). */
      flex: 1 1 100%; min-width: 0;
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
      /* No transition at all: auto-grow height sets would lag, and headless
         screenshot capture froze transitional widths into visual baselines. */
      transition: none;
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
    /* Docked: share the row with the send action; mode pills scroll rather
       than wrapping into a second line at medium pane widths. */
    :host([placement='docked']) .composer-footer {
      flex: 1 1 0; min-width: 0; flex-wrap: nowrap; justify-content: flex-start;
    }
    .modes {
      display: flex; gap: var(--spacing-scale-1); flex-wrap: nowrap;
      min-width: 0; overflow-x: auto; scrollbar-width: thin;
    }
    .modes button {
      flex: none;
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
      font-size: var(--typography-scale-xs);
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
      font-size: var(--typography-scale-xs);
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
    .parser-candidates { display: flex; flex-direction: column; gap: var(--spacing-scale-1); width: 100%; }
    .parser-proposal .parser-candidate {
      display: flex; align-items: center; justify-content: space-between; gap: var(--spacing-scale-2);
      width: 100%; text-align: left; padding: var(--spacing-scale-1) var(--spacing-scale-2);
      border: 1px solid var(--colors-semantic-border-subtle);
      color: var(--colors-semantic-text-secondary);
    }
    .parser-proposal .parser-candidate[data-selected='true'] {
      border-color: var(--colors-semantic-focus-ring);
      color: var(--colors-semantic-text-primary);
      background: var(--colors-semantic-bg-panel-hover);
    }
    .parser-candidate span { color: var(--colors-semantic-text-muted); font-size: var(--typography-scale-xs); }
    .gate-verdict {
      align-self: flex-start;
      padding: 1px var(--spacing-scale-2);
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: 999px;
      font-family: var(--typography-fontFamilies-data);
      font-size: var(--typography-scale-xs);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .outcome[data-status='ok'] .gate-verdict { color: var(--colors-primitive-success); }
    .outcome[data-status='refused'] .gate-verdict,
    .outcome[data-status='error'] .gate-verdict,
    .outcome[data-status='unparsed'] .gate-verdict { color: var(--colors-primitive-error); }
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
      font-size: var(--typography-scale-xs);
      color: var(--colors-semantic-text-secondary);
      overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
    }
    .segment-kind {
      text-transform: uppercase; letter-spacing: 0.06em;
      font-size: var(--typography-scale-xs); color: var(--colors-semantic-text-muted);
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
      border-radius: var(--borderRadius-component-button);
      min-height: 28px;
      transition: var(--transitions-fast);
    }    .send-btn:hover { background: var(--colors-semantic-accent-primary-dim); }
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
      white-space: nowrap;
    }
    /* Docked: parser notes/outcomes own a row instead of crowding the mode pills. */
    :host([placement='docked']) .composer-row > .parser-provenance,
    :host([placement='docked']) .composer-row > .outcome,
    :host([placement='docked']) .composer-row > .parser-proposal {
      flex: 1 1 100%;
      min-width: 0;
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
      font-size: var(--typography-scale-xs);
      color: var(--colors-semantic-text-primary);
      background: color-mix(in srgb, var(--colors-primitive-accent-amber) 16%, transparent);
      border: 1px solid var(--colors-primitive-accent-amber);
    }
    .pending-input button {
      background: none; border: none; color: inherit; cursor: pointer; padding: 0 2px;
    }
    .provider-chip {
      padding: 1px var(--spacing-scale-2); border-radius: 999px;
      font-size: var(--typography-scale-xs); color: var(--colors-semantic-text-muted);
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
      background: var(--colors-semantic-bg-panel);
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
      background: var(--colors-semantic-bg-panel);
      color: var(--colors-semantic-text-primary);
    }
    .run-btn:disabled { opacity: 0.5; cursor: default; }
    .abort-btn {
      padding: var(--spacing-scale-1) var(--spacing-scale-3); border-radius: var(--borderRadius-component-button);
      font-size: var(--typography-scale-xs); font-family: var(--typography-fontFamilies-ui);
      background: var(--colors-primitive-error); color: var(--colors-semantic-text-on-accent);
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
    .status-more { position: relative; display: inline-flex; }
    .status-more > summary {
      display: inline-flex; align-items: center; justify-content: center;
      min-width: 28px; min-height: 28px; padding: 0 var(--spacing-scale-2);
      list-style: none; cursor: pointer; border-radius: var(--borderRadius-component-button);
      color: var(--colors-semantic-text-muted); border: 1px solid transparent;
    }
    .status-more > summary::-webkit-details-marker { display: none; }
    .status-more > summary:hover { color: var(--colors-semantic-text-primary); border-color: var(--colors-semantic-border-default); }
    .status-more > summary:focus-visible { outline: 2px solid var(--colors-semantic-focus-ring); outline-offset: 1px; }
    .status-menu {
      position: absolute; right: 0; bottom: calc(100% + 4px); z-index: var(--zIndex-layers-panel);
      display: flex; flex-direction: column; gap: 2px; min-width: 150px;
      padding: var(--spacing-scale-1);
      background: var(--colors-semantic-bg-panel-solid);
      border: 1px solid var(--colors-semantic-border-default);
      border-radius: var(--borderRadius-component-panel);
      box-shadow: var(--shadows-panel);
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
  @state() private pendingProposals: readonly ParserProposal[] = [];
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
  #stopVisibility?: () => void;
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
    this.#stopVisibility = observePaneVisibility(this, 'composer');
    if (this.docked) {
      const draft = draftEntryFor(COMPOSER_DRAFT_ID);
      if (draft && draft.text && !this.textareaValue) {
        this.textareaValue = draft.text;
        this.contextRefs = [...(draft.refs ?? [])];
        this.decomposition = decomposeForMode(draft.text, this.mode);
      }
    }
    if (this.docked) {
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
    this.#stopVisibility?.();
    this.#stopVisibility = undefined;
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
    this.persistDraft();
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
    const contexts = this.contextRefs.map((id) => ({
      id,
      title: graph.blocks.get(id)?.title ?? graph.blocks.get(id)?.text ?? id,
    }));

    const inputBlock = renderInputEditor({
      textareaValue: this.textareaValue,
      placeholder: COMPOSER_MODE_CATALOG[this.mode]?.hint ?? '',
      showSuggestions: this.showSuggestions,
      suggestions: this.suggestions,
      suggestionIndex: this.suggestionIndex,
      contexts,
      decomposition: this.decomposition,
      onInput: (event) => this.onInput(event),
      onKeyDown: (event) => this.onKeyDown(event),
      onFocus: () => (this.composing = true),
      onBlur: () => {
        this.composing = false;
        setTimeout(() => {
          this.showSuggestions = false;
        }, 200);
      },
      onApplySuggestion: (suggestion) => this.applySuggestion(suggestion),
      onHoverSuggestion: (index) => (this.suggestionIndex = index),
      onRemoveContext: (id) => {
        this.contextRefs = this.contextRefs.filter((ref) => ref !== id);
        this.persistDraft();
      },
    });

    const parserStatus = html`
      ${
        this.pendingProposal
          ? renderParserProposal({
              proposal: this.pendingProposal,
              proposals: this.pendingProposals,
              onSelect: (proposal) => (this.pendingProposal = proposal),
              onConfirm: () => void this.confirmProposal(),
              onDismiss: () => {
                this.pendingProposal = null;
                this.pendingProposals = [];
              },
            })
          : nothing
      }
      ${renderParserStatus(this.parseNote)} ${renderOutcome(this.lastOutcome)}
    `;

    const footer = html`
      <div class="composer-footer">
        ${renderModeControls({
          modes: availableComposerModes($capabilities.get()),
          activeMode: this.mode,
          onSelect: (mode) => this.setMode(mode as ComposerMode),
        })}
        ${tokens > 0 ? html`<span class="token-count">~${tokens}/4096 tokens</span>` : nothing}
      </div>
    `;

    const actions = renderComposerActions({
      hasContent,
      canHistoryUp,
      onHistory: () => {
        if (!canHistoryUp) return;
        historyIndex = Math.max(0, historyIndex - 1);
        this.textareaValue = inputHistory[historyIndex] ?? '';
        this.persistDraft();
      },
      onSend: () => void this.sendMessage(),
    });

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
          ${inputBlock} ${parserStatus} ${footer} ${actions}
        </div>
      `;
    }

    const controlMode = $controlMode.get();
    const reasoningRunning = $reasoningRunning.get();
    const pendingInput = $pendingInput.get();
    const terminations = $runTerminations.get();
    const provider = $lmProvider.get();
    const modelConfigured = provider.available && provider.id !== 'unknown';
    const isWebLLM = provider.id === 'webllm';
    const reasoningEnabled = capabilityGate('reasoning');
    const lmEnabled = capabilityGate('language') || capabilityGate('lmTranslator');
    const showRunLocally = lmEnabled && this.webllmAvailable && !$webllmActive.get() && !isWebLLM;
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
        <div class="composer-row">${inputBlock} ${parserStatus} ${footer} ${actions}</div>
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
    return suggestionsFor(text, cursor, $graphNodes.get());
  }

  private applySuggestion(sug: Suggestion) {
    const ta = this.shadowRoot?.querySelector('textarea') as HTMLTextAreaElement;
    const cursor = ta?.selectionStart ?? this.textareaValue.length;
    this.textareaValue = applySuggestionToText(this.textareaValue, cursor, sug);
    this.showSuggestions = false;
    this.suggestions = [];
    this.persistDraft();
    requestAnimationFrame(() => {
      if (ta) {
        ta.focus();
        this.autoResize(ta);
      }
    });
  }

  private persistDraft(): void {
    if (!this.docked) return;
    saveDraftEntry(COMPOSER_DRAFT_ID, this.textareaValue, this.contextRefs);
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
    if (this.docked) removeDraftEntry(COMPOSER_DRAFT_ID);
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

  private async processInput(content: string, mode: ComposerMode, refs: string[]): Promise<void> {
    if (content.startsWith('/')) {
      const result = dispatchSlashCommand(content);
      if (result.handled) {
        this.parseNote = result.message ?? (result.ok ? `Command: ${content.split(/\s+/)[0]}` : 'Command unavailable');
        return;
      }
    }
    this.parseNote = 'Parsing…';
    this.pendingProposal = null;
    this.pendingProposals = [];
    const resolution = await parseInput(content, { mode });
    this.parseNote = null;

    if (resolution.status === 'needs-confirmation' && resolution.proposal) {
      this.pendingProposal = resolution.proposal;
      this.pendingProposals = resolution.proposals;
      this.textareaValue = content;
      this.contextRefs = refs;
      this.decomposition = decomposeForMode(content, mode);
      return;
    }
    if (resolution.status !== 'accepted' || !resolution.proposal) {
      this.recordUnparsed(content, resolution);
      return;
    }
    await this.submitProposal(
      resolution.proposal,
      content,
      refs,
      Math.max(0, resolution.proposals.length - 1)
    );
  }

  private async confirmProposal(): Promise<void> {
    const proposal = this.pendingProposal;
    if (!proposal) return;
    const original = this.textareaValue.trim() || proposal.text;
    const refs = this.contextRefs;
    const alternatives = Math.max(0, this.pendingProposals.length - 1);
    this.pendingProposal = null;
    this.pendingProposals = [];
    this.clearInput();
    await this.submitProposal(proposal, original, refs, alternatives);
  }

  private async submitProposal(
    proposal: ParserProposal,
    originalText: string,
    refs: string[],
    alternatives = 0
  ): Promise<void> {
    const controlMode =
      proposal.taskType === 'question'
        ? 'question'
        : proposal.taskType === 'goal'
          ? 'goal'
          : 'belief';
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

    const result = await submitReasoningTask(
      { term: proposal.text, mode: controlMode },
      'composer',
      outcomeId
    );
    resolveTaskEntry(
      taskEntryId,
      result.ok ? 'admitted' : 'refused',
      result.ok
        ? undefined
        : { reason: result.message, remedy: 'Inspect the refusal or retry the submission.' }
    );
    this.lastOutcome = outcomeFor(outcomeId) ?? null;
    this.parseNote = `Parser: ${proposal.provenance.parserLabel} · ${Math.round(proposal.confidence * 100)}%${alternatives ? ` · ${alternatives} alternative${alternatives === 1 ? '' : 's'}` : ''}`;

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
    if (this.pendingProposals.length > 0) this.pendingProposals = [];
    this.parseNote = null;
    this.decomposition = decomposeForMode(ta.value, this.mode);
    this.autoResize(ta);

    const suggestions = this.getSuggestions(ta.value);
    this.showSuggestions = suggestions.length > 0;
    this.suggestions = suggestions;
    this.suggestionIndex = -1;
    this.persistDraft();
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
    const root = document.querySelector('s-app-shell')?.shadowRoot ?? document;
    const composer = root.querySelector<SenarsComposer>('senars-composer[placement="floating"]');
    composer?.close();
  },
});
