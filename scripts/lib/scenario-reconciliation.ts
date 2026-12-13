/**
 * Scenario reconciliation (TODO17 §1.1 probe, P6) — the one-declaration rule
 * as a permanent gate: every spawned program in `observe/programs.json` is
 * consumed by the tarball journey and/or a spawned CLI test, every
 * `tests/cli` file is classified spawned-vs-unit with a reason, and
 * hand-written journey assertions are ratcheted.
 * A new bot/serve/CLI leg born in only one consumer fails here, naming the
 * missing declaration.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface ScenarioReconciliationResult {
  readonly violations: string[];
  readonly counts: {
    programs: number;
    journeyPrograms: number;
    cliSpawnedFiles: number;
    cliUnitFiles: number;
    journeyCheckSites: number;
    journeyExpectExit0Sites: number;
  };
}

/**
 * Every tests/cli file, classified. Spawned files judge through shared
 * programs; unit files are in-process by design (library-function density
 * a ScenarioSpec cannot carry without weakening assertions). A file born
 * here without a classification fails the gate.
 */
export const CLI_TEST_CLASSIFICATION: Record<string, { kind: 'spawned' | 'unit'; reason: string }> = {
  'benchmarks.test.ts': {
    kind: 'unit',
    reason: 'in-process derivation benchmark over a bin lib function; no spawned surface',
  },
  'bot-command-primitives.test.ts': {
    kind: 'unit',
    reason: 'argv toolkit primitives (tokenize/flagsOf/dispatchSub), in-process',
  },
  'cli-surface.test.ts': {
    kind: 'unit',
    reason: 'bot .help text shape and MCP transport validation, in-process library functions',
  },
  'bot-command.test.ts': {
    kind: 'spawned',
    reason:
      'bot-chat program criteria on the captured transcript; interactive pacing stays here and live answer grounding is excluded by design (fixed 8s window is not a grounding oracle, TODO17 s1)',
  },
  'irc-connection.test.ts': {
    kind: 'unit',
    reason: 'bot connection factory construction (irc/cli), in-process; no network on construct',
  },
  'doctor-memory-legs.test.ts': {
    kind: 'spawned',
    reason: 'doctor-status-verbose, doctor-report-full, memory-export programs',
  },
  'logic-command.test.ts': {
    kind: 'spawned',
    reason: 'logic-convert, logic-check-missing, logic-help-example programs',
  },
  'no-model-legs.test.ts': {
    kind: 'spawned',
    reason:
      'model-pull-no-ollama, model-remove-no-ollama, model-list-no-ollama, fetch-model-offline, serve-agent-no-lm-warning programs',
  },
  'oneshot.test.ts': {
    kind: 'unit',
    reason: 'in-process one-shot library functions (readOneShot/runOneShot), library-snippet surface',
  },
  'run-command.test.ts': {
    kind: 'spawned',
    reason: 'run-no-model-warning, run-with-model-no-warning programs',
  },
  'spawned-programs.test.ts': {
    kind: 'spawned',
    reason:
      'every declared spawned program except bot-chat (owned by bot-command.test.ts), the model-benchmark items (owned by model-benchmark-live.test.ts) and the battery items (owned by realistic-battery-live.test.ts) spawned and judged by shared criteria; claims via listSpawnedPrograms()',
  },
  'model-benchmark.test.ts': {
    kind: 'spawned',
    reason: 'G9 frozen benchmark hermetic scoring over the declared model-benchmark-* programs via injected drives; live items in model-benchmark-live.test.ts',
  },
  'realistic-battery.test.ts': {
    kind: 'spawned',
    reason:
      'TODO20 realistic-task battery hermetic classifier/presenter/fake-bot drivers over the declared battery-* programs; live subset in realistic-battery-live.test.ts',
  },
  'verify-lanes.test.ts': {
    kind: 'unit',
    reason: 'verify lane composition pins over the TEST_TIERS/VITEST_TIERS registry data (TODO21 area D); spawns nothing',
  },
};

/** Hand `check(` sites allowed in user-journey.ts (tarball metadata,
 * publish snippets, and the program-leg projectors). Raising this budget
 * means a leg was born hand-written — migrate it to a program instead. */
const JOURNEY_CHECK_BUDGET = 13;
/** `expectExit0(` sites allowed: the manifest-generated U6 --help loop only. */
const JOURNEY_EXPECT_EXIT0_BUDGET = 1;

const namesFrom = (text: string, patterns: RegExp[]): Set<string> => {
  const out = new Set<string>();
  for (const re of patterns) for (const m of text.matchAll(re)) out.add(m[1]!);
  return out;
};

/** Program names a consumer text claims: explicit lookup calls and the
 * journey smoke tuples. (Generic quote-pairing breaks on prose apostrophes.
 * Patterns are built via RegExp so no quoted literal starts with a paren —
 * the narsese:literals gate would read it as a term.) */
const SQ = "'";
const consumerPrograms = (text: string): Set<string> =>
  namesFrom(text, [
    new RegExp(`getSpawnedProgram\\(${SQ}([^${SQ}]+)${SQ}\\)`, 'g'),
    new RegExp(`runProgram(?:Leg)?\\(${SQ}([^${SQ}]+)${SQ}`, 'g'),
    new RegExp(`\\[\\s*${SQ}([a-z][a-z0-9-]*)${SQ},\\s*${SQ}senars `, 'g'),
  ]);

export function reconcileScenarios(root: string): ScenarioReconciliationResult {
  const violations: string[] = [];
  const programsDoc = JSON.parse(readFileSync(join(root, 'observe/programs.json'), 'utf8')) as {
    spawnedPrograms: Array<{ name: string }>;
  };
  const programNames = programsDoc.spawnedPrograms.map((p) => p.name);
  const programSet = new Set(programNames);

  // Journey consumer: program names quoted anywhere in the journey script
  // (program-leg tuples, getSpawnedProgram calls) are its claims.
  const journeyText = readFileSync(join(root, 'scripts/user-journey.ts'), 'utf8');
  const journeyQuoted = consumerPrograms(journeyText);
  const journeyPrograms = programNames.filter((n) => journeyQuoted.has(n));
  const journeyCheckSites = (journeyText.match(/check\(/g) ?? []).length;
  const journeyExpectExit0Sites = (journeyText.match(/expectExit0\(/g) ?? []).length;
  if (journeyCheckSites > JOURNEY_CHECK_BUDGET) {
    violations.push(
      `user-journey.ts hand check( sites ${journeyCheckSites} > budget ${JOURNEY_CHECK_BUDGET}: migrate the new leg to a program (TODO17 §1.1)`
    );
  }
  if (journeyExpectExit0Sites > JOURNEY_EXPECT_EXIT0_BUDGET) {
    violations.push(
      `user-journey.ts expectExit0( sites ${journeyExpectExit0Sites} > budget ${JOURNEY_EXPECT_EXIT0_BUDGET}: only the manifest-generated --help loop may spawn by hand`
    );
  }

  // tests/cli classification census.
  const cliDir = join(root, 'tests/cli');
  const cliFiles = readdirSync(cliDir).filter((f) => f.endsWith('.test.ts')).sort();
  const cliQuotedByFile = new Map<string, Set<string>>();
  let cliSpawnedFiles = 0;
  let cliUnitFiles = 0;
  for (const file of cliFiles) {
    const entry = CLI_TEST_CLASSIFICATION[file];
    if (!entry) {
      violations.push(`tests/cli/${file} unclassified: add a spawned|unit classification with reason`);
      continue;
    }
    const text = readFileSync(join(cliDir, file), 'utf8');
    const quoted = consumerPrograms(text);
    // A file enumerating the declaration claims every program it enumerates
    // (spawned-programs.test.ts asserts its manifest equals the declared set).
    if (text.includes('listSpawnedPrograms()')) for (const n of programNames) quoted.add(n);
    cliQuotedByFile.set(file, quoted);
    if (entry.kind === 'spawned') {
      cliSpawnedFiles++;
      if (!programNames.some((n) => quoted.has(n))) {
        violations.push(`tests/cli/${file} classified spawned but references no declared program`);
      }
    } else {
      cliUnitFiles++;
      if (/spawnSync|execFile|\bspawn\(/.test(text)) {
        violations.push(
          `tests/cli/${file} classified unit but spawns processes: reclassify as spawned with a program, or remove the spawn`
        );
      }
    }
  }
  for (const file of Object.keys(CLI_TEST_CLASSIFICATION)) {
    if (!existsSync(join(cliDir, file))) {
      violations.push(`classification stale: tests/cli/${file} no longer exists`);
    }
  }

  // Orphan programs: claimed by journey or a spawned CLI test.
  for (const name of programNames) {
    const inJourney = journeyQuoted.has(name);
    const inCli = [...cliQuotedByFile.values()].some((q) => q.has(name));
    if (!inJourney && !inCli) {
      violations.push(
        `program ${name} has no journey or spawned-test consumer: wire a consumer or delete the declaration`
      );
    }
  }

  return {
    violations,
    counts: {
      programs: programNames.length,
      journeyPrograms: journeyPrograms.length,
      cliSpawnedFiles,
      cliUnitFiles,
      journeyCheckSites,
      journeyExpectExit0Sites,
    },
  };
}
