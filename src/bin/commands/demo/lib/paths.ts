/**
 * Shared path utilities for demo commands.
 */

import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function getDemoRoot(importMetaUrl: string): string {
  const __filename = fileURLToPath(importMetaUrl);
  const __dirname = dirname(__filename);
  return resolve(__dirname, '../../../..');
}

export function getReportsDir(root: string): string {
  return join(root, '.reports');
}

export function getDemoRunsDir(root: string): string {
  return join(root, '.reports', 'demo-runs');
}

export function getDemoBaselinesDir(root: string): string {
  return join(root, '.reports', 'demo-baselines');
}

export function getTourRunDir(root: string, runId: string, tourId: string): string {
  return join(root, '.reports', 'demo-runs', runId, tourId);
}

export function getTourBaselineDir(root: string, baselineName: string, tourId: string): string {
  return join(root, '.reports', 'demo-baselines', baselineName, tourId);
}

export function getManifestPath(tourDir: string): string {
  return join(tourDir, 'manifest.json');
}

export function getCastPath(tourDir: string): string {
  return join(tourDir, 'cli.cast');
}

export function getVideoPath(tourDir: string, format: 'webm' | 'mp4'): string {
  return join(tourDir, `ui.${format}`);
}

export function getTracePath(tourDir: string): string {
  return join(tourDir, 'trace.zip');
}

export function getBaselineMetaPath(tourDir: string): string {
  return join(tourDir, 'baseline.json');
}

export function getBaselineIndexPath(baselineDir: string): string {
  return join(baselineDir, 'metadata.json');
}

export async function findManifest(dir: string): Promise<string | null> {
  const { readdirSync } = await import('node:fs');
  let entries: import('node:fs').Dirent[];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return null;
  }
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = await findManifest(fullPath);
      if (found) return found;
    } else if (entry.name === 'manifest.json') {
      return fullPath;
    }
  }
  return null;
}
