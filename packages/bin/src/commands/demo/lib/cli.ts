/**
 * Shared CLI utilities for demo commands.
 */

import { parseFlags } from '@senars/util/cli';
import type { CommandModule } from '../../../lib/cli';
import { type HelpSection, standardSections } from '../../../lib/cli-utils';

export interface DemoCommandOptions {
  tour?: string;
  baseline?: string;
  compare?: string;
  outputDir?: string;
  draft?: boolean;
  final?: boolean;
  headless?: boolean;
  noVideo?: boolean;
  noTrace?: boolean;
  baseUrl?: string;
  metrics?: boolean;
  metricsFilter?: string;
}

export function parseDemoFlags(): {
  has: (...flags: string[]) => boolean;
  str: (flag: string, fallback?: string) => string;
  list: (flag: string, fallback?: string[]) => string[];
  positional: string[];
} {
  return parseFlags();
}

export function createDemoOptions(flags: ReturnType<typeof parseDemoFlags>): DemoCommandOptions {
  return {
    tour: flags.str('--tour'),
    baseline: flags.str('--baseline'),
    compare: flags.str('--compare'),
    outputDir: flags.str('--output'),
    draft: flags.has('--draft'),
    final: flags.has('--final'),
    headless: !flags.has('--no-headless'),
    noVideo: flags.has('--no-video'),
    noTrace: flags.has('--no-trace'),
    baseUrl: flags.str('--base-url'),
    metrics: flags.has('--metrics'),
    metricsFilter: flags.str('--metrics-filter'),
  };
}

export function createStandardDemoSections(
  command: string,
  description: string,
  options: string[],
  examples: string[]
): HelpSection[] {
  return [
    standardSections.usage(command, description),
    {
      title: 'Options',
      lines: options,
    },
    standardSections.examples(examples),
  ];
}

export function createDemoModule(
  main: () => Promise<void>,
  sections: HelpSection[]
): CommandModule {
  return {
    main,
    sections,
    subcommands: new Map(),
  };
}

export async function runDemoCLI(module: CommandModule): Promise<void> {
  const { runCLI } = await import('../../../lib/cli-utils');
  runCLI(module.main, { sections: module.sections, version: '0.0.0' });
}
