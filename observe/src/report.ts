import type { CheckResult, Finding, Manifest, Verdict } from './schema.js';

const formatEvidence = (ev: Finding['evidence'][number]) =>
  `  - [${ev.type}] ${ev.id} @ ${ev.timestamp}${ev.description ? `: ${ev.description}` : ''}`;

const formatFinding = (finding: Finding): string[] =>
  [
    `### ${finding.kind} (${finding.severity})`,
    '',
    `**Signature:** \`${finding.signature}\``,
    `**Claim:** ${finding.claim}`,
    finding.repairHint ? `**Repair Hint:** ${finding.repairHint}` : '',
    finding.markId ? `**Mark:** ${finding.markId}` : '',
    finding.expectationId ? `**Expectation:** ${finding.expectationId}` : '',
    finding.evidence.length > 0
      ? ['**Evidence:**', ...finding.evidence.map(formatEvidence), '']
      : '',
  ]
    .flat()
    .filter(Boolean);

const formatMark = (mark: Manifest['marks'][number]) =>
  `- \`${mark.id}\` [${mark.label}] @ ${mark.t}${mark.castT ? ` (cast: ${mark.castT.toFixed(3)}s)` : ''}${mark.videoT ? ` (video: ${mark.videoT.toFixed(3)}s)` : ''}`;

export function renderReport(manifest: Manifest, verdict: Verdict, checks: CheckResult[]): string {
  const lines: string[] = [
    '# Observe Run Report',
    '',
    `**Run ID:** ${manifest.runId}`,
    `**Program:** ${manifest.program?.name ?? 'unknown'}`,
    `**Git SHA:** ${manifest.gitSha}`,
    `**Seed:** ${manifest.seed}`,
    `**Lane:** ${manifest.lane}`,
    `**Event Digest:** ${manifest.eventDigest}`,
    `**Sequence Range:** ${manifest.fromSeq} - ${manifest.toSeq}`,
    '',
    '## Verdict',
    '',
    `**Overall:** ${verdict.overall.toUpperCase()}`,
    `**Perception:** ${verdict.perception}`,
    `**Findings:** ${verdict.findings.length}`,
    '',
  ];

  if (verdict.findings.length > 0) {
    lines.push('## Findings', '', ...verdict.findings.flatMap(formatFinding), '');
  }

  lines.push(
    '## Checks',
    '',
    ...checks.map((c) => `- ${c.passed ? '✅' : '❌'} **${c.checkId}** (${c.kind}): ${c.details}`),
    ''
  );
  lines.push('## Marks', '', ...manifest.marks.map(formatMark), '');
  lines.push(
    '## Artifacts',
    '',
    ...Object.entries(manifest.artifactHashes).map(([name, hash]) => `- ${name}: \`${hash}\``),
    ''
  );

  return lines.join('\n');
}
