/**
 * Shared types for demo commands.
 * Single source of truth for Manifest and related types.
 */

export interface TourStep {
  id: string;
  label: string;
  durationSec: number;
  action: 'mark' | 'click' | 'type' | 'wait' | 'navigate';
  selector?: string;
  text?: string;
  url?: string;
}

export interface TourAssertion {
  id: string;
  check: (page: import('playwright-core').Page, consoleErrors: string[], jsErrors: string[]) => Promise<boolean>;
  severity: 'error' | 'warning';
  description: string;
}

export interface TourDefinition {
  id: string;
  name: string;
  description: string;
  cliCommand: string;
  uiUrl: string;
  steps: TourStep[];
  assertions: TourAssertion[];
  defaultDurationSec: number;
  resolution: { width: number; height: number };
  fps: number;
}

export type TourId = string;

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

export interface DiffReport {
  tourId: string;
  baseline: string;
  current: string;
  assertions: Array<{
    id: string;
    baseline: boolean;
    current: boolean;
    changed: boolean;
  }>;
  artifacts: Array<{
    name: string;
    baseline: string | undefined;
    current: string | undefined;
    changed: boolean;
  }>;
  metrics: Array<{
    name: string;
    baseline: number | undefined;
    current: number | undefined;
    delta: number;
    changed: boolean;
  }>;
  durationDeltaMs: number;
  gitShaBaseline: string;
  gitShaCurrent: string;
}