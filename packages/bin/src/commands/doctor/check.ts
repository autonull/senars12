/**
 * `senars doctor check` — Onboarding health check:
 * credentials, embedded probe, config-file validation, effective LM matrix.
 */

import { runCLI, standardSections, type HelpSection } from '../../lib/cli-utils';
import { runDoctor } from '../../lib/doctor-report';
import type { CommandModule } from '../../lib/cli';
import type { CommonFlags } from '../../lib/cli-utils';

export const sections: HelpSection[] = [
  standardSections.usage('senars doctor check', 'Run onboarding health check'),
  {
    title: 'Options',
    lines: [
      '--json               Output machine-readable JSON',
      '--degradation        Show graceful degradation posture',
      '--routing-log        Show routing telemetry summary',
      '--benchmarks         Show costliest derivations from fixed workload',
      '--deep               Run shared readiness checks against bare kernel (LM/gates)',
    ],
  },
  standardSections.examples([
    'senars doctor check',
    'senars doctor check --json',
    'senars doctor check --deep --degradation',
    'senars doctor check --benchmarks',
  ]),
];

export const main = (_flags: CommonFlags): Promise<void> =>
  runDoctor({ title: 'SeNARS doctor check' });

export const doctorCheckModule: CommandModule = {
  main,
  sections,
};

// Allow direct execution for testing
if (import.meta.url === `file://${process.argv[1]}`) {
  runCLI(main, { sections, version: '0.0.0' });
}
