/** Demo record manifest construction and metric collection. */

import { writeFileSync } from 'node:fs';
import { type CliRecordResult } from './cli-record';
import {
  collectArtifactHashes,
  convertToMp4,
  copyTraceIfExists,
  hashFile,
} from './lib/manifest';
import type {
  Manifest,
  TourDefinition,
  TourExecutionResult,
  VideoStatus,
} from './lib/types';
import { getManifestPath } from './lib/paths';
import type { RecordOptions } from './record-types';
import { TOUR_REGISTRY } from './tours';

export function buildManifest(
  tour: TourDefinition,
  runId: string,
  cliResult: CliRecordResult | null,
  uiResult: TourExecutionResult | null,
  options: RecordOptions,
  draftMode: boolean,
  gitSha: string,
  resolution: { width: number; height: number }
): Manifest {
  const hasUIUrl = tour.uiUrl && tour.uiUrl.length > 0;
  const shouldRecordUI = hasUIUrl && (!options.noVideo || !options.noTrace);

  let videoStatus: VideoStatus | undefined;
  if (!shouldRecordUI) {
    videoStatus = 'skipped';
  } else if (!uiResult) {
    videoStatus = 'failed';
  } else {
    videoStatus = uiResult.videoStatus;
  }

  const manifest: Manifest = {
    tourId: tour.id,
    runId,
    recordedAt: new Date().toISOString(),
    durationMs: Math.round((cliResult?.duration ?? 0) * 1000),
    resolution,
    fps: tour.fps,
    draftMode,
    gitSha,
    artifacts: {},
    marks:
      uiResult?.marks.map((m) => ({
        id: m.id,
        label: m.label,
        t: m.timestamp,
        castT: m.castTime,
        videoT: m.videoTime,
      })) ?? [],
    steps: tour.steps.map((s) => ({
      id: s.id,
      label: s.label,
      durationSec: s.durationSec,
      action: s.action,
    })),
    assertions: [],
    videoStatus,
    videoMode: options.videoMode,
  };

  return manifest;
}

export async function finalizeManifest(
  tour: TourDefinition,
  manifest: Manifest,
  cliCastPath: string,
  uiResult: TourExecutionResult | null,
  outputDir: string,
  options: RecordOptions,
  draftMode: boolean
): Promise<Manifest> {
  const updated = collectArtifactHashes(
    manifest,
    cliCastPath,
    uiResult?.videoPath,
    uiResult?.tracePath
  );

  if (uiResult) {
    for (const assertion of TOUR_REGISTRY[manifest.tourId as keyof typeof TOUR_REGISTRY]
      ?.assertions ?? []) {
      const result = uiResult.assertionResults[assertion.id];
      updated.assertions.push({
        id: assertion.id,
        pass: result?.pass ?? false,
        details: result?.details ?? 'Not evaluated',
        severity: assertion.severity,
      });
    }
  }

  if (options.metrics) {
    updated.metrics = await collectMetrics(tour, uiResult, options.metricsFilter);
  }

  copyTraceIfExists(uiResult?.tracePath ?? '', outputDir);

  if (!draftMode && uiResult?.videoPath && !options.noVideo) {
    const mp4Path = await convertToMp4(uiResult.videoPath, outputDir, draftMode);
    if (mp4Path) {
      updated.artifacts.mp4 = hashFile(mp4Path);
    }
  }

  return updated;
}

export async function writeFinalManifest(manifest: Manifest, outputDir: string): Promise<void> {
  const manifestPath = getManifestPath(outputDir);
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(`Manifest: ${manifestPath}`);
}

export async function collectMetrics(
  tour: TourDefinition,
  uiResult: TourExecutionResult | null,
  filter?: string
): Promise<Record<string, number>> {
  const metrics: Record<string, number> = {};

  // Duration metrics
  const startMark = uiResult?.marks[0];
  const endMark = uiResult?.marks.at(-1);
  if (startMark && endMark) {
    metrics.duration_ms = endMark.timestamp - startMark.timestamp;
    metrics.duration_sec = metrics.duration_ms / 1000;
  }

  // Video metrics
  if (uiResult?.videoPath) {
    try {
      const { execSync } = await import('node:child_process');
      const probe = execSync(
        `ffprobe -v error -show_entries format=duration,bit_rate -of csv=p=0 "${uiResult.videoPath}"`,
        { encoding: 'utf-8' }
      ).trim();
      const [duration, bitrate] = probe.split(',');
      metrics.video_duration_sec = parseFloat(duration ?? '') || 0;
      metrics.video_bitrate_kbps = parseInt(bitrate ?? '', 10) / 1000 || 0;
    } catch {
      // ffprobe not available
    }
  }

  // Assertion metrics
  if (uiResult?.assertionResults) {
    const results = Object.values(uiResult.assertionResults);
    metrics.assertions_total = results.length;
    metrics.assertions_passed = results.filter((r) => r.pass).length;
    metrics.assertions_failed = results.filter((r) => !r.pass).length;
    metrics.assertion_pass_rate =
      results.length > 0 ? results.filter((r) => r.pass).length / results.length : 0;
  }

  // Console/JS error metrics
  metrics.console_errors = uiResult?.consoleErrors.length ?? 0;
  metrics.js_errors = uiResult?.jsErrors.length ?? 0;

  // Filter metrics if requested
  if (filter) {
    const filterKeys = filter.split(',').map((k) => k.trim());
    const filtered: Record<string, number> = {};
    for (const key of filterKeys) {
      const value = metrics[key];
      if (value !== undefined) filtered[key] = value;
    }
    return filtered;
  }

  return metrics;
}

