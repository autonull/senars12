/**
 * `senars integrity` — the §4 integrity report (TODO15 S4.6).
 * Composes the existing gates and live metrics; pending sources (S5) are
 * reported, blocking metrics fail the command.
 */

import { formatIntegrityReport, runIntegrity } from '../../../../scripts/integrity';
import type { CommandModule } from '../lib/cli';
import { runCLI, standardSections, type HelpSection } from '../lib/cli-utils';
import { runEntrypoint } from '../lib/fatal-error';

export const sections: HelpSection[] = [
  standardSections.usage('senars integrity', 'Print the §4 integrity metrics (blocking gates + pending sources)'),
];

export async function main(): Promise<void> {
  const report = await runIntegrity();
  console.log(formatIntegrityReport(report));
  if (!report.ok) process.exitCode = 1;
}

export const integrityModule: CommandModule = { main, sections };

if (import.meta.url === `file://${process.argv[1]}`) {
  runEntrypoint(() => runCLI(main, { sections }));
}
