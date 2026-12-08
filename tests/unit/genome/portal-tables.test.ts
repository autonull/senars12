import { describe, expect, it } from 'vitest';
import { ORACLE_OP_TABLE, STANDARD_PORTAL_LOGICS, STANDARD_PORTAL_ORACLES } from '../../../src/generated/schemas';

/**
 * Portal definitions as genome tables (TODO15 §1.6/C46): the deleted
 * PortalRegistry system's definition lists survive as data; every portal
 * oracle operation resolves in the C26 op table.
 */
describe('genome portal tables', () => {
  it('carries the 10 standard oracle portals, all in the op table', () => {
    expect(STANDARD_PORTAL_ORACLES).toHaveLength(10);
    for (const portal of STANDARD_PORTAL_ORACLES) {
      expect(ORACLE_OP_TABLE[portal.operation as keyof typeof ORACLE_OP_TABLE]).toBeDefined();
      expect(portal.provider.length).toBeGreaterThan(0);
    }
  });

  it('carries the 3 standard logic portals', () => {
    expect(STANDARD_PORTAL_LOGICS.map((l) => l.id)).toEqual(['nal', 'axiomatic', 'fuzzy']);
  });
});
