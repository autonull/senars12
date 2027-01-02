import { css } from 'lit';

export const graphSurfaceStyles = css`
:host {
  display: block;
  position: relative;
  flex: 1;
  min-height: 0;
  background: var(--colors-semantic-bg-base);
}
#sg-container {
  width: 100%;
  height: 100%;
  position: relative;
  touch-action: none;
  user-select: none;
  background-image: radial-gradient(
    ellipse 90% 70% at 50% 42%,
    rgba(255, 255, 255, 0.04),
    transparent 65%
  );
}
#sg-container:focus-visible {
  outline: 2px solid var(--colors-semantic-focus-ring);
  outline-offset: -2px;
}
.warning {
  position: absolute;
  bottom: 8px;
  left: 8px;
  background: rgba(255, 176, 0, 0.1);
  border-left: 2px solid var(--colors-primitive-warning);
  padding: 4px 8px;
  font-family: var(--typography-fontFamilies-data);
  font-size: 0.65rem;
  color: var(--colors-primitive-warning);
  pointer-events: none;
  z-index: 3;
}
.context-menu {
  position: absolute;
  background: var(--colors-semantic-bg-panel-solid);
  border: 1px solid var(--colors-semantic-border-default);
  border-radius: var(--borderRadius-component-panel);
  padding: var(--spacing-scale-1);
  font-family: var(--typography-fontFamilies-data);
  font-size: var(--typography-scale-xs);
  z-index: var(--zIndex-layers-panel);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  min-width: 140px;
}
.context-item {
  display: flex;
  align-items: center;
  gap: var(--spacing-scale-2);
  width: 100%;
  padding: var(--spacing-scale-2) var(--spacing-scale-3);
  border: none;
  background: transparent;
  color: var(--colors-semantic-text-primary);
  cursor: pointer;
  transition: var(--transitions-fast);
  text-align: left;
  border-radius: var(--borderRadius-component-input);
}
.context-item:hover {
  background: var(--colors-semantic-bg-panel-hover);
  color: var(--colors-semantic-accent-primary);
}
@media (max-width: 520px) {
  .context-menu { max-width: calc(100vw - 16px); }
  .context-item { min-height: 36px; }
  .warning { max-width: calc(100vw - 16px); }
}
.context-divider {
  height: 1px;
  background: var(--colors-semantic-border-subtle);
  margin: var(--spacing-scale-1) 0;
}
.peek-lens {
  position: absolute;
  border-radius: 50%;
  pointer-events: none;
  overflow: hidden;
  z-index: 6;
  border: 1px solid var(--colors-semantic-accent-primary);
  background: var(--colors-semantic-bg-panel-solid);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45);
  transform: translate(-50%, -50%);
}
.peek-item {
  position: absolute;
  padding: 2px 4px;
  border-radius: 3px;
  overflow: hidden;
  white-space: nowrap;
  font-family: var(--typography-fontFamilies-data);
  font-size: 10px;
  background: var(--colors-semantic-bg-panel-solid);
  border: 1px solid var(--colors-semantic-border-default);
  color: var(--colors-semantic-text-primary);
}
.peek-item[data-contradiction='true'] {
  border-color: var(--colors-primitive-warning);
}
.lasso {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 6;
}
.lasso path {
  fill: var(--colors-semantic-accent-primary-subtle);
  stroke: var(--colors-semantic-accent-primary);
  stroke-width: 1.5;
  stroke-dasharray: 4 3;
}
`;
