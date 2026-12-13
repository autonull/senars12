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
  /**
   * Optional lazy subcommand modules (name → modulePath, same relative
   * convention). When present, the router imports only the invoked
   * subcommand's module after the group module (TODO17 S3: serve's
   * http/ws/mcp graphs are heavy; importing all three cost ~900ms of
   * every `serve *` launch, strobe/timing evidence in TODO17 §6 S3).
   */
  subcommands?: Readonly<Record<string, string>>;
}

/** All top-level commands. Order determines help display order. */
export const commandManifest: CommandManifestEntry[] = [
  {
    name: 'setup',
    modulePath: './commands/setup.js',
    description: 'Guided first-run setup (detect a local model, fetch one if missing)',
  },
  { name: 'run', modulePath: './commands/run.js', description: 'Run agent with profile (default)' },
  { name: 'bot', modulePath: './commands/bot.js', description: 'Interactive agent REPL (chat)' },
  {
    name: 'serve',
    modulePath: './commands/serve/index.js',
    description: 'Server commands (MCP, HTTP, WebSocket)',
    subcommands: {
      http: './commands/serve/http.js',
      ws: './commands/serve/ws.js',
      mcp: './commands/serve/mcp.js',
    },
  },
  { name: 'logic', modulePath: './commands/logic/index.js', description: 'Logic tool commands' },
  {
    name: 'demo',
    modulePath: './commands/demo/index.js',
    description: 'Demo commands (imagine, record, edit, diff, replay, list, create)',
    subcommands: {
      imagine: './commands/demo/imagine.js',
      record: './commands/demo/record.js',
      edit: './commands/demo/edit.js',
      diff: './commands/demo/diff.js',
      replay: './commands/demo/replay.js',
      list: './commands/demo/list.js',
      create: './commands/demo/create.js',
    },
  },
  {
    name: 'doctor',
    modulePath: './commands/doctor/index.js',
    description: 'Health check and diagnostic commands',
    subcommands: {
      check: './commands/doctor/check.js',
      status: './commands/doctor/status.js',
      report: './commands/doctor/report.js',
      tune: './commands/doctor/tune.js',
      bench: './commands/doctor/bench.js',
    },
  },
  {
    name: 'config',
    modulePath: './commands/config/index.js',
    description: 'Configuration commands (validate, get, set, list)',
    subcommands: {
      validate: './commands/config/validate.js',
      get: './commands/config/get.js',
      set: './commands/config/set.js',
      list: './commands/config/list.js',
    },
  },
  {
    name: 'memory',
    modulePath: './commands/memory/index.js',
    description: 'Memory commands (inspect, export, import)',
    subcommands: {
      inspect: './commands/memory/inspect.js',
      export: './commands/memory/export.js',
      import: './commands/memory/import.js',
    },
  },
  {
    name: 'model',
    modulePath: './commands/model/index.js',
    description: 'Model commands (list, pull, remove)',
    subcommands: {
      list: './commands/model/list.js',
      pull: './commands/model/pull.js',
      remove: './commands/model/remove.js',
    },
  },
  {
    name: 'edge',
    modulePath: './commands/edge/index.js',
    description: 'Edge worker commands',
    subcommands: { run: './commands/edge/run.js' },
  },
  { name: 'observe', modulePath: './commands/observe/index.js', description: 'Self-observation & repair loop' },
  {
    name: 'completion',
    modulePath: './commands/completion.js',
    description: 'Generate shell completions',
  },
];
