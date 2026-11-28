import type { Manifest, Verdict, Finding, CheckResult, Mark } from './schema.js';
import type { ObserveProgram } from './programs.js';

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

export function buildTourSteps(
  marks: Mark[],
  verdict: Verdict,
  checks: CheckResult[],
  frames: Array<{ hash: string; timestamp: number; markId: string }>,
  program: ObserveProgram
): TourStep[] {
  const frameMap = new Map(frames.map((f) => [f.markId, f.hash]));

  return marks.map((mark) => {
    const findingsAtMark = verdict.findings.filter((f) => f.markId === mark.id);
    const checksAtMark = checks.filter((c) => c.expectationId === mark.id);
    const narrative = buildNarrative(mark, findingsAtMark, checksAtMark, program);
    const evidence = findingsAtMark.flatMap((f) => f.evidence.map((e) => e.description ?? e.id));

    return { markId: mark.id, label: mark.label, timestamp: mark.t, narrative, evidence, frameHash: frameMap.get(mark.id) };
  });
}

function buildNarrative(mark: Mark, findings: Finding[], checks: CheckResult[], program: ObserveProgram): string {
  const lines: string[] = [`At ${mark.label} (${mark.id}):`];

  if (findings.length > 0) {
    for (const finding of findings) {
      lines.push(`  ⚠ ${finding.kind} (${finding.severity}): ${finding.claim}`);
      if (finding.repairHint) lines.push(`     → Repair hint: ${finding.repairHint}`);
    }
  }

  const failedChecks = checks.filter((c) => !c.passed);
  if (failedChecks.length > 0) {
    for (const check of failedChecks) lines.push(`  ❌ Check failed: ${check.details}`);
  }

  if (findings.length === 0 && failedChecks.length === 0) {
    const criterion = program.success_criteria[mark.id as keyof typeof program.success_criteria];
    lines.push(criterion ? `  ✅ Success criterion met: ${mark.id}` : `  ✅ No issues detected`);
  }

  return lines.join('\n');
}

export function buildTourSummary(verdict: Verdict, checks: CheckResult[], stepCount: number): string {
  const passedChecks = checks.filter((c) => c.passed).length;
  const findingsBySeverity = verdict.findings.reduce((acc, f) => {
    acc[f.severity] = (acc[f.severity] ?? 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  return `Tour for ${verdict.runId} (${verdict.overall}):
- ${stepCount} marks captured
- ${passedChecks}/${checks.length} checks passed
- Findings: ${Object.entries(findingsBySeverity).map(([k, v]) => `${k}: ${v}`).join(', ') || 'none'}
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
    lines.push(`## ${step.label} (\`${step.markId}\`)`);
    lines.push(`*Timestamp: ${step.timestamp}*`);
    lines.push('');
    lines.push(step.narrative);
    lines.push('');

    if (step.evidence.length > 0) {
      lines.push('**Evidence:**');
      for (const ev of step.evidence) lines.push(`- ${ev}`);
      lines.push('');
    }

    if (step.frameHash) {
      lines.push(`*Frame: \`${step.frameHash}\`*`);
      lines.push('');
    }

    lines.push('---');
    lines.push('');
  }

  return lines.join('\n');
}