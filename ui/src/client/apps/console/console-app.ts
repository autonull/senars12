/**
 * Console — the system console app.
 *
 * A raw terminal-style interface for direct engine interaction, debugging,
 * and low-level inspection.
 */

import { type DerivationRecord, mintCognitiveEvent } from '@senars/schemas/index';
import { css, html, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { observePaneVisibility } from '../../components/pane-visibility';
import { FILTER_FACETS } from '../../core/filter-facets';
import { GRAPH_LAYER_FACETS } from '../../core/graph-layer-defs';
import { type AppDescriptor, defineApp } from '../../framework/app';
import { defineBundle } from '../../framework/bundle';
import type { Composition } from '../../framework/composition';
import type { SurfaceDescriptor } from '../../framework/surface';
import { projectWorkspaceGraph } from '../../kernel/domain';
import {
  $activeLens,
  $activity,
  $cognitiveEvents,
  $graphLayer,
  $workspaceGraph,
  BaseComponent,
  narsBackend,
  trackControlResult,
} from '../../kernel/index';
import { LENS_FACETS } from '../../utils/lens-catalog';

type LogEntry = {
  id: string;
  type: 'input' | 'output' | 'event' | 'error' | 'info';
  text: string;
  timestamp: number;
};

/** The Console app surface — mounted in the viewport. */
@customElement('console-surface')
export class ConsoleSurface extends BaseComponent {
  static override styles = css`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      background: var(--colors-semantic-bg-base);
      color: var(--colors-semantic-text-primary);
      font-family: var(--typography-fontFamilies-data, monospace);
    }
    .app {
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    .viewport {
      flex: 1;
      overflow-y: auto;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .log-entry {
      display: flex;
      gap: 8px;
      padding: 2px 0;
      line-height: 1.5;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .log-entry .timestamp {
      color: var(--colors-semantic-text-muted);
      font-size: 11px;
      min-width: 80px;
      flex-shrink: 0;
    }
    .log-entry .prefix {
      font-weight: 600;
      min-width: 60px;
      flex-shrink: 0;
    }
    .log-entry .prefix.input { color: var(--colors-cognitiveLens-belief-primary); }
    .log-entry .prefix.output { color: var(--colors-primitive-success); }
    .log-entry .prefix.event { color: var(--colors-cognitiveLens-contradiction-primary); }
    .log-entry .prefix.error { color: var(--colors-primitive-error); }
    .log-entry .prefix.info { color: var(--colors-semantic-text-muted); }
    .log-entry .text { flex: 1; }
    form {
      display: flex;
      gap: 8px;
      padding: 12px 16px;
      border-top: 1px solid var(--colors-semantic-border-subtle);
      background: var(--colors-semantic-bg-panel);
    }
    input {
      flex: 1;
      background: var(--colors-semantic-bg-panel-solid);
      color: var(--colors-semantic-text-primary);
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: 4px;
      padding: 8px 12px;
      font-size: 13px;
      font-family: inherit;
      outline: none;
    }
    input:focus {
      border-color: var(--colors-semantic-focus-ring);
    }
    button {
      background: var(--colors-semantic-accent-primary);
      color: var(--colors-semantic-text-on-accent);
      border: none;
      border-radius: 4px;
      padding: 0 16px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    button:disabled {
      opacity: 0.4;
      cursor: default;
    }
    .hint {
      padding: 8px 16px;
      font-size: 11px;
      color: var(--colors-semantic-text-muted);
      border-top: 1px solid var(--colors-semantic-border-subtle);
    }
    .hint code {
      background: var(--colors-semantic-accent-primary-subtle);
      padding: 1px 4px;
      border-radius: 2px;
    }
  `;

  @state() private log: LogEntry[] = [];
  @state() private draft = '';
  @state() private showEvents = true;
  private seenActivity = new Set<string>();
  #stopVisibility?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    this.#stopVisibility = observePaneVisibility(this, 'console');
    this.watch($cognitiveEvents);
    this.watchWith($activity, (entries) => {
      for (const entry of entries) {
        const key = `${entry.id}:${entry.status}:${entry.resolvedAt ?? entry.createdAt}`;
        if (this.seenActivity.has(key)) continue;
        this.seenActivity.add(key);
        if (entry.status === 'pending') continue;
        const detail = [entry.cause, entry.remedy].filter(Boolean).join(' · ');
        this.addLog(
          entry.status === 'ok' ? 'output' : 'error',
          `[${entry.intent}] ${entry.message}${detail ? ` — ${detail}` : ''}`
        );
      }
    });
    this.addLog('info', 'Console ready. Type Narsese or commands.');
    this.addLog('info', 'Commands: :run <n>, :step, :abort, :beliefs, :events on|off, :clear');
  }

  override disconnectedCallback(): void {
    this.#stopVisibility?.();
    this.#stopVisibility = undefined;
    super.disconnectedCallback();
  }

  private addLog(type: LogEntry['type'], text: string): void {
    this.log = [...this.log, { id: crypto.randomUUID(), type, text, timestamp: Date.now() }];
    if (this.log.length > 500) this.log = this.log.slice(-500);
    this.requestUpdate();
  }

  private formatTime(ts: number): string {
    const d = new Date(ts);
    return d.toLocaleTimeString([], {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      fractionalSecondDigits: 3,
    });
  }

  private async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    const text = this.draft.trim();
    if (!text) return;
    this.draft = '';
    this.addLog('input', text);

    // Handle console commands
    if (text.startsWith(':')) {
      await this.handleCommand(text.slice(1));
      return;
    }

    // Send to engine
    const control = narsBackend.control;
    if (!control) {
      this.addLog('error', 'No reasoning engine attached');
      return;
    }
    const mode = text.endsWith('?') ? 'question' : text.endsWith('!') ? 'goal' : 'belief';
    const intent =
      mode === 'question'
        ? 'reasoning.ask'
        : mode === 'goal'
          ? 'reasoning.add-goal'
          : 'reasoning.submit';
    const result = await trackControlResult(
      intent,
      'console',
      () => control.submit({ term: text, mode }),
      (r) =>
        mode === 'question'
          ? (r.answer?.answer ?? '(no answer was derived)')
          : `${mode === 'goal' ? '✓ goal' : '✓ belief'} accepted`,
      intent
    );
    if (!result.ok) {
      this.addLog('error', result.message ?? 'Engine rejected');
      return;
    }
    if (mode === 'question' && result.answer) {
      this.addLog(
        'output',
        `${result.answer.answer} [f=${result.answer.frequency?.toFixed(2)} c=${result.answer.confidence?.toFixed(2)}]`
      );
      if (result.answer.hasDerivation) this.addLog('event', 'Derivation recorded');
    } else {
      this.addLog('output', `${mode === 'goal' ? '✓ goal' : '✓ belief'} accepted`);
    }
  }

  private async handleCommand(cmd: string): Promise<void> {
    const parts = cmd.split(/\s+/);
    const name = parts[0];

    try {
      switch (name) {
        case 'run': {
          const engine = narsBackend.control;
          if (engine?.run) {
            this.addLog('info', 'Running...');
            await engine.run();
            this.addLog('output', 'Run complete');
          }
          break;
        }
        case 'step': {
          const engine = narsBackend.control;
          if (engine?.step) {
            await engine.step();
            this.addLog('output', 'Step complete');
          }
          break;
        }
        case 'abort': {
          const engine = narsBackend.control;
          if (engine?.abort) {
            await engine.abort();
          }
          this.addLog('output', 'Aborted');
          break;
        }
        case 'events': {
          const args = parts.slice(1);
          this.showEvents = args[0] !== 'off';
          this.addLog('info', `Events ${this.showEvents ? 'enabled' : 'disabled'}`);
          break;
        }
        case 'clear': {
          this.log = [];
          this.addLog('info', 'Cleared');
          break;
        }
        default:
          this.addLog('error', `Unknown command: ${name}`);
      }
    } catch (e: unknown) {
      this.addLog('error', (e as Error).message);
    }
  }

  protected override render(): TemplateResult {
    return html`
      <div class="app">
        <div class="viewport">
          ${this.log.map(
            (entry) => html`
            <div class="log-entry">
              <span class="timestamp">${this.formatTime(entry.timestamp)}</span>
              <span class="prefix ${entry.type}">${entry.type.toUpperCase()}</span>
              <span class="text">${entry.text}</span>
            </div>
          `
          )}
        </div>
        <form @submit=${this.onSubmit}>
          <input
            .value=${this.draft}
            @input=${(e: Event) => (this.draft = (e.target as HTMLInputElement).value)}
            placeholder="Narsese or :command…"
            autocomplete="off"
            spellcheck="false"
          />
          <button type="submit" ?disabled=${!this.draft.trim()}>Send</button>
        </form>
        <div class="hint">
          <code>:run [n]</code> cycles, <code>:step</code> one, <code>:abort</code>, <code>:beliefs</code>, <code>:events on|off</code>, <code>:clear</code>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'console-surface': ConsoleSurface;
  }
}

/** Console app surfaces — viewport surface. */
const consoleSurfaces: SurfaceDescriptor[] = [
  {
    id: 'console-surface',
    label: 'Console',
    title: 'System Console',
    icon: 'terminal',
    placement: 'viewport',
    tag: 'console-surface',
  },
];

/** Console's default composition — one content cell; the shell supplies the chrome. */
const consoleComposition: Composition = {
  id: 'console',
  name: 'Console',
  layout: 'auto',
  cells: [{ surface: 'console-surface' }],
  globals: {
    lens: 'belief',
    layer: 'both',
    shape: 'graph',
    mode: '2d',
    fit: 'legible',
    filter: 'all',
  },
};

/** Console app descriptor — one bundle of contributions plus the shell contract. */
export const CONSOLE_APP: AppDescriptor<'console'> = defineApp({
  bundle: defineBundle({
    id: 'console',
    name: 'Console',
    description: 'Raw engine interface — direct Narsese input, cycle control, belief inspection.',
    surfaces: {
      viewport: consoleSurfaces,
    },
  }),
  icon: 'terminal',
  composition: consoleComposition,
  defaultLens: 'belief',
  defaultGraphLayer: 'both',
  defaultCapabilityFilter: 'all',
  connection: {
    url: '/ws',
    reconnect: true,
  },
  capability: 'language',
});

/** The Console app id for registration and routing. */
export const CONSOLE_APP_ID = CONSOLE_APP.id;
