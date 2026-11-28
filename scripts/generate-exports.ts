#!/usr/bin/env tsx

/**
 * Auto-generate package.json exports for the main @senars package (src/ directory).
 *
 * Based on actual file structure in src/ and known imports from vitest.config.ts.
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');
const SRC_DIR = join(ROOT, 'src');

interface ExportEntry {
  types: string;
  import: string;
}

/**
 * All known @senars/... subpaths that exist in src/ and should be exported.
 * Based on vitest.config.ts aliases and actual file structure.
 */
const KNOWN_SUBPATHS = [
  // Main entry points
  '.',
  'util',
  'util/cli',
  'util/logger',
  'util/async',
  'util/fs',
  'util/format',
  'util/collections',
  'util/random',
  'util/numeric',
  'util/truth-algebra',
  'util/stats',
  'util/id',
  'util/hash',
  'util/error',
  'util/result',
  'util/retry',
  'util/clock',
  'util/assert',
  'util/bandit',
  'util/bounded-map',
  'util/builder',
  'util/capability-risk',
  'util/circuit-breaker',
  'util/config-migrate',
  'util/diagnostics',
  'util/disposal',
  'util/divergence',
  'util/eval',
  'util/guards',
  'util/json',
  'util/keyed-collection',
  'util/ledger',
  'util/lru-cache',
  'util/middleware',
  'util/object',
  'util/origins',
  'util/prompt',
  'util/rate-limit',
  'util/shutdown',
  'util/similarity',
  'util/tally',
  'util/text',
  'util/truth-schema',
  'util/unify',
  'util/witness',
  'util/feedback',
  'util/alphabet',
  'util/health-status',
  'util/env-validate',
  'util/bag',
  'util/events',
  // 'util/memory',  // Actually at memory/
  // 'util/types/cognitive',  // Actually at types/cognitive
  // 'util/types/memory',     // Actually at types/memory
  // 'util/types/transport',  // Actually at types/transport

  'config',
  'config/boundary',
  'config/digest',
  'config/parameter-ledger',
  'config/parameter-table',
  'config/defaults',
  'config/env',
  'config/validation',
  'config/schema',
  'config/pressure',
  'config/cognitive-parameters',
  'config/bound-table',
  'config/dialogue',
  'config/system-one',

  'schemas',
  'schemas/cognitive-events',
  'schemas/derivation-records',
  'schemas/formalization',
  'schemas/gate-io',
  'schemas/governance',
  'schemas/proposal',
  'schemas/reasoning-budget',
  'schemas/rule-table',
  'schemas/task',
  'schemas/truth',
  'schemas/common',
  'schemas/recalled-events',

  'types',
  'types/core',
  'types/agent',
  'types/cognitive',
  'types/engine',
  'types/episodic-memory',
  'types/health',
  'types/lifecycle',
  'types/llm',
  'types/memory',
  'types/primitives',
  'types/tools',
  'types/transport',
  'types/truth',

  'errors',
  'errors/index',

  'events',
  'events/event-bus',
  'events/push-queue',
  'events/signal',

  'protocol',
  'protocol/lens-schema',

  'lm',
  'lm/index',
  'lm/providers',
  'lm/providers/llamacpp',
  'lm/service',
  'lm/service/sanitize',
  'lm/service/accounting',
  'lm/service/cache',
  'lm/provider-runtime',
  'lm/provider-seams',
  'lm/embedding-runtime',
  'lm/runtime/llama-runtime',
  'lm/rule-templates',
  'lm/rule-templates/schemas',
  'lm/rule',
  'lm/rule/response-parser',
  'lm/in-cycle-inventory',
  'lm/lm-service',
  'lm/system-one',
  'lm/system-one/index',
  'lm/system-one/manifold',
  'lm/system-one/distill',
  'lm/system-one/head-specs',
  'lm/system-one/calibration',
  'lm/system-one/calibration-fit',
  'lm/system-one/contrastive',
  'lm/system-one/embedding-cache',
  'lm/system-one/eval-set',
  'lm/system-one/http-endpoint',
  'lm/system-one/rule-adapter',
  'lm/system-one/train',
  'lm/system-one/types',
  'lm/system-one/action-transducer',
  'lm/system-one/algebra',
  'lm/system-one/distribution',
  'lm/system-one/trace-grader',
  'lm/system-one/verify',
  'lm/system-one/wake-gate',
  'lm/system-one/wasi-runtime',
  'lm/system-one/open-systemone-manifold',

  'log',
  'log/events',
  'log/store',
  'log/replay',
  'log/replay-reducers',
  'log/DerivationLedger',
  'log/GateEventLedger',

  'agent',
  'agent/index',
  'agent/builder',
  'agent/compaction',
  'agent/phases',
  'agent/recall',
  'agent/pipeline',
  'agent/types',

  'governance',
  'governance/artifacts',
  'governance/pipeline',

  'tools',
  'tools/index',
  'tools/adapters',
  'tools/adapters/index',
  'tools/adapters/scenario-execute',
  'tools/adapters/scenario-profiles',
  'tools/adapters/self',
  // 'tools/adapters/self/index',  // No index.ts
  'tools/adapters/self/context',
  'tools/adapters/shadow-worktree',
  'tools/adapters/codemod',
  'tools/adapters/proc',
  'tools/adapters/filesystem',
  'tools/adapters/code-exec',
  'tools/impls',
  'tools/impls/Registry',
  'tools/schemas',

  // 'verify-derivation',  // Actually at verification/verify-derivation.ts
// 'verify-derivation/index',
// 'verify-derivation/verify-derivation',

  'cli',
  'cli/commands',
  'cli/conversation-game',
  'cli/systemone-format',
  'cli/index',

  'decision',
  'decision/index',
  'decision/types',

  'query',

  'verification',
  'verification/index',
  'verification/verify-derivation',
  'verification/interpreter',
  'verification/record',
  'verification/vectors',

  'bridge',
  'budget',
  'cortex',
  'engine',
  'economy',
  'economy/types',
  'eval',
  'feedback',
  'game',
  'game/index',
  'game/meta-spec',
  'game/impls',
  'game/impls/GridWorldGame',
  'game/impls/BanditGame',
  'game/render',

  'imagination',
  'io',
  'io/connections',
  'io/connections/ws',
  'kernel',
  'kernel/index',
  'kernel/env',
  'kernel/types',
  'kernel/terms',
  'kernel/terms/codec',
  'kernel/terms/codec/narsese',
  'kernel/terms/intern',
  'kernel/truth',
  'kernel/KernelActionGate',
  'kernel/KernelBudgetGate',
  'kernel/KernelPerceptionGate',
  'kernel/KernelRewardGate',
  'kernel/GateRegistry',

  'learning',
  'memory',
  'memory/index',
  'memory/memory',
  'memory/EpisodicMemory',
  'memory/ConceptGraph',
  'memory/concept',
  'memory/embedding',
  'memory/associative',
  'memory/state',
  'memory/state/serialization',
  'memory/term-filter',
  'memory/retrieval-verified',
  'memory/focus',
  'memory/links',
  'memory/links/index',
  'memory/links/Layer',
  'memory/links/types',
  'memory/types',

  'meta',
  'metrics',
  'metrics/prometheus',
  'metta',
  'mining',
  'motor',
  'nar',
  'nar-io',
  'nar-presets',
  'nl',
  'observability',
  'oracles',
  'otel',
  'plugins',
  'portals',
  'ports',
  'ports/decision',
  'profiles',
  'proposal',
  'query',
  'reason',
  'reason/inference-controller',
  'reason/strategies',
  'reason/strategies/base',
  'reason/strategy-algebra',
  'reflex',
  'resources',
  'rl',
  'rl/baselines',
  'rl/impls',
  'rl/impls/QBeliefStore',
  'rl/impls/reward-term',
  'rl/parity-acceptance',
  'rlfp',
  'rules',
  'rules/index',
  'rules/impls',
  'rules/impls/rule-builder',
  'rules/impls/registration',
  'rules/impls/processor',
  'rules/impls/meta-rules',
  'rules/impls/hydration',
  'rules/impls/builtin-table',
  'rules/impls/ranking',
  'rules/impls/rule-table',
  'rules/extended',
  'rules/extended/comparison-ext',
  'rules/verifier-truth-table',
  'self',
  'state',
  'strategies',
  'stream',
  'surface',
  'task',
  'task/index',
  'task/input',
  'task/manager',
  'task/record',
  'telemetry',
  'terms',
  'terms/index',
  'terms/operators',
  'terms/impls',
  'terms/impls/accessors',
  'terms/impls/intern',
  'terms/impls/factory',
  'terms/impls/valid-atom',
  'terms/impls/operation-term',
  'terms/impls/parser-peggy',
  'terms/impls/Truth',
  'terms/impls/serialize',
  'trace',
  'ui-contract',
  'worlds',
  'worlds/habitat',
  'worlds/pack',

  // Additional from aliases
  'cognitive',
  'cognitive/index',
  'cognitive/impls',
  'cognitive/impls/CognitiveRegistry',
  'cognitive/impls/MetacognitiveMonitor',
  'cooperation',
  'cooperation/delegation',
  'focus',
  'focus/Focus',
  'focus/GameFocus',
  'focus/FocusBag',
  'logics',
  'logics/nal',
  // 'logics/nal/index',  // No index.ts
  'logics/nal/codecs',
  'logics/nal/rules-ast',
  'logics/nal/rules',
  'logics/nal/interpreter',
  'logics/nal/laws',
  'logics/nal/temporal',
  'logics/nal/logic',
  'logics/axiomatic',
  'logics/axiomatic/logic',
  'logics/axiomatic/ast',
  'logics/axiomatic/sld',
  'logics/axiomatic/models',
  'logics/port',
  'logics/fuzzy',
  'capability',
  'capability/ontology',
  'capability/space',
  'capability/wasi-sandbox',
  'generated',
  'genome',
  'health',
  'deck',
  'dialogue',
  'drives',
  'facade',
  'faculties',
  'bag',
  'codec',
  'commands',
  'autonomy',
  'admit',
  'admit/repertoire',
];

async function pathToExportEntry(subpath: string): Promise<ExportEntry | null> {
  if (subpath === '.') {
    if (existsSync(join(SRC_DIR, 'index.ts'))) {
      return { types: './src/index.ts', import: './src/index.ts' };
    }
    return null;
  }

  const fullPath = join(SRC_DIR, subpath);
  const indexPath = join(fullPath, 'index.ts');
  const directPath = fullPath + '.ts';

  if (existsSync(indexPath)) {
    return {
      types: `./src/${subpath}/index.ts`,
      import: `./src/${subpath}/index.ts`,
    };
  }

  if (existsSync(directPath)) {
    return {
      types: `./src/${subpath}.ts`,
      import: `./src/${subpath}.ts`,
    };
  }

  // Check if it's a directory with TypeScript files (directory export)
  if (existsSync(fullPath)) {
    // Check if there are .ts files in the directory
    const { readdirSync } = await import('node:fs');
    try {
      const files = readdirSync(fullPath);
      if (files.some(f => f.endsWith('.ts'))) {
        // Export the directory (will be resolved by module resolution)
        return {
          types: `./src/${subpath}/`,
          import: `./src/${subpath}/`,
        };
      }
    } catch {
      // Ignore
    }
  }

  return null;
}

async function generateExports(): Promise<Record<string, ExportEntry>> {
  const exports: Record<string, ExportEntry> = {};
  let missing = 0;

  for (const subpath of KNOWN_SUBPATHS) {
    const entry = await pathToExportEntry(subpath);
    if (entry) {
      const key = subpath === '.' ? '.' : `./${subpath}`;
      exports[key] = entry;
    } else {
      missing++;
      console.warn(`Warning: No entry point found for: ${subpath}`);
    }
  }

  console.log(`Missing entry points: ${missing}`);

  // Add @senars/* aliases
  const senarsExports: Record<string, ExportEntry> = {};
  for (const [key, value] of Object.entries(exports)) {
    if (key === '.') continue;
    const alias = key.replace('./', '@senars/');
    senarsExports[alias] = value;
  }

  return { ...exports, ...senarsExports };
}

function updatePackageJson(exports: Record<string, ExportEntry>): void {
  const pkgPath = join(ROOT, 'package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));

  pkg.exports = exports;

  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
}

async function main(): Promise<void> {
  console.log('Generating exports from known subpaths...');
  const exports = await generateExports();
  console.log(`Generated ${Object.keys(exports).length} export entries`);
  console.log('Updating package.json...');
  updatePackageJson(exports);
  console.log('Done!');
}

main();