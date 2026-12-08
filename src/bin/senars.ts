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
import { dispatch, getCommand, registerCommand } from './lib/cli';
import {
  type HelpSection,
  parseCommonFlags,
  profileHelpSection,
  standardSections,
} from './lib/cli-utils';
import { listProfiles } from '../profiles/index';
import { runEntrypoint } from './lib/fatal-error';

/** Build help sections dynamically from profile registry and command manifest. */
async function buildRootHelpSections(): Promise<HelpSection[]> {
  const profileInfos = listProfiles().map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
  }));

  // Build command lines from manifest + registered subcommands
  const commandLines: string[] = [];
  for (const entry of commandManifest) {
    const mod = getCommand(entry.name);
    const desc = mod?.sections[0]?.lines[0]?.replace(/^ {2}/, '') ?? entry.description;
    commandLines.push(`  ${entry.name.padEnd(20)} ${desc}`);
  }

  // Add subcommands for known groups
  const subcommandGroups = [
    'serve',
    'doctor',
    'config',
    'session',
    'memory',
    'model',
    'experiment',
    'data',
    'dev',
    'plugin',
    'demo',
  ];
  for (const group of subcommandGroups) {
    const mod = getCommand(group);
    if (mod?.subcommands) {
      for (const [name, subMod] of mod.subcommands) {
        const desc = subMod.sections[0]?.lines[0]?.replace(/^ {2}/, '') ?? '';
        commandLines.push(`  ${group} ${name.padEnd(18)} ${desc}`);
      }
    }
  }

  return [
    standardSections.usage('senars', 'SeNARS — The Fold: One deterministic fold over one log'),
    profileHelpSection(profileInfos),
    {
      title: 'Commands',
      lines: commandLines.length > 0 ? commandLines : ['  (no commands registered)'],
    },
    standardSections.examples([
      'senars run --profile agent',
      'senars run --profile logic',
      'senars serve mcp --port 3000',
      'senars logic prove "<program>" "<goal>"',
      'senars demo playground',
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
  await runModule.main(flags);
}

/** Register all commands from manifest. */
async function registerAllCommands(): Promise<void> {
  // Resolve module paths relative to this file's directory
  const baseDir = import.meta.dirname;
  const resolvedManifest = commandManifest.map((entry) => ({
    ...entry,
    resolvedPath: new URL(entry.modulePath, `file://${baseDir}/`).href,
  }));

  // Import all command modules in parallel
  const imports: any[] = [];
  for (const entry of resolvedManifest) {
    const mod = await import(entry.resolvedPath);
    imports.push(mod);
  }

  // Register top-level commands
  for (let i = 0; i < resolvedManifest.length; i++) {
    const entry = resolvedManifest[i];
    const module = imports[i];
    // Find the exported CommandModule (usually named *Module)
    const moduleKey = Object.keys(module).find((k) => k.endsWith('Module')) ?? 'default';
    const commandModule = module[moduleKey];
    if (commandModule) {
      registerCommand(entry.name, commandModule);
    }
  }
}

/** Main entry point. */
async function main(): Promise<void> {
  await registerAllCommands();

  const argv = process.argv.slice(2);
  const cleanArgv = argv[0] === '--' ? argv.slice(1) : argv;

  const hasSubcommand = cleanArgv.length > 0 && !cleanArgv[0].startsWith('--');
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

  // Dispatch to registered command (handles subcommand --help/--version internally)
  await dispatch(cleanArgv);
}

runEntrypoint(main);
