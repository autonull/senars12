import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { findBundle, Paths, readBundle } from './bundle.js';
import { getLogger } from './logger.js';
import type { ObserveProgram } from './programs.js';
import { type GeneratedTour, generateTour, saveTourMarkdown } from './tour.js';
import { UIRecorder, type UIRecorderOptions, type UIRecorderState } from './ui-recorder.js';

const logger = getLogger('TourController');

export interface TourControllerOptions {
  bundleDir: string;
  program: ObserveProgram;
  uiUrl: string;
  keyframeMarks: string[];
  maxFrames: number;
  captureIntervalMs: number;
}

export interface TourControllerState {
  recorder: UIRecorder | null;
  recorderState: UIRecorderState | null;
  tour: GeneratedTour | null;
  marks: Array<{ id: string; label: string; timestamp: number }>;
  currentMarkIndex: number;
  isRunning: boolean;
}

export class TourController {
  #options: TourControllerOptions;
  #state: TourControllerState;
  #markTimer: NodeJS.Timeout | null = null;

  constructor(options: TourControllerOptions) {
    this.#options = options;
    this.#state = {
      recorder: null,
      recorderState: null,
      tour: null,
      marks: [],
      currentMarkIndex: 0,
      isRunning: false,
    };
  }

  async start(): Promise<void> {
    if (this.#state.isRunning) {
      logger.warn('Tour controller already running');
      return;
    }

    this.#state.isRunning = true;
    logger.info('Starting tour controller', { uiUrl: this.#options.uiUrl });

    this.#state.recorder = new UIRecorder({
      bundleDir: this.#options.bundleDir,
      videoStartTime: Date.now(),
      keyframeMarks: this.#options.keyframeMarks,
      maxFrames: this.#options.maxFrames,
      uiUrl: this.#options.uiUrl,
    });

    await this.#state.recorder.start();
    this.#state.recorderState = this.#state.recorder.state;

    this.#markTimer = setInterval(
      () => this.#capturePeriodicMark(),
      this.#options.captureIntervalMs
    );
  }

  async mark(label: string): Promise<string> {
    const markId = `mark_${Date.now()}_${label.replace(/\s+/g, '_')}`;
    const mark = { id: markId, label, timestamp: Date.now() };

    this.#state.marks.push(mark);
    this.#state.currentMarkIndex = this.#state.marks.length - 1;

    if (this.#state.recorder) {
      await this.#state.recorder.captureKeyframe(markId);
    }

    logger.debug('Captured mark', { markId, label });
    return markId;
  }

  async #capturePeriodicMark(): Promise<void> {
    if (!this.#state.isRunning || !this.#state.recorder) return;

    const label = `periodic_${this.#state.marks.length}`;
    await this.mark(label);
  }

  async stop(): Promise<GeneratedTour> {
    if (!this.#state.isRunning) {
      logger.warn('Tour controller not running');
      throw new Error('Tour controller not running');
    }

    this.#state.isRunning = false;

    if (this.#markTimer) {
      clearInterval(this.#markTimer);
      this.#markTimer = null;
    }

    if (this.#state.recorder) {
      this.#state.recorderState = await this.#state.recorder.stop();
    }

    const { manifest, verdict, checks, frames } = await readBundle(this.#options.bundleDir);
    const marks = this.#state.marks.map((m) => ({ id: m.id, label: m.label, t: m.timestamp }));

    this.#state.tour = await generateTourFromData(
      marks,
      verdict!,
      checks,
      this.#state.recorderState?.frameHashes ?? [],
      this.#options.program
    );

    const markdown = await renderTourMarkdown(this.#state.tour);
    await saveTourMarkdown(markdown, this.#state.tour.runId);

    logger.info('Tour controller stopped', {
      runId: this.#state.tour.runId,
      steps: this.#state.tour.steps.length,
    });
    return this.#state.tour;
  }

  getState(): TourControllerState {
    return { ...this.#state };
  }

  isRunning(): boolean {
    return this.#state.isRunning;
  }
}

async function generateTourFromData(
  marks: Array<{ id: string; label: string; t: number }>,
  verdict: any,
  checks: any[],
  frames: Array<{ hash: string; timestamp: number; markId: string }>,
  program: ObserveProgram
): Promise<GeneratedTour> {
  const frameMap = new Map(frames.map((f) => [f.markId, f.hash]));

  const steps = marks.map((mark) => ({
    markId: mark.id,
    label: mark.label,
    timestamp: mark.t,
    narrative: buildNarrative(
      mark,
      verdict.findings.filter((f: any) => f.markId === mark.id),
      checks.filter((c: any) => c.expectationId === mark.id),
      program
    ),
    evidence: verdict.findings
      .filter((f: any) => f.markId === mark.id)
      .flatMap((f: any) => f.evidence.map((e: any) => e.description ?? e.id)),
    frameHash: frameMap.get(mark.id),
  }));

  const summary = buildTourSummary(verdict, checks, steps.length);

  return {
    runId: verdict.runId,
    programName: program.name,
    generatedAt: new Date().toISOString(),
    steps,
    summary,
  };
}

function buildNarrative(
  mark: any,
  findings: any[],
  checks: any[],
  program: ObserveProgram
): string {
  const lines: string[] = [`At ${mark.label} (${mark.id}):`];

  for (const finding of findings) {
    lines.push(`  ⚠ ${finding.kind} (${finding.severity}): ${finding.claim}`);
    if (finding.repairHint) lines.push(`     → Repair hint: ${finding.repairHint}`);
  }

  for (const check of checks.filter((c) => !c.passed))
    lines.push(`  ❌ Check failed: ${check.details}`);

  if (findings.length === 0 && checks.every((c) => c.passed)) {
    const criterion = program.success_criteria?.[mark.id as keyof typeof program.success_criteria];
    lines.push(criterion ? `  ✅ Success criterion met: ${mark.id}` : `  ✅ No issues detected`);
  }

  return lines.join('\n');
}

function buildTourSummary(verdict: any, checks: any[], stepCount: number): string {
  const passedChecks = checks.filter((c) => c.passed).length;
  const findingsBySeverity = verdict.findings.reduce((acc: Record<string, number>, f: any) => {
    acc[f.severity] = (acc[f.severity] ?? 0) + 1;
    return acc;
  }, {});

  return `Tour for ${verdict.runId} (${verdict.overall}):
- ${stepCount} marks captured
- ${passedChecks}/${checks.length} checks passed
- Findings: ${
    Object.entries(findingsBySeverity)
      .map(([k, v]) => `${k}: ${v}`)
      .join(', ') || 'none'
  }
- Overall: ${verdict.overall.toUpperCase()}`;
}

function renderTourMarkdown(tour: GeneratedTour): string {
  const lines: string[] = [
    `# Tour: ${tour.programName} (${tour.runId})`,
    `*Generated: ${tour.generatedAt}*`,
    '',
    tour.summary,
    '',
    '---',
    '',
  ];

  for (const step of tour.steps) {
    lines.push(
      `## ${step.label} (\`${step.markId}\`)`,
      `*Timestamp: ${step.timestamp}*`,
      '',
      step.narrative,
      ''
    );

    if (step.evidence.length > 0) {
      lines.push('**Evidence:**', ...step.evidence.map((ev) => `- ${ev}`), '');
    }

    if (step.frameHash) lines.push(`*Frame: \`${step.frameHash}\`*`, '');

    lines.push('---', '');
  }

  return lines.join('\n');
}

/**
 * Create a tour controller for a live observation run
 */
export async function createTourControllerForRun(
  runId: string,
  program: ObserveProgram,
  uiUrl: string,
  options?: Partial<TourControllerOptions>
): Promise<TourController> {
  const bundleDir = findBundle(runId);
  if (!bundleDir) throw new Error(`Bundle not found: ${runId}`);

  const controller = new TourController({
    bundleDir,
    program,
    uiUrl,
    keyframeMarks: options?.keyframeMarks ?? ['navigation', 'periodic', 'checkpoint'],
    maxFrames: options?.maxFrames ?? 100,
    captureIntervalMs: options?.captureIntervalMs ?? 5000,
  });

  return controller;
}

/**
 * Run a live observation with UI recording and tour generation
 */
export async function runLiveWithTour(
  program: ObserveProgram,
  uiUrl: string,
  seed: string,
  deps: any,
  tourOptions?: Partial<TourControllerOptions>
): Promise<{ runId: string; tour: GeneratedTour }> {
  const { observeRun } = await import('./run/index.js');
  const { generateId } = await import('./schema.js');

  const runId = generateId();
  const bundleDir = join(Paths.root, runId);

  const controller = new TourController({
    bundleDir,
    program,
    uiUrl,
    keyframeMarks: tourOptions?.keyframeMarks ?? ['navigation', 'periodic', 'checkpoint', 'error'],
    maxFrames: tourOptions?.maxFrames ?? 100,
    captureIntervalMs: tourOptions?.captureIntervalMs ?? 5000,
  });

  await controller.start();

  try {
    const result = await observeRun({
      program,
      deps: { ...deps, uiRecorder: controller },
      runReview: true,
    });

    const tour = await controller.stop();
    return { runId, tour };
  } catch (error) {
    await controller.stop();
    throw error;
  }
}
