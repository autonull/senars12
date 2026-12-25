/**
 * Config editor & schema induction (I4/I5) — `/v1/config/{schemas,defaults/*,validate}`
 * plus `/v1/focus/schema/induce`: pick a schema, edit its JSON, validate
 * server-side, export/import the document. Schema induction can be assisted by
 * the browser-local WebLLM model (`@senars/ui-webllm`), loaded lazily so the
 * model code and weights download only when the assist is used. (Monaco is not
 * a ui dependency; this is a JSON textarea editor over the same validated
 * contract.)
 */
import { html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { defineSurface, SurfaceComponent } from '../../core/surface';
import { api, errorMessage, jsonText, panelStyles, parseJson } from './studio-api';

/** Schemas accepted by `POST /v1/config/validate`. */
const VALIDATABLE = ['app', 'bot', 'botProfile', 'lm', 'memory', 'narCore', 'agentOptions', 'contextOpts', 'criticality'] as const;

@customElement('s-config-editor')
export class SConfigEditor extends SurfaceComponent {
  static override styles = panelStyles;
  @state() private schemas: unknown = null;
  @state() private schema = 'app';
  @state() private text = '{}';
  @state() private result: unknown = null;
  @state() private induced: unknown = null;
  @state() private episodesText = '[]';
  @state() private assistPrompt = '';
  @state() private assistBusy = false;
  @state() private error = '';
  @state() private loaded = false;

  override connectedCallback(): void {
    super.connectedCallback();
    void this.refresh();
  }

  protected override surfaceState() {
    return this.loaded ? 'ready' : 'loading';
  }

  protected override surfaceApi() {
    return { schemas: () => this.schemas, result: () => this.result, refresh: () => this.refresh() };
  }

  private async call<T>(run: () => Promise<T>): Promise<T | undefined> {
    try {
      this.error = '';
      return await run();
    } catch (e) {
      this.error = errorMessage(e);
      return undefined;
    }
  }

  private async refresh(): Promise<void> {
    this.schemas = await this.call(() => api('/v1/config/schemas'));
    const defaultsPath = { app: 'app', narCore: 'nar-core' }[this.schema as 'app' | 'narCore'];
    if (defaultsPath) {
      const defaults = await this.call(() => api<unknown>(`/v1/config/defaults/${defaultsPath}`));
      if (defaults !== undefined) this.text = JSON.stringify(defaults, null, 2);
    }
    this.loaded = true;
    this.requestUpdate();
  }

  private async validate(): Promise<void> {
    const data = await this.call(async () => parseJson(this.text));
    if (data === undefined) return;
    this.result = await this.call(() => api('/v1/config/validate', { method: 'POST', body: JSON.stringify({ schema: this.schema, data }) }));
    this.requestUpdate();
  }

  private async induce(): Promise<void> {
    const episodes = await this.call(async () => parseJson(this.episodesText));
    if (episodes === undefined) return;
    this.induced = await this.call(() => api('/v1/focus/schema/induce', { method: 'POST', body: JSON.stringify({ episodes }) }));
    this.requestUpdate();
  }

  /** Draft induction episodes from a description with the browser-local LLM. */
  private async assistInduction(): Promise<void> {
    const description = this.assistPrompt.trim();
    if (!description) {
      this.error = 'Describe the events to turn into episodes first.';
      this.requestUpdate();
      return;
    }
    this.assistBusy = true;
    try {
      const { createWebLLMModel } = await import('@senars/ui-webllm/webllm');
      const model = createWebLLMModel();
      const result = await model.doGenerate({
        prompt: [
          {
            role: 'system',
            content:
              'You convert a natural-language description of observed events into a JSON array of induction episodes. Reply with JSON only — an array of objects with "term" (Narsese string), "truth" ({f,c}), and optional "ts" (epoch ms). No prose.',
          },
          { role: 'user', content: [{ type: 'text', text: description }] },
        ],
        temperature: 0.2,
        maxOutputTokens: 512,
      });
      const text = result.content
        .map((part) => (part.type === 'text' ? part.text : ''))
        .join('')
        .trim();
      const jsonStart = text.indexOf('[');
      const jsonEnd = text.lastIndexOf(']');
      const json = jsonStart >= 0 && jsonEnd > jsonStart ? text.slice(jsonStart, jsonEnd + 1) : text;
      this.episodesText = JSON.stringify(parseJson(json), null, 2);
      this.error = '';
    } catch (e) {
      this.error = errorMessage(e);
    } finally {
      this.assistBusy = false;
      this.requestUpdate();
    }
  }

  private exportText(): void {
    const body = `# config:${this.schema}\n${this.text}`;
    const url = URL.createObjectURL(new Blob([body], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `senars-config-${this.schema}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  private importText(): void {
    const parsed = this.text.startsWith('#') ? this.text.slice(this.text.indexOf('\n') + 1) : this.text;
    try {
      this.text = JSON.stringify(parseJson(parsed), null, 2);
      this.error = '';
    } catch (e) {
      this.error = errorMessage(e);
    }
    this.requestUpdate();
  }

  protected override renderLoading() {
    return html`<div class="body muted">Loading config schemas…</div>`;
  }

  protected override renderBody() {
    return html`
      <div class="head"><strong>Config Editor</strong>
        <select @change=${(e: Event) => { this.schema = (e.target as HTMLSelectElement).value; void this.refresh(); }} aria-label="Schema">
          ${VALIDATABLE.map((s) => html`<option value=${s} ?selected=${this.schema === s}>${s}</option>`)}
        </select>
        <button class="btn" @click=${() => void this.validate()}>Validate</button>
        <button class="btn" @click=${() => this.exportText()}>Export</button>
        <button class="btn" @click=${() => this.importText()}>Import/Format</button>
      </div>
      <div class="body">
        ${this.error ? html`<div class="err">${this.error}</div>` : nothing}
        <textarea .value=${this.text} @input=${(e: Event) => (this.text = (e.target as HTMLTextAreaElement).value)} aria-label="Config JSON"></textarea>
        ${this.result !== null && this.result !== undefined ? html`<pre class=${(this.result as { valid?: boolean }).valid ? 'ok' : 'err'}>${jsonText(this.result)}</pre>` : nothing}
        <details><summary>Schema catalogue</summary><pre>${jsonText(this.schemas)}</pre></details>
        <h4>Schema induction</h4>
        <textarea .value=${this.episodesText} @input=${(e: Event) => (this.episodesText = (e.target as HTMLTextAreaElement).value)} aria-label="Episodes JSON"></textarea>
        <div class="row">
          <input class="assist" placeholder="Describe the observed events…" .value=${this.assistPrompt}
            @input=${(e: Event) => (this.assistPrompt = (e.target as HTMLInputElement).value)}
            aria-label="Induction assist prompt"></input>
          <button class="btn" @click=${() => void this.assistInduction()} ?disabled=${this.assistBusy}>
            ${this.assistBusy ? 'Drafting…' : 'Assist (local LLM)'}
          </button>
        </div>
        <button class="btn" @click=${() => void this.induce()}>Induce schemas</button>
        ${this.induced !== null && this.induced !== undefined ? html`<pre>${jsonText(this.induced)}</pre>` : nothing}
      </div>`;
  }
}

defineSurface(
  { id: 'config-editor', title: 'Config Editor', group: 'studio', a11y: { role: 'region' }, capability: 'uiControl', placement: 'panel' },
  SConfigEditor
);

declare global {
  interface HTMLElementTagNameMap {
    's-config-editor': SConfigEditor;
  }
}
