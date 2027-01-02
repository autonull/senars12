import { css, html, type TemplateResult, unsafeCSS } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import { loadSurfaceModules } from '../core/surface-loaders';
import {
  clearPersistedLayout,
  loadPersistedLayout,
  savePersistedLayout,
} from '../core/workspace-state';
import type { Composition } from '../framework/composition';
import {
  compileComposition,
  flattenWorkspaceLayout,
  type WorkspaceLayout,
  workspaceLayoutHasGrid,
} from '../framework/layout';
import { GridHost } from './grid-host';
import type { LayoutHost, LayoutHostKind, LayoutHostOptions } from './host-base';
import { LAYOUT_HOST_CSS } from './popout-styles';
import { TabHost } from './tab-host';

const COARSE_QUERY = '(max-width: 820px), (pointer: coarse)';

const isCompactLayout = (): boolean => {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia(COARSE_QUERY).matches;
  }
  return window.innerWidth > 0 && window.innerWidth <= 820;
};

/** Choose the host for an AST and viewport. */
export const layoutHostKind = (layout: WorkspaceLayout, compact: boolean): LayoutHostKind =>
  compact ? 'tabs' : workspaceLayoutHasGrid(layout) ? 'grid' : 'dock';

const createHost = async (kind: LayoutHostKind): Promise<LayoutHost> => {
  if (kind === 'grid') return new GridHost();
  if (kind === 'tabs') return new TabHost();
  const { DockHost } = await import('./dock-host');
  return new DockHost();
};

@customElement('workspace-layout-host')
export class WorkspaceLayoutHost extends BaseComponent {
  static override styles = [
    unsafeCSS(LAYOUT_HOST_CSS),
    css`
    :host {
      display: block;
      width: 100%;
      height: 100%;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
    }
    .workspace-layout-mount {
      width: 100%;
      height: 100%;
      min-width: 0;
      min-height: 0;
      display: flex;
      flex-direction: column;
    }
    .workspace-layout-mount > * {
      flex: 1 1 auto;
      min-width: 0;
      min-height: 0;
    }
  `,
  ];

  @property({ type: Object }) composition?: Composition;

  private host?: LayoutHost;
  private hostKind?: LayoutHostKind;
  private lastComposition?: Composition;
  private mountGeneration = 0;
  private unsubscribeMedia?: () => void;
  private readonly onResize = (): void => {
    this.syncMode();
  };

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('resize', this.onResize);
    if (typeof window.matchMedia === 'function') {
      const media = window.matchMedia(COARSE_QUERY);
      media.addEventListener?.('change', this.onResize);
      this.unsubscribeMedia = () => media.removeEventListener?.('change', this.onResize);
    }
  }

  override disconnectedCallback(): void {
    window.removeEventListener('resize', this.onResize);
    this.unsubscribeMedia?.();
    this.unsubscribeMedia = undefined;
    this.disposeHost();
    super.disconnectedCallback();
  }

  protected override updated(): void {
    if (!this.composition) return;
    this.mountIfNeeded(this.composition);
  }

  /** Reveal a surface in the current layout (palette/keyboard), if present. */
  focusSurface(surface: string): boolean {
    return this.host?.focusSurface?.(surface) ?? false;
  }

  private syncMode(): void {
    if (!this.composition) return;
    this.mountIfNeeded(this.composition);
  }

  private mountIfNeeded(composition: Composition): void {
    const layout = compileComposition(composition);
    const compact = isCompactLayout();
    const kind = layoutHostKind(layout, compact);
    if (this.host && this.hostKind === kind && this.lastComposition === composition) {
      return;
    }
    this.disposeHost();
    const generation = this.mountGeneration;
    this.lastComposition = composition;
    this.hostKind = kind;
    void this.mountHost(kind, generation, composition, layout, compact);
  }

  private async mountHost(
    kind: LayoutHostKind,
    generation: number,
    composition: Composition,
    layout: WorkspaceLayout,
    compact: boolean
  ): Promise<void> {
    const host = await createHost(kind);
    if (generation !== this.mountGeneration) {
      host.dispose();
      return;
    }
    await loadSurfaceModules(flattenWorkspaceLayout(layout).map((pane) => pane.surface));
    if (generation !== this.mountGeneration) {
      host.dispose();
      return;
    }
    this.host = host;
    const mount = this.renderRoot.querySelector<HTMLElement>('.workspace-layout-mount');
    mount?.appendChild(host.element);
    const saved = kind === 'tabs' ? undefined : loadPersistedLayout(composition.id);
    const options: LayoutHostOptions = {
      presetId: composition.id,
      supportsDocking: kind === 'dock' && !compact,
      hostState: saved?.host === kind ? saved.hostState : undefined,
      closed: saved?.closed ?? [],
      defaultLayout: layout,
      onLayoutChange: () => {
        if (!this.host || this.hostKind === 'tabs') return;
        if (this.host.element.clientWidth === 0 || this.host.element.clientHeight === 0) return;
        const hostState = this.host.serialize() as
          | { grid?: { width?: number; height?: number } }
          | undefined;
        if (hostState?.grid && (hostState.grid.width === 0 || hostState.grid.height === 0)) return;
        savePersistedLayout(composition.id, {
          ast: layout,
          host: this.hostKind,
          hostState,
          closed: [...this.host.closed()],
        });
      },
      onLayoutReset: () => {
        clearPersistedLayout(composition.id);
      },
    };
    host.render(layout, options);
  }

  private disposeHost(): void {
    this.mountGeneration += 1;
    this.host?.dispose();
    this.host = undefined;
    this.hostKind = undefined;
  }

  protected override render(): TemplateResult {
    return html`<div class="workspace-layout-mount"></div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'workspace-layout-host': WorkspaceLayoutHost;
  }
}
