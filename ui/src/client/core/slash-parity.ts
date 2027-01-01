/**
 * CLI slash-command parity table. Pure data shared by the composer dispatch,
 * capability-map generation and parity tests; no DOM or runtime imports.
 */
export type SlashParityStatus = 'UI-wired' | 'protocol-ready' | 'CLI-only' | 'missing probe';

export interface SlashCommandParity {
  readonly command: string;
  readonly usage: string;
  readonly description: string;
  readonly status: SlashParityStatus;
  readonly uiCommand?: string;
  readonly surface?: string;
  readonly reason?: string;
}

export const SLASH_COMMAND_PARITY: readonly SlashCommandParity[] = [
  { command: '/ask', usage: '/ask <narsese>', description: 'Ask a question in Narsese', status: 'UI-wired', uiCommand: 'reasoning.submit' },
  { command: '/auth', usage: '/auth', description: 'Authentication setup', status: 'CLI-only', reason: 'Credential setup is CLI-only; provider settings live in the provider overlay.' },
  { command: '/believe', usage: '/believe <narsese>', description: 'Add a Narsese belief', status: 'UI-wired', uiCommand: 'reasoning.submit' },
  { command: '/clear', usage: '/clear', description: 'Clear conversation history', status: 'UI-wired' },
  { command: '/concept', usage: '/concept <term>', description: 'Show concept details', status: 'protocol-ready', reason: 'Knowledge/graph inspect concepts; no dedicated slash term query yet.' },
  { command: '/concepts', usage: '/concepts [filter]', description: 'List concepts', status: 'protocol-ready', reason: 'Knowledge claims and graph sources list concepts; no slash query yet.' },
  { command: '/config', usage: '/config <key> <value>', description: 'Set a config value', status: 'UI-wired' },
  { command: '/connect', usage: '/connect ...', description: 'Configure a connection', status: 'protocol-ready', reason: 'Connections protocol frames exist; drawer Operate panel configures them.' },
  { command: '/connections', usage: '/connections', description: 'List connections', status: 'protocol-ready', reason: 'Connections protocol frames exist; drawer Operate panel shows them.' },
  { command: '/derive', usage: '/derive [n]', description: 'Run inference cycles', status: 'UI-wired', uiCommand: 'reasoning.run' },
  { command: '/drive', usage: '/drive <name>', description: 'Show drive details', status: 'protocol-ready', surface: 's-drive-inspector', reason: 'Observed drive urgency is shown in the inspector; per-drive satisfaction detail is not exposed by protocol.' },
  { command: '/drives', usage: '/drives', description: 'Show drive states', status: 'UI-wired', uiCommand: 'workspace.focus-surface', surface: 's-drive-inspector' },
  { command: '/episode', usage: '/episode <index>', description: 'Show episode details', status: 'CLI-only', reason: 'Episodic memory has no Workspace protocol frame yet.' },
  { command: '/episodes', usage: '/episodes [n]', description: 'Show recent episodes', status: 'CLI-only', reason: 'Episodic memory has no Workspace protocol frame yet.' },
  { command: '/focus', usage: '/focus <term>', description: 'Focus a concept in the graph', status: 'UI-wired' },
  { command: '/forget', usage: '/forget', description: 'Clear episodic memory', status: 'CLI-only', reason: 'Episodic memory clearing has no protocol or destructive-action surface.' },
  { command: '/goal', usage: '/goal <narsese>', description: 'Set a Narsese goal', status: 'UI-wired', uiCommand: 'reasoning.submit' },
  { command: '/help', usage: '/help', description: 'Show available commands', status: 'UI-wired', uiCommand: 'overlay.palette' },
  { command: '/lens', usage: '/lens belief|goal|contradiction', description: 'Switch cognitive lens', status: 'UI-wired' },
  { command: '/list', usage: '/list', description: 'List concepts', status: 'protocol-ready', reason: 'Knowledge claims expose the list; no slash query yet.' },
  { command: '/lm-status', usage: '/lm-status', description: 'Show LM status', status: 'UI-wired', uiCommand: 'overlay.provider' },
  { command: '/lm-switch', usage: '/lm-switch <model>', description: 'Switch LM model', status: 'protocol-ready', uiCommand: 'overlay.provider', reason: 'Provider overlay switches providers/models; slash argument switching is CLI-only.' },
  { command: '/load', usage: '/load <filename>', description: 'Load beliefs from a file', status: 'CLI-only', reason: 'Filesystem access is CLI-only; browser Workspace has no file load path.' },
  { command: '/logic', usage: '/logic [prove|model|counterexample|check|convert]', description: 'Open or select the logic workbench operation', status: 'UI-wired', uiCommand: 'workspace.focus-surface', surface: 'lazy-logic-workbench' },
  { command: '/quit', usage: '/quit', description: 'Exit the CLI / disconnect', status: 'CLI-only', reason: 'Browser sessions close the tab; no quit command can end the page.' },
  { command: '/rl-status', usage: '/rl-status', description: 'Show RLFP status', status: 'CLI-only', reason: 'RLFP trajectory/preference status has no protocol frame yet (P2 inspector).' },
  { command: '/run', usage: '/run [n]', description: 'Run inference cycles', status: 'UI-wired', uiCommand: 'reasoning.run' },
  { command: '/save', usage: '/save <filename>', description: 'Save memory to a file', status: 'CLI-only', reason: 'Filesystem access is CLI-only; artifacts/share links cover export in Workspace.' },
  { command: '/self', usage: '/self', description: 'Show self-reasoning state', status: 'CLI-only', reason: 'ReasoningAboutReasoning state has no protocol frame; only self-mod status/proposals are exposed.' },
  { command: '/self-history', usage: '/self-history', description: 'Show self-reasoning trace', status: 'CLI-only', reason: 'ReasoningAboutReasoning trace has no protocol frame yet.' },
  { command: '/self-metrics', usage: '/self-metrics', description: 'Show self-reasoning metrics', status: 'CLI-only', reason: 'ReasoningAboutReasoning metrics have no protocol frame yet.' },
  { command: '/self-propose-plan', usage: '/self-propose-plan <title>', description: 'Propose a successor plan', status: 'CLI-only', reason: 'Successor-plan policy lifecycle has no protocol frame; selfmod.propose handles source patches only.' },
  { command: '/self-reflect', usage: '/self-reflect', description: 'Trigger self-reflection', status: 'CLI-only', reason: 'ReasoningAboutReasoning reflection has no protocol frame yet.' },
  { command: '/stats', usage: '/stats [detail]', description: 'Show system statistics', status: 'protocol-ready', reason: 'Status rail/telemetry show live metrics; slash statistics are not wired.' },
  { command: '/truth', usage: '/truth <term>', description: 'Show a term truth value', status: 'protocol-ready', reason: 'Knowledge claims show truth values; no slash term query yet.' },
];

export const slashParityFor = (command: string): SlashCommandParity | undefined =>
  SLASH_COMMAND_PARITY.find((entry) => entry.command === command);
