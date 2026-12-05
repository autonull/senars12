/**
 * Shared app-shell components — barrel export.
 */
export { AppChrome } from './app-chrome';
export type { ComposerSurface } from './composer-controls';

export { ComposerControls, hasGraphSurface } from './composer-controls';
export {
  applyGlobals,
  compositionFromUrl,
  compositionToSearch,
  DEFAULT_PRESET,
  FILTER_ALL,
  resolveGlobals,
  resolveLayout,
} from './config-sync';
export type { GraphToolbarConfig } from './graph-toolbar';
export { GraphToolbar } from './graph-toolbar';
export type { GraphViewportWrapperConfig } from './graph-viewport-wrapper';
export { GraphViewportWrapper } from './graph-viewport-wrapper';
export type { SelectOption } from './toolbar-select';
export { ToolbarSelect } from './toolbar-select';
export type { GraphProjectionConfig, UseGraphProjectionReturn } from './workspace-graph-projector';
export { createGraphProjector } from './workspace-graph-projector';
