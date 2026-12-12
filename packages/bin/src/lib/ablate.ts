/**
 * `SENARS_ABLATE` — composition-root subsystem ablation for the TODO20
 * item-6 integration demo: a comma list naming subsystems to leave
 * unwired (`memory`, `metta`, `engine`), so the same scenario runs with
 * and without each part. Unknown tokens are dropped, never widened.
 */

import { envStr } from '@senars/config';

export const ABLATION_SUBSYSTEMS = ['memory', 'metta', 'engine'] as const;
export type AblatedSubsystem = (typeof ABLATION_SUBSYSTEMS)[number];

const KNOWN: ReadonlySet<string> = new Set(ABLATION_SUBSYSTEMS);

/** Pure grammar: split/trim/lowercase, keep known subsystems only. */
export function ablatedSubsystems(value: string | undefined): ReadonlySet<AblatedSubsystem> {
  const out = new Set<AblatedSubsystem>();
  for (const token of (value ?? '').split(',')) {
    const name = token.trim().toLowerCase();
    if (KNOWN.has(name)) out.add(name as AblatedSubsystem);
  }
  return out;
}

/** The ablation set declared in the environment for this process. */
export function senarsAblated(): ReadonlySet<AblatedSubsystem> {
  return ablatedSubsystems(envStr('SENARS_ABLATE'));
}
