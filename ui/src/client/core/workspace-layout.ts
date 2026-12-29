/**
 * Workspace layout controller seam. Hosts register one controller; intents,
 * keyboard shortcuts and the visible layout menu all dispatch through it.
 */
import { atom } from '../kernel/state';
import type { WorkspaceLayout } from '../framework/layout';

export type LayoutAction =
  | 'split-right'
  | 'split-down'
  | 'close'
  | 'reopen'
  | 'focus-next'
  | 'focus-prev'
  | 'reorder-left'
  | 'reorder-right'
  | 'tab-next'
  | 'maximize'
  | 'float'
  | 'popout'
  | 'dock'
  | 'reset';

export const layoutIntentId = (action: LayoutAction): string =>
  action === 'tab-next' ? 'workspace.layout.tab' : `workspace.layout.${action}`;

export const LAYOUT_ACTIONS: readonly LayoutAction[] = [
  'split-right',
  'split-down',
  'close',
  'reopen',
  'focus-next',
  'focus-prev',
  'reorder-left',
  'reorder-right',
  'tab-next',
  'maximize',
  'float',
  'popout',
  'dock',
  'reset',
];

export type LayoutMode = 'none' | 'dock' | 'grid' | 'tabs';
export type LayoutAvailability = { readonly available: boolean; readonly reason?: string };

export interface LayoutContext {
  readonly mode: LayoutMode;
  readonly supportsDocking: boolean;
  readonly activePaneId?: string;
  readonly activePaneTitle?: string;
  readonly paneCount: number;
  readonly closedCount: number;
  readonly maximized: boolean;
  readonly floating: boolean;
  readonly groupCount: number;
  readonly tabCount: number;
  readonly tabIndex: number;
}

export interface LayoutSnapshot extends LayoutContext {
  readonly actions: Readonly<Record<LayoutAction, LayoutAvailability>>;
}

export interface WorkspaceLayoutController {
  run(action: LayoutAction): boolean;
  reset(ast?: WorkspaceLayout): boolean;
  serialize(): unknown;
}

const unavailable = (reason: string): LayoutAvailability => ({ available: false, reason });
const available: LayoutAvailability = { available: true };

export const layoutActionsFor = (
  context: Omit<LayoutContext, 'activePaneTitle'> & { activePaneTitle?: string }
): Record<LayoutAction, LayoutAvailability> => {
  const none = context.mode === 'none';
  if (none) {
    return Object.fromEntries(
      LAYOUT_ACTIONS.map((action) => [action, unavailable('No layout host is mounted')])
    ) as Record<LayoutAction, LayoutAvailability>;
  }
  const hasPane = Boolean(context.activePaneId);
  const docking = context.mode === 'dock' && context.supportsDocking;
  const touchReason = 'Docking is unavailable on touch or narrow layouts';
  const noPane = 'No active pane';
  return {
    'split-right': docking
      ? hasPane
        ? available
        : unavailable(noPane)
      : unavailable(touchReason),
    'split-down': docking
      ? hasPane
        ? available
        : unavailable(noPane)
      : unavailable(touchReason),
    close: hasPane ? available : unavailable(noPane),
    reopen:
      context.closedCount > 0 ? available : unavailable('No closed panes to reopen'),
    'focus-next':
      context.paneCount > 1 ? available : unavailable('Only one pane is open'),
    'focus-prev':
      context.paneCount > 1 ? available : unavailable('Only one pane is open'),
    'reorder-left':
      docking && hasPane
        ? context.tabCount > 1 && context.tabIndex > 0
          ? available
          : unavailable('No tab to the left')
        : unavailable(touchReason),
    'reorder-right':
      docking && hasPane
        ? context.tabCount > 1 && context.tabIndex < context.tabCount - 1
          ? available
          : unavailable('No tab to the right')
        : unavailable(touchReason),
    'tab-next':
      docking && hasPane
        ? context.groupCount > 1
          ? available
          : unavailable('Split a pane first to move tabs between groups')
        : unavailable(touchReason),
    maximize: docking
      ? hasPane
        ? available
        : unavailable(noPane)
      : unavailable(touchReason),
    float: docking
      ? hasPane
        ? context.floating
          ? unavailable('Active pane is already floating')
          : available
        : unavailable(noPane)
      : unavailable(touchReason),
    popout: docking
      ? hasPane
        ? available
        : unavailable(noPane)
      : unavailable(touchReason),
    dock: docking
      ? hasPane
        ? context.floating
          ? available
          : unavailable('Active pane is already docked')
        : unavailable(noPane)
      : unavailable(touchReason),
    reset: available,
  };
};

const initialSnapshot = (): LayoutSnapshot => {
  const base: LayoutContext = {
    mode: 'none',
    supportsDocking: false,
    paneCount: 0,
    closedCount: 0,
    maximized: false,
    floating: false,
    groupCount: 0,
    tabCount: 0,
    tabIndex: -1,
  };
  return { ...base, actions: layoutActionsFor(base) };
};

export const $layoutState = atom<LayoutSnapshot>(initialSnapshot());

let activeController: WorkspaceLayoutController | null = null;

export const setLayoutController = (controller: WorkspaceLayoutController | null): void => {
  activeController = controller;
  if (!controller) $layoutState.set(initialSnapshot());
};

export const getLayoutController = (): WorkspaceLayoutController | null => activeController;

export const setLayoutContext = (context: LayoutContext): void => {
  $layoutState.set({ ...context, actions: layoutActionsFor(context) });
};

export const layoutAvailability = (action: LayoutAction): LayoutAvailability =>
  $layoutState.get().actions[action] ?? unavailable('Unknown layout action');

export const runLayoutAction = (action: LayoutAction): boolean => {
  const gate = layoutAvailability(action);
  if (!gate.available) return false;
  if (action === 'reset') return activeController?.reset() ?? false;
  return activeController?.run(action) ?? false;
};

export const resetLayout = (ast?: WorkspaceLayout): boolean =>
  activeController?.reset(ast) ?? false;
