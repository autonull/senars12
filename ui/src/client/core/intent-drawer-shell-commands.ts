import { command, type IntentDescriptor } from '../framework/intent';
import { eventBus } from './events';
import { togglePanel } from './intent-registry';
import { PANEL_KINDS, panelDef } from './panel-defs';
import { applyShellPreset } from './store';
import { SHELL_PRESETS } from './ui-shell';

export const drawerCommands = (): IntentDescriptor[] =>
  (
    [
      ['chat', 'Chat', 'Conversation and answers with Why?'],
      ['knowledge', 'Knowledge', 'Claims, memory, context, MeTTa'],
      ['agent', 'Agent', 'Runs, approvals, activity, replay'],
      ['operate', 'Operate', 'Components, connections, bootstrap'],
    ] as const
  ).map(([section, label, keywords]) =>
    command(
      `panel.${section}`,
      `Open ${label}`,
      'Panels',
      () => eventBus.emit('drawer:open', { section }),
      { keywords }
    )
  );

export const shellCommands = (): IntentDescriptor[] =>
  SHELL_PRESETS.map((preset) =>
    command(
      `view.shell.${preset.id}`,
      `Shell: ${preset.label}`,
      'View',
      () => applyShellPreset(preset.id),
      { undo: 'ui', keywords: `interface layout chrome ${preset.id}` }
    )
  );

export const panelCommands: IntentDescriptor[] = PANEL_KINDS.map(
  (id): IntentDescriptor =>
    command(`view.panel.${id}`, `Toggle ${panelDef(id).label}`, 'View', () => togglePanel(id), {
      keywords: `panel toggle show hide ${id}`,
    })
);
