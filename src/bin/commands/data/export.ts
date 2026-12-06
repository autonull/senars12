/**
 * `senars data export` — Export data.
 */

import type { CommandModule } from '../../lib/cli';
import type { CommonFlags } from '../../lib/cli-utils';
import { createCommandModule, flagHelpers, handleErrors } from '../../lib/command-base';

export const sections = createCommandModule(
  {
    name: 'data export',
    description: 'Export data',
    usage: 'senars data export [options]',
    sections: [
      {
        lines: [
          '--format <fmt>         Output format: narsese|json|csv|yaml (default: json)',
          '--output <path>        Output file path (default: stdout)',
          '--since <date>         Only export items since date (ISO 8601)',
          '--filter <query>       Filter query',
          '--json                 Output machine-readable JSON',
        ],
      },
    ],
    examples: [
      'senars data export --format json --output data.json',
      'senars data export --format narsese --since 2026-01-01',
      'senars data export --filter "type=belief" --output beliefs.narsese',
    ],
  },
  async (flags: CommonFlags, positional: string[], rawFlags): Promise<void> => {
    await handleErrors(
      async () => {
        const jsonOutput = flagHelpers.jsonMode(rawFlags);
        const format = flagHelpers.str(rawFlags, '--format', 'json');
        const output = flagHelpers.str(rawFlags, '--output', '');
        const since = flagHelpers.str(rawFlags, '--since', '');
        const filter = flagHelpers.str(rawFlags, '--filter', '');

        const result = {
          format,
          output: output ?? 'stdout',
          since,
          filter,
          exported: 0,
          success: true,
        };

        if (jsonOutput) {
          console.log(JSON.stringify(result, null, 2));
        } else {
          console.log(`Exporting data (${format})...`);
          if (output) console.log(`  Output: ${output}`);
          if (since) console.log(`  Since: ${since}`);
          if (filter) console.log(`  Filter: ${filter}`);
          console.log(`\n✓ Exported ${result.exported} items`);
        }
      },
      flags,
      'data export'
    );
  }
);

export const dataExportModule: CommandModule = { main: sections.main, sections: sections.sections };

if (import.meta.url === `file://${process.argv[1]}`) {
  const { runCLI } = await import('../../lib/cli-utils');
  runCLI(sections.main, { sections: sections.sections, version: '0.0.0' });
}
