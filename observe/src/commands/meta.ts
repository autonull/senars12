/**
 * Light observe command metadata (name/description/usage only).
 *
 * Handlers spread their entry from here, so the bin router can build
 * subcommand stubs (help routing) without importing the handler graph;
 * the full commands load only inside `main()` (TODO17 S4).
 */
export interface ObserveCommandMeta {
  readonly name: string;
  readonly description: string;
  readonly usage: string;
}

export const OBSERVE_COMMAND_META = {
  list: {
    name: 'list',
    description: 'List available observe programs',
    usage: 'senars observe list',
  },
  run: {
    name: 'run',
    description: 'Run a program with observation (use --program all for all programs)',
    usage:
      'senars observe run --program <id|all> [--seed <n>] [--live] [--surfaces console,ui] [--ui-url <url>] [--publish] [--watch] [--live-tour]',
  },
  batch: {
    name: 'batch',
    description: 'Run multiple programs in batch',
    usage:
      'senars observe batch --programs <id1,id2,...> [--parallel <N>] [--live] [--surfaces console,ui] [--ui-url <url>] [--json]',
  },
  'promote-batch': {
    name: 'promote-batch',
    description: 'Promote multiple runs to regression fixtures',
    usage: 'senars observe promote-batch --runs <id1,id2,...>',
  },
  record: {
    name: 'record',
    description: 'Record any command (debugging/education)',
    usage:
      'senars observe record --command <cmd> --name <name> [--surfaces console,ui] [--ui-url <url>] [--live]',
  },
  review: {
    name: 'review',
    description: 'Review a run bundle',
    usage: 'senars observe review <runId>',
  },
  verify: {
    name: 'verify',
    description: 'Verify a repair task in shadow worktree',
    usage: 'senars observe verify --task <file> --worktree <path>',
  },
  diff: {
    name: 'diff',
    description: 'Compare two runs',
    usage: 'senars observe diff <runA> <runB>',
  },
  bisect: {
    name: 'bisect',
    description: 'Bisect regression (supports --task-signature for repair task bisect)',
    usage: 'senars observe bisect --program <id> --good <sha> --bad <sha> [--task-signature <sig>]',
  },
  'replay-task': {
    name: 'replay-task',
    description: 'Replay a repair task at a specific commit',
    usage: 'senars observe replay-task --task <id> --commit <sha>',
  },
  promote: {
    name: 'promote',
    description: 'Promote verified fix to regression fixture (respects risk tier)',
    usage: 'senars observe promote <runId> [--task <file>] [--force]',
  },
  export: {
    name: 'export',
    description: 'Export bundle to GIF/webm/cast/report/mermaid',
    usage:
      'senars observe export <runId> --format <gif|webm|cast|report|mermaid> [--output <path>] [--scope @senars/*] [--external] [--threshold 10000] [--direction TB|LR]',
  },
  replay: {
    name: 'replay',
    description: 'Replay console cast or serve video',
    usage: 'senars observe replay <runId> [--speed 1x|2x|4x] [--serve] [--port <n>]',
  },
  drift: {
    name: 'drift',
    description: 'Check for drift against baseline',
    usage: 'senars observe drift <runId>',
  },
  tour: {
    name: 'tour',
    description: 'Generate narrative tour from run',
    usage: 'senars observe tour <runId> [--format json|markdown] [--output <path>]',
  },
  repair: {
    name: 'repair',
    description: 'Execute repair in shadow worktree',
    usage:
      'senars observe repair --task <file> [--worktree-id <id>] [--auto-promote] [--skip-verify]',
  },
  doctor: {
    name: 'doctor',
    description: 'Diagnose observation system health',
    usage: 'senars observe doctor [--check ci] [--verbose]',
  },
  view: {
    name: 'view',
    description: 'Interactive dashboard for a run bundle',
    usage: 'senars observe view <runId> [--port <n>] [--open]',
  },
  repl: {
    name: 'repl',
    description: 'REPL for bundle inspection',
    usage: 'senars observe repl <runId>',
  },
  vgate: {
    name: 'vgate',
    description: 'Run validation gates (V1-V5)',
    usage:
      'senars observe vgate <replay|promote|perf|drift|audit|all> [--capture-baseline] [--threshold <ratio>] [options]',
  },
  metrics: {
    name: 'metrics',
    description: 'Manage Prometheus metrics HTTP server',
    usage:
      'senars observe metrics <start|stop|status> [--port <port>] [--host <host>] [--path <path>]',
  },
  'concept-forge': {
    name: 'concept-forge',
    description: 'Resolve ambiguous NL to Narsese interpretations (human-in-the-loop)',
    usage: 'senars observe concept-forge --text "<text>" [--interactive]',
  },
  nightly: {
    name: 'nightly',
    description: 'Run every program across seeds and compare against the performance baseline',
    usage:
      'senars observe nightly [--seeds <n>] [--programs <id,...>] [--quick] [--threshold <ratio>] [--update-baseline]',
  },
} as const satisfies Record<string, ObserveCommandMeta>;

export type ObserveCommandName = keyof typeof OBSERVE_COMMAND_META;

export const observeCommandMeta = <K extends ObserveCommandName>(name: K): ObserveCommandMeta =>
  OBSERVE_COMMAND_META[name];

export const observeCommandMetas: readonly ObserveCommandMeta[] =
  Object.values(OBSERVE_COMMAND_META);
