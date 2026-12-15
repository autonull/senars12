#!/usr/bin/env tsx

/**
 * `pnpm senars` / `npx senars` — unified CLI entry point.
 *
 * Profiles as data: logic, coprocessor, agent, device (+ domain packs).
 * Device profile imports zero LM.
 *
 * All subcommands are registered via command manifest.
 * This file is a thin router that dispatches to the command registry.
 */

import { commandManifest } from './commands/manifest';
import { dispatch, registerCommand, registerSubcommand } from './lib/cli';
import {
  type HelpSection,
  parseCommonFlags,
  profileHelpSection,
  standardSections,
} from './lib/cli-utils';
import { listProfiles } from '@senars/profiles/index';
import { runEntrypointIfMain } from './lib/fatal-error';

/**
 * Build help sections from the profile registry and the command manifest.
 * Manifest-only by design (TODO17 P6 profiler): root help must not import
 * every command module — that eager graph cost ~2.2s of every CLI launch,
 * including `--help` itself (strobe exp_3f99aa + node --cpu-prof).
 */
async function buildRootHelpSections(): Promise<HelpSection[]> {
  const profileInfos = listProfiles().map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
  }));

  const commandLines: string[] = commandManifest.map(
    (entry) => `  ${entry.name.padEnd(20)} ${entry.description}`
  );

  return [
    standardSections.usage('senars', 'SeNARS'),
    profileHelpSection(profileInfos),
    {
      title: 'Commands',
      lines: commandLines.length > 0 ? commandLines : ['  (no commands registered)'],
    },
    standardSections.examples([
      'senars setup',
      'senars setup --fetch',
      'senars run --profile agent',
      'senars run --profile logic',
      'senars serve mcp --port 3000',
      'senars logic prove "<program>" "<goal>"',
      'senars demo list',
      'senars doctor check',
      'senars config validate',
    ]),
  ];
}

/** Run agent with profile (default mode). */
async function runAgentMode(profileKind: string): Promise<void> {
  const { runModule } = await import('./commands/run');
  const flags = {
    help: false,
    json: false,
    version: false,
    profile: profileKind,
    webUI: false,
    webUIPort: undefined,
    verbose: false,
    quiet: false,
  };
  await runModule.main(flags, []);
}

/**
 * Load and register exactly one top-level command module, on demand.
 * Group modules register their own subcommands as a side effect of their
 * index import, so dispatch sees the same registry the eager version built
 * — for the one group the user actually invoked.
 */
async function loadCommand(name: string, subcommand?: string): Promise<void> {
  const entry = commandManifest.find((e) => e.name === name);
  if (!entry) return;
  const importModule = async (modulePath: string): Promise<unknown> => {
    const resolvedPath = new URL(modulePath, `file://${import.meta.dirname}/`).href;
    const module: Record<string, unknown> = await import(resolvedPath);
    const moduleKey = Object.keys(module).find((k) => k.endsWith('Module')) ?? 'default';
    return module[moduleKey];
  };
  const commandModule = await importModule(entry.modulePath);
  if (commandModule) {
    registerCommand(entry.name, commandModule as never);
  }
  // Lazy group subcommand (manifest-declared): import only the invoked
  // subcommand's module, never its siblings (TODO17 S3 serve loading).
  const subPath = subcommand ? entry.subcommands?.[subcommand] : undefined;
  if (subcommand && subPath && commandModule) {
    const subModule = await importModule(subPath);
    if (subModule) {
      registerSubcommand(entry.name, subcommand, subModule as never);
      registerCommand(`${entry.name} ${subcommand}`, subModule as never);
    }
  }
}

/** Main entry point. */
export async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const cleanArgv = argv[0] === '--' ? argv.slice(1) : argv;

  const firstArg = cleanArgv[0];
  const hasSubcommand = firstArg !== undefined && !firstArg.startsWith('--');
  const hasProfileFlag = cleanArgv.includes('--profile') || cleanArgv.includes('-p');

  // Handle global --help and --version ONLY when no subcommand
  if (!hasSubcommand && (cleanArgv.includes('--help') || cleanArgv.includes('-h'))) {
    const sections = await buildRootHelpSections();
    const { showHelpAndExit } = await import('./lib/cli-utils');
    showHelpAndExit(sections);
  }
  if (!hasSubcommand && (cleanArgv.includes('--version') || cleanArgv.includes('-v'))) {
    const { getVersion } = await import('./lib/cli-utils');
    console.log(getVersion());
    process.exit(0);
  }
  if (!hasSubcommand && !hasProfileFlag) {
    const sections = await buildRootHelpSections();
    const { showHelpAndExit } = await import('./lib/cli-utils');
    showHelpAndExit(sections);
  }

  // No subcommand: run the agent with the selected profile (subcommands are
  // the surface — legacy flag forms were deleted under D6, C63).
  if (!hasSubcommand) {
    const { parseFlags } = await import('@senars/util/cli');
    const common = parseCommonFlags(parseFlags(cleanArgv));
    await runAgentMode(common.profile ?? 'agent');
    return;
  }

  // Load only the invoked command's module, then dispatch (handles
  // subcommand --help/--version internally).
  await loadCommand(firstArg!, cleanArgv[1]);
  await dispatch(cleanArgv);
}

runEntrypointIfMain(main, import.meta.url);
