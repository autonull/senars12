import type { ObserveProgram } from '../programs.js';
import type { Finding, Verdict } from '../schema.js';

const suggestionMap: Record<string, string[]> = {
  loop: [
    'Add a stall check in `checks.ts` that detects repeated event patterns:',
    '```typescript',
    '// In runStallChecks:',
    'const loopDetected = detectEventLoop(events, {',
    '  maxRepetitions: 3,',
    '  windowSize: 50,',
    '});',
    '```',
  ],
  'broken-ui': [
    'Add a frozen UI check in `checks.ts` (already exists as runUIChecks):',
    '```typescript',
    '// In runUIChecks:',
    'const frozen = maxIdenticalConsecutiveFrames >= 6;',
    '```',
  ],
  'narration-divergence': [
    'Add a narrative consistency check comparing event log to narrator output:',
    '```typescript',
    '// In runChecks:',
    'const narrationDivergence = compareNarrativeToEvents(narrative, events);',
    '```',
  ],
  'wrong-output': [
    'Add a literal check for specific problematic outputs:',
    '```typescript',
    '// In runLiteralChecks:',
    'const hasProblematicOutput = events.some(e =>',
    '  JSON.stringify(e).includes("specific_pattern")',
    ');',
    '```',
  ],
};

export function generateHardeningSuggestion(
  verdict: Verdict,
  program: ObserveProgram
): string | undefined {
  const lmFindings = verdict.findings.filter((f) => f.severity !== 'info' && !f.expectationId);
  if (lmFindings.length === 0) return undefined;

  const lines: string[] = [
    '# Hardening Suggestion',
    '',
    'The following findings were detected by LM review and could be hardened into deterministic checks:',
    '',
  ];

  for (const finding of lmFindings) {
    lines.push(`## ${finding.kind} (${finding.severity})`, '');
    lines.push(`**Claim:** ${finding.claim}`, '');
    lines.push(`**Signature:** \`${finding.signature}\``, '');
    if (finding.repairHint) lines.push(`**Repair Hint:** ${finding.repairHint}`, '');
    lines.push(
      '### Suggested Check',
      '',
      ...(suggestionMap[finding.kind] ?? [
        'Add a custom validator in `checks.ts` that checks for this specific condition.',
      ]),
      ''
    );
  }

  lines.push('---', 'Apply as a separate human-reviewed change per Rule 5 (grader immutability).');

  return lines.join('\n');
}
