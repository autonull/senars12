/**
 * Shared manifest utilities for demo commands.
 */

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { findManifest, getManifestPath } from './paths';
import type { Manifest } from './types';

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

/**
 * Give the take its stable name. The manifest hashes `ui.webm`, while Playwright
 * names the take `page@<guid>.webm` — a validator or montage that looks the
 * artifact up by name never finds it otherwise.
 */
export function normalizeVideoName(videoPath: string | undefined, dir: string): string | undefined {
  if (!videoPath) return undefined;
  const target = join(dir, 'ui.webm');
  if (videoPath === target) return target;
  try {
    renameSync(videoPath, target);
    return target;
  } catch {
    return undefined;
  }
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

export async function convertToMp4(
  webmPath: string,
  outputDir: string,
  draftMode: boolean
): Promise<string | null> {
  if (draftMode) return null;

  try {
    const { execSync } = await import('node:child_process');
    const mp4Path = join(outputDir, 'ui.mp4');
    execSync(`ffmpeg -y -i "${webmPath}" -c:v libx264 -crf 23 -preset medium "${mp4Path}"`, {
      stdio: 'ignore',
    });
    if (existsSync(mp4Path)) {
      return mp4Path;
    }
  } catch {
    console.warn('ffmpeg not available, skipping MP4 conversion');
  }
  return null;
}

export { findManifest, getManifestPath } from './paths';
