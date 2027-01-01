import type { CognitiveEvent } from '@senars/core';
import { $cognitiveEvents, atom } from '../kernel/state';

export interface DriveReading {
  readonly id: string;
  readonly urgency: number;
  readonly updatedAt: number;
}

export interface CalibrationReading {
  readonly version: string;
  readonly digest?: string;
  readonly encoderDigest?: string;
  readonly modelDigest?: string;
  readonly updatedAt: number;
}

const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

const optionalString = (value: unknown): string | undefined =>
  typeof value === 'string' && value.length > 0 ? value : undefined;

/** Latest urgency per drive, derived from the cognitive event ring. */
export function drivesFromEvents(events: readonly CognitiveEvent[]): DriveReading[] {
  const latest = new Map<string, DriveReading>();
  for (const event of events) {
    if (event.type !== 'drive.changed') continue;
    const payload = record(event.payload);
    const id = optionalString(payload.drive);
    const urgency =
      typeof payload.urgency === 'number' && Number.isFinite(payload.urgency)
        ? payload.urgency
        : undefined;
    if (!id || urgency === undefined) continue;
    latest.set(id, {
      id,
      urgency: Math.min(Math.max(urgency, 0), 1),
      updatedAt: typeof event.timestamp === 'number' ? event.timestamp : 0,
    });
  }
  return [...latest.values()].sort((a, b) => a.id.localeCompare(b.id));
}

/** Latest calibration stamp reported by a judgment, or null when uncalibrated. */
export function calibrationFromEvents(events: readonly CognitiveEvent[]): CalibrationReading | null {
  let latest: CalibrationReading | null = null;
  for (const event of events) {
    if (event.type !== 'judgment.resolved') continue;
    const payload = record(event.payload);
    const version = optionalString(payload.calibrationVersion);
    if (!version) continue;
    latest = {
      version,
      digest: optionalString(payload.calibrationDigest),
      encoderDigest: optionalString(payload.encoderDigest),
      modelDigest: optionalString(payload.modelDigest),
      updatedAt: typeof event.timestamp === 'number' ? event.timestamp : 0,
    };
  }
  return latest;
}

export const $drives = atom<readonly DriveReading[]>([]);
export const $calibration = atom<CalibrationReading | null>(null);

const sync = (events: readonly CognitiveEvent[]): void => {
  $drives.set(drivesFromEvents(events));
  $calibration.set(calibrationFromEvents(events));
};

$cognitiveEvents.subscribe(sync);
sync($cognitiveEvents.get());
