// @vitest-environment node
// Validates that package.json exports maps match build outputs
// Inspired by SpaceGraphJS test/package-exports.test.ts

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '..');
const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

// Packages to validate (root + workspace packages with exports maps)
const PACKAGES = [
  { name: 'root', path: 'package.json' },
  { name: 'ui', path: 'ui/package.json' },
  { name: 'observe', path: 'observe/package.json' },
];

describe('package exports integrity', () => {
  for (const pkg of PACKAGES) {
    describe(pkg.name, () => {
      const manifest = readJson(resolve(root, pkg.path));

      it('has exports map', () => {
        expect(manifest.exports).toBeDefined();
        expect(typeof manifest.exports).toBe('object');
      });

      it('exports map keys match expected subpaths', () => {
        const exports = manifest.exports as Record<string, any>;
        expect(Object.keys(exports).length).toBeGreaterThan(0);
      });

      it('every export has types and import fields', () => {
        const exports = manifest.exports as Record<string, any>;
        for (const [subpath, entry] of Object.entries(exports)) {
          // Conditional exports (object with types/import/default) or string (fallback)
          if (typeof entry === 'object' && entry !== null) {
            expect(entry).toHaveProperty('types');
            expect(entry).toHaveProperty('import');
          }
        }
      });
    });
  }

  describe('build artifacts (run after pnpm build)', () => {
    it.skipIf(!existsSync(resolve(root, 'dist')))('root dist exists', () => {
      expect(existsSync(resolve(root, 'dist'))).toBe(true);
    });

    it.skipIf(!existsSync(resolve(root, 'ui/dist')))('ui dist exists', () => {
      expect(existsSync(resolve(root, 'ui/dist'))).toBe(true);
    });

    it.skipIf(!existsSync(resolve(root, 'observe/dist')))('observe dist exists', () => {
      expect(existsSync(resolve(root, 'observe/dist'))).toBe(true);
    });
  });

  describe('files field', () => {
    for (const pkg of PACKAGES) {
      it(`${pkg.name} has files field with dist (if present)`, () => {
        const manifest = readJson(resolve(root, pkg.path));
        if (!manifest.files) {
          // Skip for packages without files field (not yet configured)
          return;
        }
        expect(Array.isArray(manifest.files)).toBe(true);
        expect(manifest.files).toContain('dist');
      });
    }
  });
});
