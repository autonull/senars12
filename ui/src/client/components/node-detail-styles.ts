import { css } from 'lit';

export const nodeDetailStyles = css`
:host {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}
.tabs {
  display: flex;
  border-bottom: 1px solid var(--colors-semantic-border-subtle);
  flex-shrink: 0;
}
.tab {
  flex: 1;
  padding: var(--spacing-scale-2) var(--spacing-scale-3);
  border: none;
  background: transparent;
  color: var(--colors-semantic-text-muted);
  font-family: var(--typography-fontFamilies-data);
  font-size: var(--typography-scale-xs);
  cursor: pointer;
  text-transform: uppercase;
  letter-spacing: 1px;
  transition: var(--transitions-fast);
}
.tab:hover {
  color: var(--colors-semantic-text-primary);
  background: var(--colors-semantic-bg-panel);
}
.tab.active {
  color: var(--colors-semantic-accent-primary);
  border-bottom: 2px solid var(--colors-semantic-accent-primary);
}
.content {
  flex: 1;
  overflow-y: auto;
  padding: var(--spacing-scale-3);
  font-family: var(--typography-fontFamilies-data);
  font-size: var(--typography-scale-xs);
}
.field {
  display: flex;
  justify-content: space-between;
  padding: var(--spacing-scale-2) 0;
  border-bottom: 1px solid var(--colors-semantic-border-subtle);
}
.field-label {
  color: var(--colors-semantic-text-muted);
}
.field-value {
  color: var(--colors-semantic-text-primary);
  font-variant-numeric: tabular-nums;
}
.section-title {
  font-size: var(--typography-scale-xs);
  color: var(--colors-semantic-text-muted);
  text-transform: uppercase;
  letter-spacing: 1px;
  margin: var(--spacing-scale-3) 0 var(--spacing-scale-2);
}
.link-item {
  display: flex;
  align-items: baseline;
  gap: var(--spacing-scale-2);
  width: 100%;
  padding: var(--spacing-scale-2) 0;
  border: none;
  border-bottom: 1px solid var(--colors-semantic-border-subtle);
  background: transparent;
  color: var(--colors-semantic-text-primary);
  font-family: var(--typography-fontFamilies-data);
  font-size: var(--typography-scale-xs);
  text-align: left;
  cursor: pointer;
  transition: var(--transitions-fast);
}
.link-item:hover {
  color: var(--colors-semantic-accent-primary);
}
.link-label {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.chip {
  flex-shrink: 0;
  color: var(--colors-semantic-text-muted);
  font-variant-numeric: tabular-nums;
}
.link-type {
  font-size: 0.6rem;
  color: var(--colors-semantic-text-muted);
  background: var(--colors-semantic-bg-panel);
  padding: 1px 4px;
  border-radius: 2px;
  text-transform: uppercase;
}
.action-btn {
  display: flex;
  align-items: center;
  gap: var(--spacing-scale-2);
  width: 100%;
  padding: var(--spacing-scale-2) var(--spacing-scale-3);
  border: 1px solid var(--colors-semantic-border-subtle);
  border-radius: var(--borderRadius-component-button);
  background: transparent;
  color: var(--colors-semantic-text-primary);
  font-family: var(--typography-fontFamilies-data);
  font-size: var(--typography-scale-xs);
  cursor: pointer;
  margin-bottom: var(--spacing-scale-2);
  transition: var(--transitions-fast);
}
.action-btn:hover {
  border-color: var(--colors-semantic-accent-primary);
  color: var(--colors-semantic-accent-primary);
}
.link-filter {
  width: 100%;
  background: var(--colors-semantic-bg-base);
  border: 1px solid var(--colors-semantic-border-subtle);
  border-radius: var(--borderRadius-component-input);
  color: var(--colors-semantic-text-primary);
  font-family: var(--typography-fontFamilies-data);
  font-size: var(--typography-scale-xs);
  padding: var(--spacing-scale-1) var(--spacing-scale-2);
  outline: none;
  margin-bottom: var(--spacing-scale-2);
}
.link-filter:focus {
  border-color: var(--colors-semantic-border-focus);
}
.empty {
  color: var(--colors-semantic-text-muted);
  text-align: center;
  padding: var(--spacing-scale-4);
  font-style: italic;
}
`;
