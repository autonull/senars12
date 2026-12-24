/**
 * Genome Derived Constants — Objects, maps, and configuration objects.
 *
 * All derived constants declared once across focused modules, assembled in order.
 */

import { constantsBase } from './constants-base';
import { constantsOracleTables } from './constants-oracle-tables';
import { constantsPolicy } from './constants-policy';
import { constantsProjection } from './constants-projection';

export const constants = {
  ...constantsBase,
  ...constantsOracleTables,
  ...constantsProjection,
  ...constantsPolicy,
} as const;

export type Constants = typeof constants;

/** Generate the constants section of the schema module. */
export function generateConstants(): string[] {
  const lines: string[] = [];
  lines.push('// ============================================================================');
  lines.push('// CONSTANTS');
  lines.push('// ============================================================================');
  lines.push('');

  for (const [name, value] of Object.entries(constants)) {
    if (name === 'DURABLE_EVENT_TYPES' || name === 'RECALLED_EVENT_TYPES') continue;
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      lines.push(`export const ${name} = ${JSON.stringify(value, null, 2)} as const;`);
    } else {
      lines.push(`export const ${name} = ${JSON.stringify(value)} as const;`);
    }
    lines.push('');
  }

  return lines;
}
