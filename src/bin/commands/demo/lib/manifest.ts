/**
 * Shared manifest utilities for demo commands.
 */

import { readFileSync, writeFileSync, existsSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { findManifest, getManifestPath } from './paths';

export interface Manifest {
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
  metrics?: Record<string, number>;
}

export function hashFile(filePath: string): string {
  const content = readFileSync(filePath);
  return createHash('sha256').update(content).digest('hex').substring(0, 16);
}

export async function loadManifest(dir: string): Promise<Manifest | null> {
  const manifestPath = await findManifest(dir);
  if (!manifestPath || !existsSync(manifestPath)) return null;
  return JSON.parse(readFileSync(manifestPath, 'utf-8')) as Manifest;
}

export function writeManifest(dir: string, manifest: Manifest): void {
  const manifestPath = join(dir, 'manifest.json');
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
}

export function copyTraceIfExists(srcPath: string, destDir: string): void {
  if (existsSync(srcPath)) {
    const destPath = join(destDir, 'trace.zip');
    if (srcPath !== destPath) {
      copyFileSync(srcPath, destPath);
    }
  }
}

export function collectArtifactHashes(
  manifest: Manifest,
  cliCastPath: string,
  videoPath?: string,
  tracePath?: string
): Manifest {
  const updated = { ...manifest };
  if (existsSync(cliCastPath)) {
    updated.artifacts.cast = hashFile(cliCastPath);
  }
  if (videoPath && existsSync(videoPath)) {
    updated.artifacts.webm = hashFile(videoPath);
  }
  if (tracePath && existsSync(tracePath)) {
    updated.artifacts.trace = hashFile(tracePath);
  }
  return updated;
}

export async function convertToMp4(webmPath: string, outputDir: string, draftMode: boolean): Promise<string | null> {
  if (draftMode) return null;

  try {
    const { execSync } = await import('node:child_process');
    const mp4Path = join(outputDir, 'ui.mp4');
    execSync(`ffmpeg -y -i "${webmPath}" -c:v libx264 -crf 23 -preset medium "${mp4Path}"`, { stdio: 'ignore' });
    if (existsSync(mp4Path)) {
      return mp4Path;
    }
  } catch {
    console.warn('ffmpeg not available, skipping MP4 conversion');
  }
  return null;
}

export { findManifest, getManifestPath } from './paths';