import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { findBundle, Paths, readBundle } from './bundle.js';
import { getLogger } from './logger.js';
import type { ObserveProgram } from './programs.js';
import type { CheckResult, Finding, Manifest, Mark, Verdict } from './schema.js';

const logger = getLogger('ObserveTour');

export interface TourStep {
  markId: string;
  label: string;
  timestamp: number;
  narrative: string;
  evidence: string[];
  frameHash?: string;
}

export interface GeneratedTour {
  runId: string;
  programName: string;
  generatedAt: string;
  steps: TourStep[];
  summary: string;
}

export async function generateTour(runId: string): Promise<GeneratedTour> {
  const bundleDir = findBundle(runId);
  if (!bundleDir) throw new Error(`Bundle not found: ${runId}`);

  const { manifest, verdict, checks, marks, frames } = await readBundle(bundleDir);
  const program = manifest!.program as ObserveProgram;
  const steps = buildTourSteps(marks, verdict!, checks, frames, program);
  const summary = buildTourSummary(verdict!, checks, steps.length);

  return {
    runId,
    programName: program.name,
    generatedAt: new Date().toISOString(),
    steps,
    summary,
  };
}

export async function saveTour(tour: GeneratedTour, outputPath?: string): Promise<string> {
  const path = outputPath || join(Paths.generatedTours, `${tour.runId}-tour.json`);
  await fs.mkdir(join(path, '..'), { recursive: true });
  await fs.writeFile(path, JSON.stringify(tour, null, 2));
  return path;
}

export async function saveTourMarkdown(
  markdown: string,
  runId: string,
  outputPath?: string
): Promise<string> {
  const path = outputPath || join(Paths.generatedTours, `${runId}-tour.md`);
  await fs.mkdir(join(path, '..'), { recursive: true });
  await fs.writeFile(path, markdown);
  return path;
}

export function buildTourSteps(
  marks: Mark[],
  verdict: Verdict,
  checks: CheckResult[],
  frames: Array<{ hash: string; timestamp: number; markId: string }>,
  program: ObserveProgram
): TourStep[] {
  const frameMap = new Map(frames.map((f) => [f.markId, f.hash]));

  return marks.map((mark) => ({
    markId: mark.id,
    label: mark.label,
    timestamp: mark.t,
    narrative: buildNarrative(
      mark,
      verdict.findings.filter((f) => f.markId === mark.id),
      checks.filter((c) => c.expectationId === mark.id),
      program
    ),
    evidence: verdict.findings
      .filter((f) => f.markId === mark.id)
      .flatMap((f) => f.evidence.map((e) => e.description ?? e.id)),
    frameHash: frameMap.get(mark.id),
  }));
}

function buildNarrative(
  mark: Mark,
  findings: Finding[],
  checks: CheckResult[],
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
    const criterion = program.success_criteria[mark.id as keyof typeof program.success_criteria];
    lines.push(criterion ? `  ✅ Success criterion met: ${mark.id}` : `  ✅ No issues detected`);
  }

  return lines.join('\n');
}

export function buildTourSummary(
  verdict: Verdict,
  checks: CheckResult[],
  stepCount: number
): string {
  const passedChecks = checks.filter((c) => c.passed).length;
  const findingsBySeverity = verdict.findings.reduce(
    (acc, f) => {
      acc[f.severity] = (acc[f.severity] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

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

export function renderTourMarkdown(tour: GeneratedTour): string {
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
