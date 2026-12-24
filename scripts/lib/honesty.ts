/**
 * Honesty census (TODO16 A2) — the shipped-src scan that makes the
 * session-9/10 no-fabrication audits permanent. Fabrication markers in
 * shipped sources fail the gate: `not implemented` admissions,
 * `simulated` surfaces, stub factories/classes, and `placeholder`
 * prose in comments (the shape every hand-found stub wore:
 * `return true; // Placeholder`, "treat as atomic (placeholder)").
 *
 * Legitimate vocabulary is allowlisted per line with its reason —
 * sentinel identifiers (`MODEL_PLACEHOLDER`), template placeholders,
 * honest loud refusals (`Operator not implemented`), explicitly
 * self-labeled synthetic output (tune-runner's SIMULATED banner), and
 * prose that *negates* fabrication. A new hit with no allowlist entry
 * is red until a human dispositions it here.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export interface HonestyViolation {
  readonly file: string;
  readonly line: number;
  readonly marker: string;
  readonly text: string;
}

interface AllowlistEntry {
  readonly file: string;
  readonly includes: string;
  readonly reason: string;
}

const ALLOWLIST: readonly AllowlistEntry[] = [
  { file: 'packages/admit/src/sandbox-operators.ts', includes: 'Operator not implemented', reason: 'loud refusal for unsupported operators' },
  { file: 'packages/tools/src/adapters/self/register-rule.ts', includes: 'is not implemented', reason: 'honest not-supported report: validation runs, registration refused' },
  { file: 'packages/tools/src/adapters/self/register-rule.ts', includes: 'compilation step not implemented', reason: 'honest not-supported report string returned to the caller' },
  { file: 'packages/tools/src/adapters/self/register-tool.ts', includes: 'compilation step not implemented', reason: 'honest not-supported report string returned to the caller' },
  { file: 'packages/tools/src/adapters/self/register-rule.ts', includes: 'simulated success', reason: 'comment negating simulation (D6 honesty)' },
  { file: 'packages/tools/src/adapters/self/register-tool.ts', includes: 'is not implemented', reason: 'honest not-supported report: validation runs, registration refused' },
  { file: 'packages/tools/src/adapters/self/scaffold-capability.ts', includes: 'not implemented', reason: 'scaffold template body for an approver to fill in' },
  { file: 'packages/lm/src/providers/llamacpp.ts', includes: 'Placeholder model id', reason: 'MODEL_PLACEHOLDER sentinel id, substituted at runtime' },
  { file: 'packages/lm/src/providers/llamacpp.ts', includes: 'cache the placeholder forever', reason: 'prose about the sentinel model id' },
  { file: 'packages/lm/src/providers/llamacpp.ts', includes: 'the placeholder model id', reason: 'prose about the sentinel model id' },
  { file: 'packages/lm/src/providers/model-factory.ts', includes: 'silently admitting a placeholder', reason: 'prose describing the refusal to admit one' },
  { file: 'packages/lm/src/rule/types.ts', includes: 'so a placeholder and its field are declared', reason: 'template-placeholder vocabulary' },
  { file: 'packages/lm/src/rule/types.ts', includes: 'A resolved value per placeholder', reason: 'template-placeholder vocabulary' },
  { file: 'packages/lm/src/rule/types.ts', includes: 'Substitute every placeholder', reason: 'template-placeholder vocabulary' },
  { file: 'packages/lm/src/service/LMService.ts', includes: 'no mock, no placeholder', reason: 'comment negating fakes' },
  { file: 'packages/lm/src/system-one/cortex-adapter.ts', includes: 'Placeholder candidate slots', reason: 'describes the empty-candidate path of a failed generation' },
  { file: 'packages/lm/src/system-one/dispatcher.ts', includes: 'class StubCortex', reason: 'flagged honest stub (isPlaceholder), ADR 0013 test-double class' },
  { file: 'packages/lm/src/system-one/dispatcher.ts', includes: 'True when the stub is a placeholder', reason: 'documents the isPlaceholder flag' },
  { file: 'packages/lm/src/system-one/dispatcher.ts', includes: 'an absent cortex is absent', reason: 'honest-defaults prose' },
  { file: 'packages/lm/src/system-one/dispatcher.ts', includes: 'placeholder-backed', reason: 'honest-defaults prose' },
  { file: 'packages/lm/src/system-one/dispatcher.ts', includes: 'non-placeholder cortex', reason: 'honest-defaults prose' },
  { file: 'packages/lm/src/system-one/training-seam.ts', includes: 'Placeholder backend', reason: 'loud refusal doc: validates spec, refuses generative training (TODO24 Q1.2, owner S165)' },
  { file: 'packages/lm/src/system-one/training-seam.ts', includes: 'class StubTrainingBackend', reason: 'flagged honest stub: refuses loudly, never fakes training' },
  { file: 'packages/lm/src/system-one/training-seam.ts', includes: 'TODO: training backend not implemented', reason: 'loud refusal message of the stub backend' },
  { file: 'packages/lm/src/system-one/training-seam.ts', includes: 'TODO: real TypeScript generative training', reason: 'loud refusal: generative sft/dpo deferred behind exit-to-Python gate; TF reward backend is the real path' },
  { file: 'packages/bin/src/lib/benchmarks.ts', includes: 'The earlier placeholder returned', reason: 'historical prose describing the deleted stub' },
  { file: 'packages/bin/src/lib/benchmarks.ts', includes: 'never simulated', reason: 'honesty prose negating simulation' },
  { file: 'packages/bin/src/lib/tune-runner.ts', includes: 'SIMULATED', reason: 'explicit self-label on synthetic metrics output, never disguised as measurement' },
  { file: 'ui/src/client/apps/ask/ask-app.ts', includes: 'drops the placeholder', reason: 'pending chat message replaced when the answer lands' },
  { file: 'ui/src/client/apps/ask/ask-app-v2.ts', includes: 'drops the placeholder', reason: 'pending chat message replaced when the answer lands' },
  { file: 'ui/src/client/components/aspect-panel.ts', includes: 'show a placeholder', reason: 'honest empty-state copy: ambient layer renders in the graph background' },
  { file: 'ui/src/client/components/split-panel.ts', includes: 'Placeholder — the split view logic', reason: 'panel self-labels as unbuilt in its rendered copy' },
  { file: 'ui/src/client/core/composer-modes.ts', includes: 'shapes the placeholder', reason: 'composer placeholder-text vocabulary' },
];

const LINE_MARKERS: readonly (readonly [string, RegExp])[] = [
  ['not-implemented', /not yet implemented|not implemented\b|unimplemented/i],
  ['simulated', /\bsimulated\b/i],
  ['createStub', /\bcreateStub\w*/],
  ['stub-class', /\bclass\s+\w*Stub\w*/],
  // Retired specs (TODO17 §1.4): deleted modules must not be named by shipped
  // code — a hit means a resurrection or a stale reference. Deleting phase
  // per entry: observe/reputation + bin root completion = TODO17 Batch A;
  // senars-commands = TODO16 s10 placeholder deletion.
  ['retired-spec', /@senars\/observe\/reputation\b|@senars\/bin\/completion\b|senars-commands\b/],
];
const COMMENT_MARKERS: readonly (readonly [string, RegExp])[] = [
  ['placeholder-comment', /\bplaceholder\b/i],
];

/** Comment portion of a line: `//…` tail, or the whole line for `*`/`/*` lines. */
const commentOf = (line: string): string => {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('*') || trimmed.startsWith('/*')) return line;
  let at = line.indexOf('//');
  while (at > 0 && line[at - 1] === ':') at = line.indexOf('//', at + 2);
  return at === -1 ? '' : line.slice(at);
};

const allowed = (file: string, text: string): boolean =>
  ALLOWLIST.some((e) => e.file === file && text.includes(e.includes));

/** Scan one source text under a repo-relative path. */
export function scanText(file: string, text: string): HonestyViolation[] {
  const violations: HonestyViolation[] = [];
  text.split('\n').forEach((line, index) => {
    const hit = (marker: string) => {
      if (!allowed(file, line)) violations.push({ file, line: index + 1, marker, text: line.trim() });
    };
    for (const [marker, pattern] of LINE_MARKERS) if (pattern.test(line)) hit(marker);
    const comment = commentOf(line);
    if (comment) for (const [marker, pattern] of COMMENT_MARKERS) if (pattern.test(comment)) hit(marker);
  });
  return violations;
}

const SKIP = /\.(test|spec|stories)\./;
const isShippedSource = (name: string): boolean =>
  (name.endsWith('.ts') || name.endsWith('.tsx')) && !name.endsWith('.d.ts') && !SKIP.test(name);

/** Shipped sources: every package `src/` tree plus the ui app, relative to root. */
export function shippedSourceFiles(root: string): string[] {
  const walk = (dir: string): string[] =>
    existsSync(dir)
      ? readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
          if (entry.name === 'node_modules' || entry.name === 'dist') return [];
          const full = join(dir, entry.name);
          return entry.isDirectory() ? walk(full) : isShippedSource(entry.name) ? [full] : [];
        })
      : [];
  const packagesDir = join(root, 'packages');
  const packageSrcs = existsSync(packagesDir)
    ? readdirSync(packagesDir, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => join(packagesDir, e.name, 'src'))
    : [];
  return [...packageSrcs, join(root, 'ui/src')].flatMap(walk).sort();
}

/** Scan the whole shipped tree under `root`. */
export function scanHonesty(root: string): HonestyViolation[] {
  return shippedSourceFiles(root).flatMap((abs) =>
    scanText(relative(root, abs).split(sep).join('/'), readFileSync(abs, 'utf8'))
  );
}
