#!/usr/bin/env tsx

/**
 * Validate demo artifacts - check manifests, hashes, and assertions.
 */

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { parseFlags } from '@senars/util/cli';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');

interface Manifest {
  tourId: string;
  runId: string;
  recordedAt: string;
  durationMs: number;
  resolution: { width: number; height: number };
  fps: number;
  draftMode: boolean;
  gitSha: string;
  artifacts: {
    webm?: string;
    mp4?: string;
    cast?: string;
    trace?: string;
  };
  marks: Array<{
    id: string;
    label: string;
    t: number;
    castT?: number;
    videoT?: number;
  }>;
  steps: Array<{
    id: string;
    label: string;
    durationSec: number;
    action: string;
  }>;
  assertions: Array<{
    id: string;
    pass: boolean;
    details: string;
    severity: string;
  }>;
}

function hashFile(filePath: string): string {
  const content = readFileSync(filePath);
  return createHash('sha256').update(content).digest('hex').substring(0, 16);
}

function validateManifest(manifestPath: string): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!existsSync(manifestPath)) {
    return { valid: false, errors: ['Manifest file does not exist'] };
  }

  let manifest: Manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf-8'));
  } catch (e) {
    return { valid: false, errors: [`Invalid JSON: ${e}`] };
  }

  // Required fields
  const requiredFields = [
    'tourId', 'runId', 'recordedAt', 'durationMs',
    'resolution', 'fps', 'draftMode', 'gitSha',
    'artifacts', 'marks', 'steps', 'assertions'
  ];

  for (const field of requiredFields) {
    if (!(field in manifest)) {
      errors.push(`Missing required field: ${field}`);
    }
  }

  // Validate artifacts
  if (manifest.artifacts) {
    for (const [key, hash] of Object.entries(manifest.artifacts)) {
      if (hash) {
        // Find the artifact file
        const artifactDir = join(manifestPath, '..');
        const possibleNames = [
          key === 'cast' ? 'cli.cast' : key === 'webm' ? 'ui.webm' : key === 'mp4' ? 'ui.mp4' : 'trace.zip'
        ];
        let found = false;
        for (const name of possibleNames) {
          const filePath = join(artifactDir, name);
          if (existsSync(filePath)) {
            const actualHash = hashFile(filePath);
            if (actualHash !== hash) {
              errors.push(`Hash mismatch for ${key}: expected ${hash}, got ${actualHash}`);
            }
            found = true;
            break;
          }
        }
        if (!found) {
          errors.push(`Artifact file not found for ${key} (hash: ${hash})`);
        }
      }
    }
  }

  // Validate assertions
  if (manifest.assertions) {
    for (const assertion of manifest.assertions) {
      if (!assertion.id) errors.push('Assertion missing id');
      if (typeof assertion.pass !== 'boolean') errors.push(`Assertion ${assertion.id}: pass must be boolean`);
      if (!assertion.details) errors.push(`Assertion ${assertion.id}: missing details`);
      if (!['error', 'warning'].includes(assertion.severity)) {
        errors.push(`Assertion ${assertion.id}: invalid severity ${assertion.severity}`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

function findManifests(baseDir: string): string[] {
  const manifests: string[] = [];
  const entries = readdirSync(baseDir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = join(baseDir, entry.name);
    if (entry.isDirectory()) {
      manifests.push(...findManifests(fullPath));
    } else if (entry.name === 'manifest.json') {
      manifests.push(fullPath);
    }
  }

  return manifests;
}

async function main(): Promise<void> {
  const { has, str, list } = parseFlags();

  const checkManifests = has('--check-manifests');
  const checkAssertions = has('--check-assertions');
  const baseline = str('--baseline', '');
  const tour = str('--tour', '');
  const outputDir = str('--output', '');

  // Reports are stored in ~/.reports (home directory), not project directory
  const homeDir = process.env.HOME ?? process.env.USERPROFILE ?? '';
  const reportsBase = join(homeDir, '.reports');

  let searchDirs: string[];
  if (outputDir) {
    searchDirs = [outputDir];
  } else if (baseline) {
    searchDirs = [join(reportsBase, 'demo-baselines', baseline)];
  } else {
    searchDirs = [join(reportsBase, 'demo-runs')];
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
        const result = validateManifest(manifestPath);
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
        const failedAssertions = manifest.assertions.filter(a => !a.pass);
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

main().catch(console.error);