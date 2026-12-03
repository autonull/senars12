import { css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import { defineSurface } from '../core/surface';
import { surfaceRegistry } from '../framework/surface';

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
      gap: 8px;
      padding: 8px;
      border-bottom: 1px solid var(--colors-semantic-border-subtle);
      background: var(--colors-surface-container);
    }
    .toolbar select, .toolbar button {
      padding: 4px 8px;
      border: 1px solid var(--colors-semantic-border);
      border-radius: 4px;
      background: var(--colors-surface);
      color: var(--colors-text-primary);
      font-size: 12px;
    }
    .toolbar button:hover {
      background: var(--colors-surface-container-highest);
    }
    .status {
      margin-left: auto;
      padding: 4px 8px;
      font-size: 11px;
      color: var(--colors-text-secondary);
    }
  `;

  @state() private mermaidContent = '';
  @state() private loading = true;
  @state() private error = '';
  @state() private layout = 'hierarchical';
  @state() private theme = 'default';
  @state() private format = 'mermaid';
  @state() private show3D = false;

  private sg: any = null;
  private mermaidPlugin: any = null;

  override connectedCallback() {
    super.connectedCallback();
    this.loadBundleGraph();
  }

  override render() {
    return html`
      <div class="toolbar">
        <select @change=${this.onFormatChange} .value=${this.format}>
          <option value="mermaid">Mermaid</option>
          <option value="dot">DOT (GraphViz)</option>
        </select>
        <select @change=${this.onLayoutChange} .value=${this.layout} ?disabled=${this.format !== 'mermaid'}>
          <option value="hierarchical">Hierarchical</option>
          <option value="force">Force</option>
          <option value="circular">Circular</option>
          <option value="radial">Radial</option>
          <option value="tree">Tree</option>
          <option value="cluster">Cluster</option>
        </select>
        <select @change=${this.onThemeChange} .value=${this.theme} ?disabled=${this.format !== 'mermaid'}>
          <option value="default">Default</option>
          <option value="dark">Dark</option>
          <option value="forest">Forest</option>
          <option value="neutral">Neutral</option>
        </select>
        <button @click=${this.refresh} ?disabled=${this.loading}>Refresh</button>
        <button @click=${this.exportMermaid} ?disabled=${this.loading || !this.mermaidContent}>Export .mmd</button>
        <span class="status">${this.loading ? 'Loading...' : this.error || 'Ready'}</span>
      </div>
      <div class="container" id="graph-container"></div>
    `;
  }

  override async firstUpdated() {
    await this.initSpaceGraph();
  }

  private async initSpaceGraph() {
    const container = this.shadowRoot?.getElementById('graph-container');
    if (!container) return;

    try {
      // Dynamic import SpaceGraphJS
      const { SpaceGraph, createSpaceGraph } = await import('spacegraphjs/SpaceGraph');
      const { MermaidPlugin } = await import('spacegraphjs/plugins/mermaid/MermaidPlugin');

      // Create SpaceGraph instance
      this.sg = await createSpaceGraph(container, {
        chrome: false,
        plugins: [],
        render: { depth: 'flat', renderMode: 'on-demand' },
      });

      // Add MermaidPlugin
      this.mermaidPlugin = new MermaidPlugin({
        defaultLayout: this.layout as any,
        defaultTheme: this.theme as any,
        showHud: false, // We have our own toolbar
        autoAnimate: true,
        enableSubgraphs: true,
      });

      this.sg.pluginManager.add(this.mermaidPlugin);
      await this.sg.init();

      // Inject Mermaid styles
      const { injectMermaidStyles } = await import('spacegraphjs/plugins/mermaid/MermaidPlugin');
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
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.text();
      this.mermaidContent = data;

      // If SpaceGraph is already initialized, render immediately
      if (this.mermaidPlugin) {
        this.renderMermaid();
      }
    } catch (err) {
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
      this.mermaidPlugin.parseAndRender(this.mermaidContent, this.format as any);
      this.mermaidPlugin.applyLayout(this.layout as any);
      this.mermaidPlugin.applyTheme(this.theme as any);
    } catch (err) {
      console.error('[BundleViz] Failed to render mermaid:', err);
      this.error = 'Failed to render diagram';
    }
  }

  private onFormatChange(e: Event) {
    this.format = (e.target as HTMLSelectElement).value;
    this.renderMermaid();
  }

  private onLayoutChange(e: Event) {
    this.layout = (e.target as HTMLSelectElement).value;
    this.mermaidPlugin?.applyLayout(this.layout as any);
  }

  private onThemeChange(e: Event) {
    this.theme = (e.target as HTMLSelectElement).value;
    this.mermaidPlugin?.applyTheme(this.theme as any);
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
defineSurface({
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
}, BundleViz);