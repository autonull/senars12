#!/usr/bin/env tsx

/**
 * Validate demo artifacts - check manifests, hashes, and assertions.
 */

import { join } from 'node:path';
import { parseFlags } from '@senars/util/cli';
import { getDemoBaselinesDir, getDemoRunsDir } from '@senars/bin/commands/demo/lib/paths';
import { findManifests, getScriptRoot, validateManifestFile } from './lib/demo-utils';

const ROOT = getScriptRoot(import.meta.url);

async function main(): Promise<void> {
  const { has, str, list } = parseFlags();

  const checkManifests = has('--check-manifests');
  const checkAssertions = has('--check-assertions');
  const baseline = str('--baseline', '');
  const tour = str('--tour', '');
  const outputDir = str('--output', '');

  const reportsBase = join(ROOT, '.reports');

  let searchDirs: string[];
  if (outputDir) {
    searchDirs = [outputDir];
  } else if (baseline) {
    searchDirs = [join(getDemoBaselinesDir(ROOT), baseline)];
  } else {
    searchDirs = [getDemoRunsDir(ROOT)];
  }

  let allValid = true;
  let totalManifests = 0;
  let totalErrors = 0;

  for (const searchDir of searchDirs) {
    if (!existsSync(searchDir)) continue;

    const manifests = findManifests(searchDir);

    for (const manifestPath of manifests) {
      // Filter by tour if specified
      if (tour && tour !== 'all') {
        const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8')) as Manifest;
        if (manifest.tourId !== tour) continue;
      }

      totalManifests++;
      console.log(`\nValidating: ${manifestPath}`);

      if (checkManifests || (!checkManifests && !checkAssertions)) {
        const result = await validateManifestFile(manifestPath);
        if (result.valid) {
          console.log('  ✓ Manifest valid');
        } else {
          console.log('  ✗ Manifest invalid:');
          for (const error of result.errors) {
            console.log(`    - ${error}`);
          }
          allValid = false;
          totalErrors += result.errors.length;
        }
      }

      if (checkAssertions || (!checkManifests && !checkAssertions)) {
        const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8')) as Manifest;
        const failedAssertions = manifest.assertions.filter((a) => !a.pass);
        if (failedAssertions.length > 0) {
          console.log(`  ✗ ${failedAssertions.length} assertion(s) failed:`);
          for (const a of failedAssertions) {
            console.log(`    - ${a.id} (${a.severity}): ${a.details}`);
          }
          allValid = false;
          totalErrors += failedAssertions.length;
        } else if (manifest.assertions.length > 0) {
          console.log(`  ✓ All ${manifest.assertions.length} assertions passed`);
        }
      }
    }
  }

  console.log(`\n=== Summary ===`);
  console.log(`Manifests checked: ${totalManifests}`);
  console.log(`Total errors: ${totalErrors}`);
  console.log(`Overall: ${allValid ? 'PASS' : 'FAIL'}`);

  if (!allValid) {
    process.exit(1);
  }
}

// Import at bottom to avoid circular dependency
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import type { Manifest } from '@senars/bin/commands/demo/lib/types';

main().catch(console.error);
