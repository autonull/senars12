/**
 * Shared CLI utilities for entry points — argument parsing, help display, common patterns.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { type Flags, parseFlags } from '@senars/util/cli';
import { errMsg } from '@senars/util/error';
import type { CommandModule } from './cli';

/** Format an error for CLI output. */
export function formatError(err: unknown, json: boolean, context?: string): string {
  const message = context ? `${context}: ${errMsg(err)}` : errMsg(err);
  return json ? JSON.stringify({ error: message }) : `Error: ${message}`;
}

/** Standard help section. */
export interface HelpSection {
  title: string;
  lines: string[];
}

/** Build help text from sections. */
export function buildHelp(sections: HelpSection[]): string {
  return sections
    .map((s) => (s.title ? `\n${s.title}:\n` : '') + s.lines.map((l) => `  ${l}`).join('\n'))
    .join('\n');
}

/** Common flag definitions for entry points. */
export interface CommonFlags {
  help: boolean;
  json: boolean;
  version: boolean;
  profile?: string;
  /** Explicit config file path (`--config <path>`), overriding `SENARS_CONFIG` and the default file. */
  configPath?: string;
  webUI: boolean;
  webUIPort?: number;
  verbose: boolean;
  quiet: boolean;
  /** `senars run` autonomy switches (`--auto`, `--safe-mode`, `--auto-mode`, `--auto-hz`, `--auto-max-cycles`). */
  auto?: boolean;
  safeMode?: boolean;
  autoMode?: string;
  autoHz?: number;
  autoMaxCycles?: number;
}

/** Parse common flags used by multiple entry points. */
export function parseCommonFlags(flags: Flags): CommonFlags {
  return {
    help: flags.has('--help', '-h'),
    json: flags.has('--json'),
    version: flags.has('--version', '-v'),
    profile: flags.str('--profile', flags.str('-p', '')) || undefined,
    configPath: flags.str('--config') || undefined,
    webUI: flags.has('--web-ui', '--webui'),
    webUIPort: flags.num('--port', flags.num('-P', 0)) || undefined,
    verbose: flags.has('--verbose'),
    quiet: flags.has('--quiet'),
    auto: flags.has('--auto'),
    safeMode: flags.has('--safe-mode'),
    autoMode: flags.str('--auto-mode') || undefined,
    autoHz: flags.num('--auto-hz', 0) || undefined,
    autoMaxCycles: flags.num('--auto-max-cycles', 0) || undefined,
  };
}

/** Show help and exit. */
export function showHelpAndExit(sections: HelpSection[], code = 0): never {
  console.log(buildHelp(sections));
  process.exit(code);
}

/**
 * Get the `senars` package version by walking up from this module — never
 * from `process.cwd()`, which on an installed CLI is the user's directory
 * (the old cwd-relative read reported `0.0.0` everywhere outside the repo).
 * Prefers the package literally named `senars`; otherwise the nearest
 * non-`0.0.0` version found on the way up.
 */
export function getVersion(startDir: string = import.meta.dirname): string {
  let fallback: string | undefined;
  for (let dir = startDir, depth = 0; depth < 10; depth++, dir = dirname(dir)) {
    try {
      const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf-8')) as {
        name?: string;
        version?: string;
      };
      if (pkg.name === 'senars' && pkg.version) return pkg.version;
      fallback ??= pkg.version && pkg.version !== '0.0.0' ? pkg.version : undefined;
    } catch {
      /* keep walking */
    }
    if (dirname(dir) === dir) break;
  }
  return fallback ?? '0.0.0';
}

/** Standard entry point sections. */
export const standardSections = {
  usage: (cmd: string, description: string) => ({
    title: 'Usage',
    lines: [`${cmd} [options]`, '', description],
  }),
  examples: (examples: string[]) => ({
    title: 'Examples',
    lines: examples,
  }),
};

/** Run a CLI command with standard error handling. */
export async function runCLI<T>(
  main: (flags: CommonFlags, positional: string[]) => Promise<T>,
  options: { sections: HelpSection[]; positionalName?: string; version?: string } = { sections: [] }
): Promise<T> {
  const flags = parseFlags();
  const common = parseCommonFlags(flags);

  if (common.version) {
    console.log(options.version ?? getVersion());
    process.exit(0);
  }

  if (common.help) {
    showHelpAndExit(options.sections);
  }

  try {
    return await main(common, flags.positional);
  } catch (err) {
    if (!common.quiet) {
      console.error(formatError(err, common.json));
    }
    process.exit(1);
  }
}

/** Run a command module when its file is the process entry point. */
export function runCommandModule(moduleUrl: string, command: CommandModule): void {
  if (moduleUrl !== `file://${process.argv[1]}`) return;
  void runCLI(command.main, { sections: command.sections, version: '0.0.0' });
}

/** Start Web UI if enabled (shared across entry points). */
export async function maybeStartWebUI(
  agent: unknown,
  enabled: boolean,
  port?: number,
  logger?: { info: (msg: string) => void; error: (msg: string, err: Error) => void }
): Promise<void> {
  if (!enabled) return;
  try {
    const { startAgentUI } = await import('@senars/ui/server');
    await startAgentUI(agent as never, { port: port ?? 8765 });
    logger?.info(`Web UI at http://localhost:${port ?? 8765}`);
  } catch (err) {
    logger?.error('Web UI failed to start', err as Error);
  }
}

/** Create a standard profile selector help section. */
export function profileHelpSection(
  profiles: Array<{ id: string; name: string; description: string }>
): HelpSection {
  return {
    title: 'Profiles',
    lines: [
      `--profile <kind>    Select profile: ${profiles.map((p) => p.id).join(' | ')}`,
      ...profiles.map((p) => `  ${p.id.padEnd(12)} ${p.name} - ${p.description}`),
    ],
  };
}

/** Memoized genome registry accessor to avoid repeated instantiation. */
let _genomeRegistry: ReturnType<typeof getGenomeRegistry> | null = null;

export function getGenomeRegistry(): Promise<
  Awaited<ReturnType<typeof import('@senars/surface/genome/index').createGenomeRegistry>>
> {
  if (!_genomeRegistry) {
    _genomeRegistry = import('@senars/surface/genome/index').then((m) => m.createGenomeRegistry());
  }
  return _genomeRegistry;
}

/** Format a list of profiles for console output. */
export function formatProfileList(
  profiles: Array<{
    id: string;
    name: string;
    description: string;
    requiresLM: boolean;
    faculties: readonly string[];
    oracles: readonly string[];
    artifacts: readonly string[];
  }>
): string {
  return profiles
    .map(
      (p) =>
        `  ${p.id.padEnd(12)} ${p.name}\n` +
        `    ${p.description}\n` +
        `    LM Required: ${p.requiresLM ? 'Yes' : 'No'}\n` +
        `    Faculties: ${p.faculties.join(', ')}\n` +
        `    Oracles: ${p.oracles.join(', ')}\n` +
        `    Packs: ${p.artifacts.join(', ')}`
    )
    .join('\n\n');
}

/** Format a list of domain packs for console output. */
export function formatPackList(
  packs: Record<
    string,
    { name: string; description: string; faculties: string[]; oracles: string[] }
  >
): string {
  return Object.entries(packs)
    .map(
      ([key, pack]) =>
        `  ${key.padEnd(20)} ${pack.name}\n` +
        `    ${pack.description}\n` +
        `    Faculties: ${pack.faculties.join(', ')}\n` +
        `    Oracles: ${pack.oracles.join(', ')}`
    )
    .join('\n\n');
}

/** Shared schema registration for MCP server. */
export async function registerDefaultMCPSchemas(
  genome: Awaited<ReturnType<typeof getGenomeRegistry>>
): Promise<void> {
  const { z } = await import('zod');
  const { intBetween, unitInterval } = await import('@senars/config/boundary');

  genome.register({
    id: 'task',
    name: 'Task',
    schema: z.object({
      id: z.string(),
      description: z.string(),
      priority: intBetween(0, 10),
      tags: z.array(z.string()).optional(),
    }),
    description: 'A task to execute',
    mcpTool: { name: 'task.create', description: 'Create a task', handler: 'handleTaskCreate' },
    elicitation: { title: 'Create Task', description: 'Enter task details' },
  });

  genome.register({
    id: 'belief',
    name: 'Belief',
    schema: z.object({
      term: z.string(),
      truth: z.object({ f: unitInterval, c: unitInterval }),
      tags: z.array(z.string()).optional(),
    }),
    description: 'A belief statement',
    mcpTool: { name: 'belief.add', description: 'Add a belief', handler: 'handleBeliefAdd' },
    elicitation: { title: 'Add Belief', description: 'Enter belief details' },
  });
}
