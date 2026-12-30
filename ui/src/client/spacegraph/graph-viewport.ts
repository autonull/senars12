import { customElement, property } from 'lit/decorators.js';
import { registerViewportInstance } from './active-viewport';
import { GraphSurfaceViewport } from './graph-surface';

export { getViewportInstance, registerViewportInstance } from './active-viewport';

@customElement('graph-viewport')
export class GraphViewport extends GraphSurfaceViewport {
  protected readonly dimension = '2d' as const;
  protected readonly apiNamespace = 'graph' as const;
  #unregister?: () => void;

  protected override onRegistered(): void {
    this.#unregister = registerViewportInstance(this, this.viewId ?? 'default');
  }

  protected override onUnregistered(): void {
    this.#unregister?.();
    this.#unregister = undefined;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'graph-viewport': GraphViewport;
  }
}
