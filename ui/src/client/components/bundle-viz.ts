import { css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import { defineSurface } from '../core/surface';
import { surfaceRegistry } from '../framework/surface';

type LayoutName =
  | 'hierarchical'
  | 'force'
  | 'circular'
  | 'radial'
  | 'tree'
  | 'cluster'
  | 'grid'
  | 'spectral'
  | 'timeline'
  | 'geo';
type MermaidThemeName = 'default' | 'dark' | 'forest' | 'neutral';
type DiagramFormat = 'mermaid' | 'dot' | 'graphml' | 'json';

interface MermaidPluginInstance {
  parseAndRender(content: string, format?: DiagramFormat): void;
  applyLayout(layout: LayoutName): Promise<void>;
  applyTheme(theme?: MermaidThemeName): void;
  getCurrentLayout(): LayoutName;
  getCurrentTheme(): MermaidThemeName;
  getCurrentFormat(): DiagramFormat;
  dispose(): void;
}

@customElement('bundle-viz')
export class BundleViz extends BaseComponent {
  static override styles = css`
    :host {
      display: block;
      height: 100%;
      overflow: hidden;
    }
    .container {
      height: 100%;
      width: 100%;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      padding: 8px;
      border-bottom: 1px solid var(--colors-semantic-border-subtle);
      background: var(--colors-surface-container);
      align-items: center;
    }
    .toolbar-group {
      display: flex;
      gap: 4px;
      align-items: center;
    }
    .toolbar-label {
      font-size: 11px;
      color: var(--colors-text-secondary);
      margin-right: 4px;
    }
    .toolbar select, .toolbar button {
      padding: 4px 8px;
      border: 1px solid var(--colors-semantic-border);
      border-radius: 4px;
      background: var(--colors-surface);
      color: var(--colors-text-primary);
      font-size: 12px;
      min-height: 28px;
    }
    .toolbar select:disabled, .toolbar button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .toolbar button:hover:not(:disabled) {
      background: var(--colors-surface-container-highest);
    }
    .toolbar button.primary {
      background: var(--colors-primary);
      border-color: var(--colors-primary);
      color: var(--colors-on-primary);
    }
    .toolbar button.primary:hover:not(:disabled) {
      background: var(--colors-primary-container);
      color: var(--colors-on-primary-container);
    }
    .status {
      margin-left: auto;
      padding: 4px 8px;
      font-size: 11px;
      color: var(--colors-text-secondary);
      white-space: nowrap;
    }
    .error-banner {
      padding: 8px;
      background: var(--colors-error-container);
      color: var(--colors-on-error-container);
      border-radius: 4px;
      margin: 8px;
      font-size: 12px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .loading-overlay {
      position: absolute;
      inset: 0;
      background: rgba(0, 0, 0, 0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      color: white;
      font-size: 14px;
      z-index: 10;
    }
  `;

  @state() private mermaidContent = '';
  @state() private loading = true;
  @state() private error = '';
  @state() private layout: LayoutName = 'hierarchical';
  @state() private theme: MermaidThemeName = 'default';
  @state() private format: DiagramFormat = 'mermaid';
  @state() private useBuiltInHud = false;
  @state() private lastRefresh = 0;

  private sg: any = null;
  private mermaidPlugin: MermaidPluginInstance | null = null;
  private abortController: AbortController | null = null;

  override connectedCallback() {
    super.connectedCallback();
    this.loadBundleGraph();
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.abortController?.abort();
    this.mermaidPlugin?.dispose();
    this.mermaidPlugin = null;
    this.sg = null;
  }

  override render() {
    return html`
      ${
        this.error
          ? html`
        <div class="error-banner">
          <span>Warning: ${this.error}</span>
          <button @click=${this.refresh} class="primary">Retry</button>
        </div>
      `
          : ''
      }
      <div class="toolbar">
        <div class="toolbar-group">
          <span class="toolbar-label">Format:</span>
          <select @change=${this.onFormatChange} .value=${this.format}>
            <option value="mermaid">Mermaid</option>
            <option value="dot">DOT (GraphViz)</option>
            <option value="graphml">GraphML</option>
            <option value="json">JSON</option>
          </select>
        </div>
        <div class="toolbar-group" ?hidden=${this.format !== 'mermaid'}>
          <span class="toolbar-label">Layout:</span>
          <select @change=${this.onLayoutChange} .value=${this.layout} ?disabled=${this.format !== 'mermaid' || this.useBuiltInHud}>
            <option value="hierarchical">Hierarchical</option>
            <option value="force">Force</option>
            <option value="circular">Circular</option>
            <option value="radial">Radial</option>
            <option value="tree">Tree</option>
            <option value="cluster">Cluster</option>
            <option value="grid">Grid</option>
            <option value="spectral">Spectral</option>
          </select>
        </div>
        <div class="toolbar-group" ?hidden=${this.format !== 'mermaid'}>
          <span class="toolbar-label">Theme:</span>
          <select @change=${this.onThemeChange} .value=${this.theme} ?disabled=${this.format !== 'mermaid' || this.useBuiltInHud}>
            <option value="default">Default</option>
            <option value="dark">Dark</option>
            <option value="forest">Forest</option>
            <option value="neutral">Neutral</option>
          </select>
        </div>
        <div class="toolbar-group" ?hidden=${this.format !== 'mermaid'}>
          <label class="toolbar-label">
            <input type="checkbox" @change=${this.onHudToggle} .checked=${this.useBuiltInHud} ?disabled=${this.format !== 'mermaid'} />
            Built-in HUD
          </label>
        </div>
        <div class="toolbar-group">
          <button @click=${this.refresh} ?disabled=${this.loading} class="primary">↻ Refresh</button>
          <button @click=${this.exportMermaid} ?disabled=${this.loading || !this.mermaidContent}>Export</button>
        </div>
        <span class="status">
          ${this.loading ? 'Loading...' : this.lastRefresh ? `Updated ${this.formatRelativeTime(this.lastRefresh)}` : 'Ready'}
        </span>
      </div>
      <div class="container" id="graph-container" style="position: relative;">
        ${this.loading ? html`<div class="loading-overlay">Loading bundle graph...</div>` : ''}
      </div>
    `;
  }

  private formatRelativeTime(timestamp: number): string {
    const diff = Date.now() - timestamp;
    if (diff < 60000) return `${Math.floor(diff / 1000)}s ago`;
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    return `${Math.floor(diff / 3600000)}h ago`;
  }

  override async firstUpdated() {
    await this.initSpaceGraph();
  }

  private async initSpaceGraph() {
    const container = this.shadowRoot?.getElementById('graph-container');
    if (!container) return;

    try {
      // Dynamic import SpaceGraphJS
      const { createSpaceGraph } = await import('spacegraphjs/SpaceGraph');
      const { MermaidPlugin, injectMermaidStyles } = await import(
        'spacegraphjs/plugins/mermaid/MermaidPlugin'
      );

      // Create SpaceGraph instance
      this.sg = await createSpaceGraph(container, {
        chrome: false,
        plugins: [],
        render: { depth: 'flat', renderMode: 'on-demand' },
      });

      // Add MermaidPlugin
      this.mermaidPlugin = new MermaidPlugin({
        defaultLayout: this.layout,
        defaultTheme: this.theme,
        showHud: this.useBuiltInHud,
        autoAnimate: true,
        enableSubgraphs: true,
      }) as any;

      this.sg.pluginManager.add(this.mermaidPlugin);
      await this.sg.init();

      // Inject Mermaid styles
      injectMermaidStyles();

      // Render the loaded Mermaid content
      if (this.mermaidContent) {
        this.renderMermaid();
      }
    } catch (err) {
      console.error('[BundleViz] Failed to init SpaceGraph:', err);
      this.error = 'Failed to initialize graph';
    }
  }

  private async loadBundleGraph() {
    this.loading = true;
    this.error = '';
    this.abortController?.abort();
    this.abortController = new AbortController();

    try {
      // Call the observe export API via HTTP
      const response = await fetch('/api/observe/export/mermaid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scope: '@senars/',
          external: false,
          direction: 'TB',
        }),
        signal: this.abortController.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.text();
      this.mermaidContent = data;
      this.lastRefresh = Date.now();

      // If SpaceGraph is already initialized, render immediately
      if (this.mermaidPlugin) {
        this.renderMermaid();
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      console.error('[BundleViz] Failed to load bundle graph:', err);
      this.error = 'Failed to load bundle graph';
      // Fallback: show static mermaid content
      this.mermaidContent = `graph TB
  %% Error loading bundle graph
  error["Failed to load"]`;
    } finally {
      this.loading = false;
    }
  }

  private renderMermaid() {
    if (!this.mermaidPlugin || !this.mermaidContent) return;

    try {
      this.mermaidPlugin.parseAndRender(this.mermaidContent, this.format);
      this.mermaidPlugin.applyLayout(this.layout);
      this.mermaidPlugin.applyTheme(this.theme);
    } catch (err) {
      console.error('[BundleViz] Failed to render mermaid:', err);
      this.error = 'Failed to render diagram';
    }
  }

  private onFormatChange(e: Event) {
    this.format = (e.target as HTMLSelectElement).value as DiagramFormat;
    this.renderMermaid();
  }

  private onLayoutChange(e: Event) {
    this.layout = (e.target as HTMLSelectElement).value as LayoutName;
    this.mermaidPlugin?.applyLayout(this.layout);
  }

  private onThemeChange(e: Event) {
    this.theme = (e.target as HTMLSelectElement).value as MermaidThemeName;
    this.mermaidPlugin?.applyTheme(this.theme);
  }

  private async onHudToggle(e: Event) {
    this.useBuiltInHud = (e.target as HTMLInputElement).checked;
    if (this.sg && this.mermaidPlugin) {
      // Recreate MermaidPlugin with new HUD setting
      this.mermaidPlugin.dispose();
      const { MermaidPlugin } = await import('spacegraphjs/plugins/mermaid/MermaidPlugin');
      this.mermaidPlugin = new MermaidPlugin({
        defaultLayout: this.layout,
        defaultTheme: this.theme,
        showHud: this.useBuiltInHud,
        autoAnimate: true,
        enableSubgraphs: true,
      }) as any;
      this.sg.pluginManager.add(this.mermaidPlugin);
      this.renderMermaid();
    }
  }

  private refresh() {
    this.loadBundleGraph();
  }

  private exportMermaid() {
    if (!this.mermaidContent) return;
    const blob = new Blob([this.mermaidContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bundle.mmd';
    a.click();
    URL.revokeObjectURL(url);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'bundle-viz': BundleViz;
  }
}

// Register the surface
defineSurface(
  {
    id: 'bundle-viz',
    title: 'Bundle Visualization',
    label: 'Bundle Viz',
    icon: 'graph',
    tag: 'bundle-viz',
    placement: 'panel',
    presentation: {
      dock: 'right',
      size: 400,
      order: 10,
      defaultOpen: false,
      component: 'bundle-viz',
    },
    group: 'inspect',
  },
  BundleViz
);
