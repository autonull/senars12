import { describe, expect, it } from 'vitest';
import { ParameterTable } from '../../../src/config/parameter-table';
import type { ParameterLedger, ParameterRecord } from '../../../src/config/parameter-ledger';

/**
 * Knob revisioning (TODO15 §1.6/S2d step 4 migrations): `ParameterTable` is a
 * `RevisionHistory` store — seed revision 0 at first change, one retained
 * snapshot per changing batch, revert commits a new revision restoring the
 * target values (actuated + ledger-recorded), unknown revisions refuse loudly.
 */
describe('ParameterTable revisions', () => {
  const tableWith = () => {
    const table = new ParameterTable();
    table.register({ name: 'gain', scope: 'system', min: 0, max: 1, value: 0.2, owner: 'test' });
    table.register({ name: 'bias', scope: 'system', min: -1, max: 1, value: 0, owner: 'test' });
    return table;
  };

  it('seeds revision 0 and advances one revision per changing batch', () => {
    const table = tableWith();
    expect(table.revision).toBe(0);
    table.set('system', 'gain', 0.5);
    expect(table.revision).toBe(1);
    table.setMany('system', [
      ['gain', 0.8],
      ['bias', 0.3],
    ]);
    expect(table.revision).toBe(2);
    table.set('system', 'bias', 0.3); // no change — no commit
    expect(table.revision).toBe(2);
  });

  it('revert restores target values as a new commit and actuates changes', () => {
    const table = tableWith();
    const actuated: number[] = [];
    table.register({
      name: 'watched',
      scope: 'system',
      min: 0,
      max: 10,
      value: 1,
      owner: 'test',
      actuate: (v) => actuated.push(v),
    });
    table.set('system', 'watched', 5);
    table.set('system', 'gain', 0.9);
    actuated.length = 0;

    const restored = table.revert(1);
    expect(restored).toBe(3); // append-only: revert is a new commit
    expect(table.get('system', 'watched')).toBe(5); // r1 value (gain change came at r2)
    expect(table.get('system', 'gain')).toBe(0.2); // r0-seed... r1 gain was still 0.2
    expect(actuated).toEqual([]); // watched unchanged between r1 and revert target

    table.revert(0);
    expect(table.get('system', 'watched')).toBe(1);
    expect(actuated).toEqual([1]);
  });

  it('refuses unknown revisions loudly', () => {
    const table = tableWith();
    expect(() => table.revert(0)).toThrow(/no retained knob revision/);
    table.set('system', 'gain', 0.5);
    expect(() => table.revert(99)).toThrow(/no retained knob revision r99/);
  });

  it('records reverts in the ledger with the revert trigger', () => {
    const records: ParameterRecord[] = [];
    const ledger: ParameterLedger = {
      record: (r) => records.push(r),
      records: () => records,
      query: () => [],
      clear: () => {},
    } as ParameterLedger;
    const table = tableWith();
    table.attachLedger(ledger);
    table.set('system', 'gain', 0.5);
    table.revert(0);
    expect(records.map((r) => r.trigger)).toEqual(['setMany', 'revert']);
    expect(table.get('system', 'gain')).toBe(0.2);
  });
});
