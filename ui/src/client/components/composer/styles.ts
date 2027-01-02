import { css } from 'lit';

export const composerStyles = css`
:host {
  display: block;
}
:host([placement='docked']) {
  box-sizing: border-box;
  max-width: 100%;
  background: var(--colors-semantic-bg-panel-solid);
  border-top: 1px solid var(--colors-semantic-border-subtle);
  padding: var(--spacing-scale-3) var(--spacing-scale-4);
}
/* Docked: the composer cell spans the pane width — use it instead of
   centering a 900px column with dead margins on both sides. */
:host([placement='docked']) .bar {
  max-width: none;
}
:host([placement='floating']) {
  position: fixed;
  z-index: var(--zIndex-layers-tooltip);
  pointer-events: none;
  transition: opacity 0.15s ease-out, transform 0.15s ease-out;
}
:host([hidden]) {
  display: none;
}
.bar {
  display: flex; flex-direction: column; gap: var(--spacing-scale-2);
  max-width: 900px; margin: 0 auto; width: 100%;
}
.composer-row {
  display: flex; align-items: flex-end; gap: var(--spacing-scale-2);
  flex-wrap: wrap;
}
.composer {
  pointer-events: auto;
  background: var(--colors-semantic-bg-panel-solid);
  border: 1px solid var(--colors-semantic-border-subtle);
  border-radius: var(--borderRadius-component-panel);
  box-shadow: var(--shadows-panel);
  padding: var(--spacing-scale-2);
  display: flex;
  flex-direction: column;
  gap: var(--spacing-scale-2);
  box-sizing: border-box;
  min-width: min(320px, 100%);
  max-width: 600px;
  width: 100%;
}
.composer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-scale-2);
}
.composer-title {
  font-family: var(--typography-fontFamilies-ui);
  font-size: var(--typography-scale-sm);
  font-weight: var(--typography-fontWeights-semibold);
  color: var(--colors-semantic-text-primary);
}
.composer-close {
  background: transparent;
  border: none;
  color: var(--colors-semantic-text-muted);
  cursor: pointer;
  padding: var(--spacing-scale-1);
  border-radius: var(--borderRadius-component-button);
  font-size: 1.2rem;
  line-height: 1;
  transition: var(--transitions-fast);
}
.composer-close:hover {
  color: var(--colors-semantic-accent-primary);
  background: var(--colors-semantic-bg-panel);
}
.drag-handle {
  cursor: grab;
  padding: var(--spacing-scale-1);
  color: var(--colors-semantic-text-muted);
  font-size: 1rem;
  user-select: none;
}
.drag-handle:active {
  cursor: grabbing;
}
.input-wrapper {
  display: flex; flex-direction: column; gap: var(--spacing-scale-1);
  position: relative;
}
.composer-row .input-wrapper {
  /* Own line: with basis 0% the input collapses against the nowrap mode
     pills in narrow/wide containers alike (mission docked cell). */
  flex: 1 1 100%; min-width: 0;
}
textarea {
  background: var(--colors-semantic-bg-base);
  border: 1px solid var(--colors-semantic-border-subtle);
  color: var(--colors-semantic-text-primary);
  padding: var(--spacing-scale-3) var(--spacing-scale-4);
  font-family: var(--typography-fontFamilies-ui);
  font-size: var(--typography-scale-sm);
  line-height: 1.5;
  border-radius: var(--borderRadius-component-input);
  resize: none;
  outline: none;
  /* No transition at all: auto-grow height sets would lag, and headless
     screenshot capture froze transitional widths into visual baselines. */
  transition: none;
  min-height: 44px;
  max-height: 200px;
  overflow-y: auto;
  width: 100%;
  box-sizing: border-box;
}
textarea:focus {
  border-color: var(--colors-semantic-border-focus);
  box-shadow: 0 0 0 1px var(--colors-semantic-border-focus);
}
.composer-footer {
  display: flex; justify-content: space-between; align-items: center;
  gap: var(--spacing-scale-1); flex-wrap: wrap;
  padding: 0 var(--spacing-scale-1);
}
/* Docked: share the row with the send action; mode pills scroll rather
   than wrapping into a second line at medium pane widths. */
:host([placement='docked']) .composer-footer {
  flex: 1 1 0; min-width: 0; flex-wrap: nowrap; justify-content: flex-start;
}
.modes {
  display: flex; gap: var(--spacing-scale-1); flex-wrap: nowrap;
  min-width: 0; overflow-x: auto; scrollbar-width: thin;
}
.modes button {
  flex: none;
  background: transparent; border: 1px solid var(--colors-semantic-border-subtle);
  color: var(--colors-semantic-text-secondary);
  padding: var(--spacing-scale-1) var(--spacing-scale-3);
  font-family: var(--typography-fontFamilies-data);
  font-size: var(--typography-scale-xs);
  border-radius: 999px; cursor: pointer;
  transition: var(--transitions-fast);
}
.modes button:hover { border-color: var(--colors-semantic-border-default); color: var(--colors-semantic-text-primary); }
.modes button[aria-pressed='true'] {
  background: var(--colors-semantic-accent-primary);
  color: var(--colors-semantic-text-on-accent); border-color: transparent;
}
.token-count {
  font-family: var(--typography-fontFamilies-data);
  font-size: var(--typography-scale-xs);
  color: var(--colors-semantic-text-muted);
  white-space: nowrap;
}
.suggestions {
  background: var(--colors-semantic-bg-elevated);
  border: 1px solid var(--colors-semantic-border-default);
  border-radius: var(--borderRadius-component-input);
  box-shadow: var(--shadows-panel);
  max-height: 160px; overflow-y: auto;
  margin-top: var(--spacing-scale-1);
}
.suggestion {
  padding: var(--spacing-scale-2) var(--spacing-scale-3);
  font-family: var(--typography-fontFamilies-data);
  font-size: var(--typography-scale-xs);
  color: var(--colors-semantic-text-primary);
  cursor: pointer; display: flex; align-items: center; gap: var(--spacing-scale-2);
}
.suggestion:hover, .suggestion.selected {
  background: var(--colors-semantic-bg-panel-hover);
}
.suggestion-type {
  font-size: var(--typography-scale-xs);
  color: var(--colors-semantic-text-muted);
  text-transform: uppercase;
  padding: 1px 4px; border: 1px solid var(--colors-semantic-border-subtle);
  border-radius: 3px;
}
.decomposition {
  display: flex; flex-wrap: wrap; gap: var(--spacing-scale-1);
}
.parser-proposal {
  display: flex; flex-wrap: wrap; align-items: center; gap: var(--spacing-scale-2);
  padding: var(--spacing-scale-2) var(--spacing-scale-3);
  border: 1px solid var(--colors-semantic-border-default);
  border-radius: var(--borderRadius-component-input);
  background: var(--colors-semantic-bg-panel-solid);
  font-size: var(--typography-scale-xs);
  color: var(--colors-semantic-text-secondary);
}
.parser-proposal code { font-family: var(--typography-fontFamilies-data); color: var(--colors-semantic-text-primary); }
.parser-provenance { color: var(--colors-semantic-text-muted); }
.parser-candidates { display: flex; flex-direction: column; gap: var(--spacing-scale-1); width: 100%; }
.parser-proposal .parser-candidate {
  display: flex; align-items: center; justify-content: space-between; gap: var(--spacing-scale-2);
  width: 100%; text-align: left; padding: var(--spacing-scale-1) var(--spacing-scale-2);
  border: 1px solid var(--colors-semantic-border-subtle);
  color: var(--colors-semantic-text-secondary);
}
.parser-proposal .parser-candidate[data-selected='true'] {
  border-color: var(--colors-semantic-focus-ring);
  color: var(--colors-semantic-text-primary);
  background: var(--colors-semantic-bg-panel-hover);
}
.parser-candidate span { color: var(--colors-semantic-text-muted); font-size: var(--typography-scale-xs); }
.gate-verdict {
  align-self: flex-start;
  padding: 1px var(--spacing-scale-2);
  border: 1px solid var(--colors-semantic-border-subtle);
  border-radius: 999px;
  font-family: var(--typography-fontFamilies-data);
  font-size: var(--typography-scale-xs);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
.outcome[data-status='ok'] .gate-verdict { color: var(--colors-primitive-success); }
.outcome[data-status='refused'] .gate-verdict,
.outcome[data-status='error'] .gate-verdict,
.outcome[data-status='unparsed'] .gate-verdict { color: var(--colors-primitive-error); }
.parser-proposal button, .outcome button {
  min-height: 28px; padding: 0 var(--spacing-scale-3);
  border: 1px solid var(--colors-semantic-border-subtle);
  border-radius: var(--borderRadius-component-button);
  background: transparent; color: var(--colors-semantic-accent-primary);
  font: inherit; cursor: pointer;
}
.parser-proposal button:hover, .outcome button:hover { border-color: var(--colors-semantic-accent-primary); }
.outcome {
  display: flex; flex-direction: column; gap: 2px;
  padding: var(--spacing-scale-2) var(--spacing-scale-3);
  border-left: 3px solid var(--colors-semantic-border-default);
  background: var(--colors-semantic-bg-panel-solid);
  font-size: var(--typography-scale-xs);
  color: var(--colors-semantic-text-secondary);
}
.outcome[data-status='refused'], .outcome[data-status='error'], .outcome[data-status='unparsed'] {
  border-left-color: var(--colors-primitive-error);
}
.outcome[data-status='ok'] { border-left-color: var(--colors-primitive-success); }
.outcome-cause { color: var(--colors-semantic-text-muted); }
.segment {
  display: inline-flex; align-items: center; gap: var(--spacing-scale-1);
  max-width: 100%; padding: 1px var(--spacing-scale-2);
  border: 1px solid var(--colors-semantic-border-subtle);
  border-radius: 999px;
  font-family: var(--typography-fontFamilies-data);
  font-size: var(--typography-scale-xs);
  color: var(--colors-semantic-text-secondary);
  overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
}
.segment-kind {
  text-transform: uppercase; letter-spacing: 0.06em;
  font-size: var(--typography-scale-xs); color: var(--colors-semantic-text-muted);
}
.contexts {
  display: flex; align-items: center; gap: var(--spacing-scale-2);
  flex-wrap: wrap; padding: 2px 2px 0;
}
.context-label {
  color: var(--colors-semantic-text-muted);
  text-transform: uppercase; letter-spacing: 0.06em;
  font-size: 0.55rem;
}
.context {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 0 var(--spacing-scale-2);
  border-radius: 999px;
  border: 1px solid var(--colors-semantic-accent-primary);
  font-family: var(--typography-fontFamilies-data);
  font-size: var(--typography-scale-xs);
  color: var(--colors-semantic-text-secondary);
}
.context-title {
  overflow: hidden; white-space: nowrap; text-overflow: ellipsis; max-width: 32ch;
}
.context-clear {
  background: transparent; border: none; color: var(--colors-semantic-text-muted);
  cursor: pointer; font-size: 0.85rem; line-height: 1; padding: 0;
}
.context-clear:hover { color: var(--colors-semantic-accent-primary); }
.actions {
  display: flex; align-items: center; gap: var(--spacing-scale-2); flex-shrink: 0;
}
.action-btn {
  background: transparent; border: 1px solid var(--colors-semantic-border-subtle);
  color: var(--colors-semantic-text-secondary);
  padding: var(--spacing-scale-2) var(--spacing-scale-3);
  font-size: var(--typography-scale-sm);
  border-radius: var(--borderRadius-component-button);
  cursor: pointer; font-family: var(--typography-fontFamilies-ui);
  transition: var(--transitions-fast); white-space: nowrap;
}
.action-btn:hover {
  border-color: var(--colors-semantic-accent-primary); color: var(--colors-semantic-accent-primary);
}
.action-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.send-btn {
  background: var(--colors-semantic-accent-primary);
  color: var(--colors-semantic-text-on-accent); border: none;
  padding: var(--spacing-scale-3) var(--spacing-scale-5);
  font-weight: var(--typography-fontWeights-semibold); cursor: pointer;
  font-family: var(--typography-fontFamilies-ui);
  font-size: var(--typography-scale-sm);
  border-radius: var(--borderRadius-component-button);
  min-height: 28px;
  transition: var(--transitions-fast);
}    .send-btn:hover { background: var(--colors-semantic-accent-primary-dim); }
.send-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.status-row {
  display: flex; align-items: center; justify-content: space-between;
  gap: var(--spacing-scale-3); flex-wrap: wrap;
  padding-top: var(--spacing-scale-1); border-top: 1px solid var(--colors-semantic-border-subtle);
}
.status-cluster {
  display: flex; align-items: center; gap: var(--spacing-scale-3); flex-wrap: wrap;
}
.status-item {
  display: flex; align-items: center; gap: var(--spacing-scale-1);
  font-family: var(--typography-fontFamilies-data); font-size: var(--typography-scale-xs);
  color: var(--colors-semantic-text-secondary);
  white-space: nowrap;
}
/* Docked: parser notes/outcomes own a row instead of crowding the mode pills. */
:host([placement='docked']) .composer-row > .parser-provenance,
:host([placement='docked']) .composer-row > .outcome,
:host([placement='docked']) .composer-row > .parser-proposal {
  flex: 1 1 100%;
  min-width: 0;
}
.status-dot {
  width: 6px; height: 6px; border-radius: 50%;
  background: var(--colors-semantic-status-disconnected);
}
.status-dot.connected { background: var(--colors-semantic-status-connected); }
.status-dot.connecting { background: var(--colors-semantic-status-connecting); }
.status-dot.reconnecting { background: var(--colors-semantic-status-reconnecting); }
.status-dot.standalone { background: var(--colors-semantic-status-connecting); }
.pending-input {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 2px var(--spacing-scale-2); border-radius: 999px;
  font-size: var(--typography-scale-xs);
  color: var(--colors-semantic-text-primary);
  background: color-mix(in srgb, var(--colors-primitive-accent-amber) 16%, transparent);
  border: 1px solid var(--colors-primitive-accent-amber);
}
.pending-input button {
  background: none; border: none; color: inherit; cursor: pointer; padding: 0 2px;
}
.provider-chip {
  padding: 1px var(--spacing-scale-2); border-radius: 999px;
  font-size: var(--typography-scale-xs); color: var(--colors-semantic-text-muted);
  background: var(--colors-semantic-bg-base); border: 1px solid var(--colors-semantic-border-subtle);
}
.control-mode-btn {
  padding: var(--spacing-scale-1) var(--spacing-scale-3); border-radius: 999px;
  font-size: var(--typography-scale-xs); font-family: var(--typography-fontFamilies-ui);
  cursor: pointer; border: 1px solid var(--colors-semantic-border-subtle);
  background: transparent; color: var(--colors-semantic-text-secondary);
  transition: var(--transitions-fast);
}
.control-mode-btn:hover {
  background: var(--colors-semantic-bg-panel);
  color: var(--colors-semantic-text-primary);
}
.control-mode-btn.active {
  background: var(--colors-primitive-accent-amber);
  color: var(--colors-semantic-bg-base);
  border-color: var(--colors-primitive-accent-amber);
}
.run-btn, .step-btn {
  margin-left: var(--spacing-scale-1);
  padding: var(--spacing-scale-1) var(--spacing-scale-3); border-radius: 999px;
  font-size: var(--typography-scale-xs); font-family: var(--typography-fontFamilies-ui);
  cursor: pointer; border: 1px solid var(--colors-semantic-border-subtle);
  background: transparent; color: var(--colors-semantic-text-secondary);
  transition: var(--transitions-fast);
}
.run-btn:hover, .step-btn:hover {
  background: var(--colors-semantic-bg-panel);
  color: var(--colors-semantic-text-primary);
}
.run-btn:disabled { opacity: 0.5; cursor: default; }
.abort-btn {
  padding: var(--spacing-scale-1) var(--spacing-scale-3); border-radius: var(--borderRadius-component-button);
  font-size: var(--typography-scale-xs); font-family: var(--typography-fontFamilies-ui);
  background: var(--colors-primitive-error); color: var(--colors-semantic-text-on-accent);
  border: none; cursor: pointer; transition: var(--transitions-fast);
}
.abort-btn:hover { filter: brightness(1.2); }
.run-termination {
  display: inline-flex; align-items: center; gap: var(--spacing-scale-1);
  padding: var(--spacing-scale-1) var(--spacing-scale-2); border-radius: 999px;
  font-family: var(--typography-fontFamilies-data); font-size: var(--typography-scale-xs);
  color: var(--colors-primitive-accent-amber);
  border: 1px solid var(--colors-primitive-accent-amber);
}
.status-more { position: relative; display: inline-flex; }
.status-more > summary {
  display: inline-flex; align-items: center; justify-content: center;
  min-width: 28px; min-height: 28px; padding: 0 var(--spacing-scale-2);
  list-style: none; cursor: pointer; border-radius: var(--borderRadius-component-button);
  color: var(--colors-semantic-text-muted); border: 1px solid transparent;
}
.status-more > summary::-webkit-details-marker { display: none; }
.status-more > summary:hover { color: var(--colors-semantic-text-primary); border-color: var(--colors-semantic-border-default); }
.status-more > summary:focus-visible { outline: 2px solid var(--colors-semantic-focus-ring); outline-offset: 1px; }
.status-menu {
  position: absolute; right: 0; bottom: calc(100% + 4px); z-index: var(--zIndex-layers-panel);
  display: flex; flex-direction: column; gap: 2px; min-width: 150px;
  padding: var(--spacing-scale-1);
  background: var(--colors-semantic-bg-panel-solid);
  border: 1px solid var(--colors-semantic-border-default);
  border-radius: var(--borderRadius-component-panel);
  box-shadow: var(--shadows-panel);
}
.palette-btn {
  background: var(--colors-semantic-bg-base);
  border: 1px solid var(--colors-semantic-border-subtle);
  color: var(--colors-semantic-text-secondary);
  padding: var(--spacing-scale-1) var(--spacing-scale-3);
  font-size: var(--typography-scale-xs);
  font-family: var(--typography-fontFamilies-ui);
  border-radius: var(--borderRadius-component-button);
  cursor: pointer;
  transition: var(--transitions-fast);
}
.palette-btn:hover {
  border-color: var(--colors-semantic-accent-primary);
  color: var(--colors-semantic-accent-primary);
}
.settings-btn {
  background: transparent;
  border: 1px solid var(--colors-semantic-border-subtle);
  color: var(--colors-semantic-text-secondary);
  padding: var(--spacing-scale-1) var(--spacing-scale-3);
  font-size: var(--typography-scale-xs);
  font-family: var(--typography-fontFamilies-ui);
  border-radius: var(--borderRadius-component-button);
  cursor: pointer;
  transition: var(--transitions-fast);
}
.settings-btn:hover {
  border-color: var(--colors-semantic-accent-primary);
  color: var(--colors-semantic-accent-primary);
}
.contradiction-badge-host { flex-shrink: 0; }
/* P8.2 target sizes: every interactive control is at least 28px tall. */
.action-btn, .send-btn, .provider-chip, .control-mode-btn,
.run-btn, .step-btn, .abort-btn, .palette-btn, .settings-btn,
.pending-input button {
  min-height: 28px;
}
.pending-input button { min-width: 28px; }
`;
