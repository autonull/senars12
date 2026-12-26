import { html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { dispatchCommand } from '../../core/commands';
import { startOfflineDemo } from '../../core/demo';
import { $activeRenderer, $graphNodes, $shell, $workspaceGraph } from '../../core/index';
import { LightComponent } from './light-component';
import '../space-hud';
import '../graph-minimap';
import '../workspace-host';
import '../first-run-tour';
import '../primitives/empty-state';
import '../renderers/notebook';

@customElement('s-shell-canvas')
export class ShellCanvas extends LightComponent {
  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($shell);
    this.watch($activeRenderer);
    this.watch($graphNodes);
    this.watch($workspaceGraph);
  }

  protected override render() {
    const shell = $shell.get();
    const renderer = $activeRenderer.get();
    const notebook = renderer === 'notebook';
    const is3D = renderer === 'graph-3d';
    const hasNodes = $graphNodes.get().size > 0 || $workspaceGraph.get().blocks.size > 0;
    return html`
      <div class="graph-area">
        ${!notebook && is3D && shell.hud ? html`<s-space-hud></s-space-hud>` : ''}
        ${!notebook && is3D && shell.minimap !== 'off' ? html`<graph-minimap></graph-minimap>` : ''}
        ${
          shell.emptyState && !notebook && !hasNodes
            ? html`
            <div class="empty-overlay">
              <s-empty-state
                icon="brain"
                heading="Start with SeNARS"
                description="Explore the graph or run the labeled offline demo to see an answer with Why? — no credentials needed."
                size="lg"
              >
                <div slot="action" style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
                  <s-button variant="primary" @click=${startOfflineDemo}>Try offline demo</s-button>
                  <s-button @click=${() => dispatchCommand('overlay.provider')}>Choose a model</s-button>
                </div>
              </s-empty-state>
            </div>
          `
            : ''
        }
        <workspace-host></workspace-host>
        ${shell.tour ? html`<s-first-run-tour></s-first-run-tour>` : ''}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    's-shell-canvas': ShellCanvas;
  }
}
