import type { CommandHandler } from './index.js';

export function observeHelp(commands: Map<string, CommandHandler>): string {
  const cmdLines = [...commands.entries()].map(
    ([name, cmd]) => `  ${name.padEnd(10)} ${cmd.description}`
  );
  return `
senars observe — Self-observation & repair loop

USAGE:
  senars observe <command> [options]

COMMANDS:
${cmdLines.join('\n')}

OPTIONS:
  --program, -p       Program ID (for run)
  --live              Use live lane (real-time, non-deterministic)
  --publish           Publish GIF/cast/report to generated/observations
  --surfaces          Comma-separated: console,ui (default: console)
  --ui-url, -u        URL to navigate to for UI recording
  --task              Repair task JSON file (for verify)
  --worktree          Shadow worktree path (for verify)
  --good              Good commit SHA (for bisect)
  --bad               Bad commit SHA (for bisect)
  --format            Export format: gif|webm|cast|report (for export)
  --output            Output path (for export)
  --speed             Replay speed: 1x|2x|4x (for replay)
  --seeds             Seeds per program (for nightly, default: 5)
  --update-baseline   Replace the saved nightly baseline (for nightly)

EXAMPLES:
  senars observe list
  senars observe run --program contradictory_sensors
  senars observe run --program temporal_reasoning --live
  senars observe run --program contradictory_sensors --surfaces console,ui --ui-url http://localhost:3000
  senars observe record --command "pnpm senars run --profile agent" --name my-debug
  senars observe record --command "npx serve dist" --name ui-demo --surfaces console,ui --ui-url http://localhost:3000
  senars observe verify --task .cache/observations/.../repair-task.json --worktree .shadow/abc123
  senars observe diff runA runB
  senars observe bisect --program contradictory_sensors --good abc123 --bad def456
  senars observe promote verify_123
  senars observe export run123 --format gif --output demo.gif
  senars observe replay run123 --speed 2x --serve
`;
}
