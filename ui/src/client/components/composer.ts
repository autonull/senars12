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
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { estimateTokens } from '../../shared/index';
import { BaseComponent } from '../core/base-component';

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
  $webllmAvailable,
  $workspaceGraph,
  availableComposerModes,
  COMPOSER_MODE_CATALOG,
  type ComposerMode,
  DEFAULT_COMPOSER_MODE,
  decomposeForMode,
  eventBus,
  type InputSegment,
  type Outcome,
  type ParseResolution,
  type ParserProposal,
  parseInput,
  registerCommand,
} from '../core/index';
import { refreshLmStatus } from '../core/lm-transport';
import { dispatchSlashCommand } from '../core/slash-commands';
import { renderComposerActions, renderModeControls } from './composer/controls';
import { renderInputEditor } from './composer/input';
import { renderOutcome, renderParserProposal, renderParserStatus } from './composer/parser-status';
import { renderComposerStatusRow } from './composer/status-row';
import { composerStyles } from './composer/styles';
import { recordUnparsedComposerInput, submitComposerProposal } from './composer/submission';
import { applySuggestionToText, type Suggestion, suggestionsFor } from './composer/suggestions';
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
  static override styles = composerStyles;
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

    return html`
      <div class="bar">
        <div class="composer-row">${inputBlock} ${parserStatus} ${footer} ${actions}</div>
        ${renderComposerStatusRow({ webllmAvailable: this.webllmAvailable })}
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
        this.parseNote =
          result.message ??
          (result.ok ? `Command: ${content.split(/\s+/)[0]}` : 'Command unavailable');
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
    const { outcome, note } = await submitComposerProposal(
      proposal,
      originalText,
      refs,
      alternatives
    );
    this.lastOutcome = outcome;
    this.parseNote = note;
  }

  private recordUnparsed(content: string, resolution: ParseResolution): void {
    const { outcome, note } = recordUnparsedComposerInput(content, resolution);
    this.lastOutcome = outcome;
    this.parseNote = note;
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
