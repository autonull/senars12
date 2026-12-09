/**
 * Command Manifest — Centralized command registration.
 *
 * Single source of truth for all top-level commands.
 * Each entry points to a module that exports a CommandModule and registers subcommands.
 *
 * `modulePath` is an explicit `.js` file path relative to this file's
 * directory: the publish build emits `.js` siblings, and plain Node ESM
 * (the tarball runtime) resolves neither extensionless nor directory
 * specifiers, while tsx resolves `.js` onto the `.ts` source in dev.
 * Only real command modules are registered here — stub/fake commands
 * were de-advertised under TODO16 R21 (capability homes named there).
 */

export interface CommandManifestEntry {
  /** Command name (e.g., "run", "serve", "config"). */
  name: string;
  /** Module path relative to src/commands' parent (e.g., "./commands/run.js", "./commands/serve/index.js"). */
  modulePath: string;
  /** Short description for root help. */
  description: string;
}

/** All top-level commands. Order determines help display order. */
export const commandManifest: CommandManifestEntry[] = [
  { name: 'run', modulePath: './commands/run.js', description: 'Run agent with profile (default)' },
  { name: 'bot', modulePath: './commands/bot.js', description: 'Interactive agent REPL (chat)' },
  {
    name: 'serve',
    modulePath: './commands/serve/index.js',
    description: 'Server commands (MCP, HTTP, WebSocket)',
  },
  { name: 'logic', modulePath: './commands/logic/index.js', description: 'Logic tool commands' },
  {
    name: 'demo',
    modulePath: './commands/demo/index.js',
    description: 'Demo commands (imagine, record, edit, diff, replay, list, create)',
  },
  {
    name: 'doctor',
    modulePath: './commands/doctor/index.js',
    description: 'Health check and diagnostic commands',
  },
  {
    name: 'config',
    modulePath: './commands/config/index.js',
    description: 'Configuration commands (validate, get, set, list)',
  },
  {
    name: 'memory',
    modulePath: './commands/memory/index.js',
    description: 'Memory commands (inspect, export, import)',
  },
  {
    name: 'model',
    modulePath: './commands/model/index.js',
    description: 'Model commands (list, pull, remove)',
  },
  { name: 'edge', modulePath: './commands/edge/index.js', description: 'Edge worker commands' },
  { name: 'observe', modulePath: './commands/observe/index.js', description: 'Self-observation & repair loop' },
  {
    name: 'completion',
    modulePath: './commands/completion.js',
    description: 'Generate shell completions',
  },
];
