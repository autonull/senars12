import { command, type IntentDescriptor, type IntentPayload } from '../framework/intent';
import { eventBus } from './events';
import { type LayoutAction, layoutAvailability, runLayoutAction } from './workspace-layout';
import { $uiUndoDepth, undoLastUi } from './undo';

export const layoutCommand = (
  action: LayoutAction,
  id: string,
  title: string,
  keywords: string
): IntentDescriptor =>
  command(
    id,
    title,
    'Layout',
    () => {
      runLayoutAction(action);
    },
    {
      availability: () => layoutAvailability(action),
      undo: action === 'reset' ? 'none' : 'ui',
      icon: 'layout',
      keywords: `layout dock pane ${action} ${keywords}`,
    }
  );

export const layoutCommands = (): IntentDescriptor[] => [
  layoutCommand(
    'split-right',
    'workspace.layout.split-right',
    'Split pane right',
    'vertical column'
  ),
  layoutCommand('split-down', 'workspace.layout.split-down', 'Split pane down', 'horizontal row'),
  layoutCommand('close', 'workspace.layout.close', 'Close active pane', 'hide remove'),
  layoutCommand('reopen', 'workspace.layout.reopen', 'Reopen closed pane', 'restore show'),
  layoutCommand('focus-next', 'workspace.layout.focus-next', 'Focus next pane', 'cycle'),
  layoutCommand('focus-prev', 'workspace.layout.focus-prev', 'Focus previous pane', 'cycle'),
  layoutCommand('reorder-left', 'workspace.layout.reorder-left', 'Move tab left', 'tab reorder'),
  layoutCommand('reorder-right', 'workspace.layout.reorder-right', 'Move tab right', 'tab reorder'),
  layoutCommand('tab-next', 'workspace.layout.tab', 'Move pane to next group', 'tab move group'),
  layoutCommand('maximize', 'workspace.layout.maximize', 'Maximize or restore pane', 'fullscreen'),
  layoutCommand('float', 'workspace.layout.float', 'Float active pane', 'window'),
  layoutCommand('popout', 'workspace.layout.popout', 'Pop out active pane', 'window external'),
  layoutCommand('dock', 'workspace.layout.dock', 'Dock active pane', 'return'),
  layoutCommand('reset', 'workspace.layout.reset', 'Restore preset layout', 'default reset'),
];

export const workspaceUndo = command(
  'workspace.undo',
  'Undo UI action',
  'View',
  () => {
    undoLastUi();
  },
  {
    available: () => $uiUndoDepth.get() > 0,
    disabledReason: 'Nothing to undo.',
    keywords: 'undo ui layout editor draft selection',
  }
);
