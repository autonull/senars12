import { BaseComponent } from '../../core/base-component';

/**
 * Light-DOM shell region: renders into the shell's shadow tree so layout CSS
 * and selectors stay shared while each region owns its own state and config.
 */
export class LightComponent extends BaseComponent {
  protected override createRenderRoot(): HTMLElement {
    return this;
  }
}
