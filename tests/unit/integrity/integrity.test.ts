import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  countLoc,
  findManifestViolations,
  formatIntegrityReport,
  scanCheckerManifests,
  scanSingletons,
  type IntegrityReport,
} from '../../../scripts/integrity';

/**
 * Integrity composition helpers (TODO15 §0.5/S4.6): LOC budget counting and
 * the forbidden-singleton scan over the tree; the subprocess gates themselves
 * are covered by running `pnpm integrity`.
 */
describe('integrity helpers', () => {
  it('counts lines under a directory', () => {
    const dir = mkdtempSync(join(tmpdir(), 'integrity-loc-'));
    writeFileSync(join(dir, 'a.ts'), 'one\ntwo\nthree\n');
    writeFileSync(join(dir, 'b.ts'), 'one\n');
    expect(countLoc(dir)).toBe(4);
  });

  it('flags reappearing forbidden singletons and exported instances', () => {
    const dir = mkdtempSync(join(tmpdir(), 'integrity-scan-'));
    const bad = join(dir, 'bad.ts');
    const good = join(dir, 'good.ts');
    writeFileSync(bad, 'export const governanceArtifactRegistry = new ThingRegistry();\n');
    writeFileSync(good, 'export const paletteRegistry = new PaletteRegistry();\n');
    const scan = scanSingletons([bad, good]);
    expect(scan.forbidden).toHaveLength(1);
    expect(scan.forbidden[0]).toContain('governanceArtifactRegistry');
    expect(scan.instances.length).toBeGreaterThanOrEqual(2);
  });

  it('checker manifests are disjoint on the real tree', () => {
    expect(scanCheckerManifests(process.cwd())).toEqual([]);
  });

  it('findManifestViolations flags graded imports and missing checkers', () => {
    const manifests = [
      {
        surface: 'demo',
        checkerId: 'demo-checker',
        checkerPaths: ['check.ts'],
        allowedImports: ['src/util/'],
        gradedPaths: ['src/logics/'],
        vectorSetDigest: '',
      },
    ];
    expect(
      findManifestViolations(manifests, new Map([['check.ts', ['src/util/x', 'src/logics/nal']]]))
    ).toHaveLength(1);
    expect(findManifestViolations(manifests, new Map())).toHaveLength(1);
    expect(
      findManifestViolations(manifests, new Map([['check.ts', ['src/util/x']]]))
    ).toEqual([]);
  });

  it('formats pass/fail/pending rows with an overall verdict', () => {
    const report: IntegrityReport = {
      ok: false,
      rows: [
        { metric: 'a/b', value: '0', target: '0', status: 'pass' },
        { metric: 'c/d', value: 'x', target: 'y', status: 'fail' },
        { metric: 'e/f', value: '0', target: '≥1 (S5.3)', status: 'pending' },
      ],
    };
    const text = formatIntegrityReport(report);
    expect(text).toContain('[PASS');
    expect(text).toContain('[FAIL');
    expect(text).toContain('[PENDING');
    expect(text).toContain('integrity: FAIL');
  });
});
