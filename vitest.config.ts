import path from 'node:path';
import { defineConfig } from 'vitest/config';

// Plugin to normalize imports: remove trailing slashes
const normalizeImportsPlugin = {
  name: 'normalize-imports',
  enforce: 'pre' as const,
  resolveId(id, importer) {
    if (id.endsWith('/') && !id.endsWith('//')) {
      return id.slice(0, -1);
    }
    return null;
  },
};

// Explicit aliases only — Vitest ignores `resolve.tsconfigPaths`.
const aliases = [
  // Non-standard mappings (don't follow @senars/pkg/* -> ./src/pkg/* pattern)
  {
    find: '@senars/util/builder',
    replacement: path.resolve(__dirname, './packages/util/src/builder/index.ts'),
  },
  {
    find: '@senars/core/verify-derivation',
    replacement: path.resolve(__dirname, './packages/verification/src/verify-derivation.ts'),
  },
  {
    find: '@senars/util/memory/in-memory-session-manager',
    replacement: path.resolve(__dirname, './packages/memory/src/in-memory-session-manager.ts'),
  },
  { find: '@senars/util/utils/unify', replacement: path.resolve(__dirname, './packages/util/src/unify.ts') },
  { find: '@senars/util/bag', replacement: path.resolve(__dirname, './packages/util/src/bag.ts') },
  { find: '@senars/util/errors', replacement: path.resolve(__dirname, './packages/util/src/error.ts') },
  { find: '@senars/util/events', replacement: path.resolve(__dirname, './packages/events/src/signal.ts') },
  {
    find: '@senars/util/event-bus',
    replacement: path.resolve(__dirname, './packages/events/src/event-bus.ts'),
  },
  {
    find: '@senars/util/memory',
    replacement: path.resolve(__dirname, './packages/memory/src/in-memory-session-manager.ts'),
  },
  {
    find: '@senars/util/types/cognitive',
    replacement: path.resolve(__dirname, './packages/types/src/cognitive.ts'),
  },
  {
    find: '@senars/util/types/memory',
    replacement: path.resolve(__dirname, './packages/types/src/memory.ts'),
  },
  {
    find: '@senars/util/types/transport',
    replacement: path.resolve(__dirname, './packages/types/src/transport.ts'),
  },
  {
    find: '@senars/schemas/lens-schema',
    replacement: path.resolve(__dirname, './packages/protocol/src/lens-schema.ts'),
  },
  // Cooperation
  {
    find: '@senars/cooperation/delegation',
    replacement: path.resolve(__dirname, './packages/cooperation/src/delegation.ts'),
  },
  // Metrics prometheus (only dynamically imported in tests, not in src)
  {
    find: '@senars/metrics/prometheus',
    replacement: path.resolve(__dirname, './packages/metrics/src/prometheus.ts'),
  },
  // UI shell
  {
    find: '@senars/ui-shell/framework',
    replacement: path.resolve(__dirname, './ui-shell/src/framework/index.ts'),
  },
  {
    find: '@senars/ui-shell/core',
    replacement: path.resolve(__dirname, './ui-shell/src/core/index.ts'),
  },
  // Memory class
  { find: '@senars/memory/memory', replacement: path.resolve(__dirname, './packages/memory/src/memory.ts') },
  { find: '@senars/memory/Memory', replacement: path.resolve(__dirname, './packages/memory/src/memory.ts') },
  // UI contract
  {
    find: '@senars/ui-contract/framework',
    replacement: path.resolve(__dirname, './ui-contract/src/framework/index.ts'),
  },
  {
    find: '@senars/ui-contract/core',
    replacement: path.resolve(__dirname, './ui-contract/src/core/index.ts'),
  },
  {
    find: '@senars/ui-contract/modulation',
    replacement: path.resolve(__dirname, './ui-contract/src/modulation/index.ts'),
  },
  // UI package
  { find: /^@senars\/ui\/server\/UnifiedGraphProjection$/, replacement: path.resolve(__dirname, './ui/src/server/UnifiedGraphProjection.ts') },
  { find: /^@senars\/ui\/server\/(.*)$/, replacement: path.resolve(__dirname, './ui/src/server/$1') },
  { find: /^@senars\/ui\/client\/(.*)$/, replacement: path.resolve(__dirname, './ui/src/client/$1') },
  { find: '@senars/ui/server', replacement: path.resolve(__dirname, './ui/src/server/index.ts') },
  { find: '@senars/ui/scenarios', replacement: path.resolve(__dirname, './ui/src/server/scenarios.ts') },
  { find: '@senars/ui/framework', replacement: path.resolve(__dirname, './ui/src/client/framework/index.ts') },
  // UI components
  { find: '@senars/ui-components/framework/facet', replacement: path.resolve(__dirname, './packages/ui-components/src/framework/facet.ts') },
  { find: '@senars/ui-components/framework/surface', replacement: path.resolve(__dirname, './packages/ui-components/src/framework/surface.ts') },
  { find: '@senars/ui-components/framework/validator', replacement: path.resolve(__dirname, './packages/ui-components/src/framework/validator.ts') },
  { find: '@senars/ui-components/framework', replacement: path.resolve(__dirname, './packages/ui-components/src/framework/index.ts') },
  { find: '@senars/ui-components/*', replacement: path.resolve(__dirname, './packages/ui-components/src/*') },
  // Nar sub-paths that map to different packages
  { find: '@senars/nar/metrics', replacement: path.resolve(__dirname, './packages/metrics/src/index.ts') },
  {
    find: '@senars/nar/metrics/prometheus',
    replacement: path.resolve(__dirname, './packages/metrics/src/prometheus.ts'),
  },
  { find: '@senars/nar/tools', replacement: path.resolve(__dirname, './packages/tools/src/index.ts') },
  {
    find: '@senars/nar/tools/schemas',
    replacement: path.resolve(__dirname, './packages/tools/src/schemas.ts'),
  },
  { find: '@senars/task/input', replacement: path.resolve(__dirname, './packages/task/src/input.ts') },
  { find: '@senars/task/manager', replacement: path.resolve(__dirname, './packages/task/src/manager.ts') },
  { find: '@senars/task/record', replacement: path.resolve(__dirname, './packages/task/src/record.ts') },
  // Util sub-paths (tsconfig wildcard should handle but adding explicit for reliability)
  { find: '@senars/util/assert', replacement: path.resolve(__dirname, './packages/util/src/assert.ts') },
  { find: '@senars/util/async', replacement: path.resolve(__dirname, './packages/util/src/async.ts') },
  { find: '@senars/util/bandit', replacement: path.resolve(__dirname, './packages/util/src/bandit.ts') },
  {
    find: '@senars/util/bounded-map',
    replacement: path.resolve(__dirname, './packages/util/src/bounded-map.ts'),
  },
  {
    find: '@senars/util/capability-risk',
    replacement: path.resolve(__dirname, './packages/util/src/capability-risk.ts'),
  },
  { find: '@senars/util/cli', replacement: path.resolve(__dirname, './packages/util/src/cli.ts') },
  { find: '@senars/util/clock', replacement: path.resolve(__dirname, './packages/util/src/clock.ts') },
  {
    find: '@senars/util/cognitive-schemas',
    replacement: path.resolve(__dirname, './packages/util/src/cognitive-schemas.ts'),
  },
  { find: '@senars/util/collections/grouping', replacement: path.resolve(__dirname, './packages/util/src/collections/grouping.ts') },
  { find: '@senars/util/collections/iteration', replacement: path.resolve(__dirname, './packages/util/src/collections/iteration.ts') },
  { find: '@senars/util/collections/ring-buffer', replacement: path.resolve(__dirname, './packages/util/src/collections/ring-buffer.ts') },
  { find: '@senars/util/collections/set-map', replacement: path.resolve(__dirname, './packages/util/src/collections/set-map.ts') },
  { find: '@senars/util/collections/sorting', replacement: path.resolve(__dirname, './packages/util/src/collections/sorting.ts') },
  {
    find: '@senars/util/collections',
    replacement: path.resolve(__dirname, './packages/util/src/collections/index.ts'),
  },
  {
    find: '@senars/util/config-migrate',
    replacement: path.resolve(__dirname, './packages/util/src/config-migrate.ts'),
  },
  {
    find: '@senars/util/circuit-breaker',
    replacement: path.resolve(__dirname, './packages/util/src/circuit-breaker.ts'),
  },
  {
    find: '@senars/util/diagnostics',
    replacement: path.resolve(__dirname, './packages/util/src/diagnostics.ts'),
  },
  { find: '@senars/util/disposal', replacement: path.resolve(__dirname, './packages/util/src/disposal.ts') },
  {
    find: '@senars/util/divergence',
    replacement: path.resolve(__dirname, './packages/util/src/divergence.ts'),
  },
  { find: '@senars/util/error', replacement: path.resolve(__dirname, './packages/util/src/error.ts') },
  {
    find: '@senars/util/env-validate',
    replacement: path.resolve(__dirname, './packages/util/src/env-validate.ts'),
  },
  { find: '@senars/util/event-sink', replacement: path.resolve(__dirname, './packages/util/src/event-sink.ts') },
  { find: '@senars/util/eval', replacement: path.resolve(__dirname, './packages/util/src/eval.ts') },
  { find: '@senars/util/format', replacement: path.resolve(__dirname, './packages/util/src/format.ts') },
  { find: '@senars/util/fs', replacement: path.resolve(__dirname, './packages/util/src/fs.ts') },
  { find: '@senars/util/guards', replacement: path.resolve(__dirname, './packages/util/src/guards.ts') },
  { find: '@senars/util/hash', replacement: path.resolve(__dirname, './packages/util/src/hash.ts') },
  { find: '@senars/util/id', replacement: path.resolve(__dirname, './packages/util/src/id.ts') },
  { find: '@senars/util/json', replacement: path.resolve(__dirname, './packages/util/src/json.ts') },
  {
    find: '@senars/util/keyed-collection',
    replacement: path.resolve(__dirname, './packages/util/src/keyed-collection.ts'),
  },
  { find: '@senars/util/ledger', replacement: path.resolve(__dirname, './packages/util/src/ledger.ts') },
  { find: '@senars/util/logger', replacement: path.resolve(__dirname, './packages/util/src/logger.ts') },
  {
    find: '@senars/util/lru-cache',
    replacement: path.resolve(__dirname, './packages/util/src/lru-cache.ts'),
  },
  {
    find: '@senars/util/middleware',
    replacement: path.resolve(__dirname, './packages/util/src/middleware.ts'),
  },
  { find: '@senars/util/numeric', replacement: path.resolve(__dirname, './packages/util/src/numeric.ts') },
  { find: '@senars/util/object', replacement: path.resolve(__dirname, './packages/util/src/object.ts') },
  { find: '@senars/util/prompt', replacement: path.resolve(__dirname, './packages/util/src/prompt.ts') },
  { find: '@senars/util/random', replacement: path.resolve(__dirname, './packages/util/src/random.ts') },
  {
    find: '@senars/util/rate-limit',
    replacement: path.resolve(__dirname, './packages/util/src/rate-limit.ts'),
  },
  { find: '@senars/util/result', replacement: path.resolve(__dirname, './packages/util/src/result.ts') },
  { find: '@senars/util/retry', replacement: path.resolve(__dirname, './packages/util/src/retry.ts') },
  { find: '@senars/util/shutdown', replacement: path.resolve(__dirname, './packages/util/src/shutdown.ts') },
  { find: '@senars/util/stats', replacement: path.resolve(__dirname, './packages/util/src/stats.ts') },
  { find: '@senars/util/tally', replacement: path.resolve(__dirname, './packages/util/src/tally.ts') },
  {
    find: '@senars/util/similarity',
    replacement: path.resolve(__dirname, './packages/util/src/similarity.ts'),
  },
  { find: '@senars/util/text', replacement: path.resolve(__dirname, './packages/util/src/text.ts') },
  {
    find: '@senars/util/truth-schema',
    replacement: path.resolve(__dirname, './packages/util/src/truth-schema.ts'),
  },
  {
    find: '@senars/util/truth-algebra',
    replacement: path.resolve(__dirname, './packages/util/src/truth-algebra.ts'),
  },
  { find: '@senars/util/unify', replacement: path.resolve(__dirname, './packages/util/src/unify.ts') },
  { find: '@senars/util/witness', replacement: path.resolve(__dirname, './packages/util/src/witness.ts') },
  { find: '@senars/util/origins', replacement: path.resolve(__dirname, './packages/util/src/origins.ts') },
  { find: '@senars/util/alphabet', replacement: path.resolve(__dirname, './packages/util/src/alphabet.ts') },
  { find: '@senars/util/primitives', replacement: path.resolve(__dirname, './packages/util/src/primitives.ts') },
  { find: '@senars/util/bag-types', replacement: path.resolve(__dirname, './packages/util/src/bag-types.ts') },
  { find: '@senars/util/rate-limit', replacement: path.resolve(__dirname, './packages/util/src/rate-limit.ts') },
  { find: '@senars/util/registry', replacement: path.resolve(__dirname, './packages/util/src/registry.ts') },
  { find: '@senars/util/result', replacement: path.resolve(__dirname, './packages/util/src/result.ts') },
  { find: '@senars/util/retry', replacement: path.resolve(__dirname, './packages/util/src/retry.ts') },
  { find: '@senars/util/shutdown', replacement: path.resolve(__dirname, './packages/util/src/shutdown.ts') },
  {
    find: '@senars/util/health-status',
    replacement: path.resolve(__dirname, './packages/util/src/health-status.ts'),
  },
  // Trailing slash imports (normalizeImportsPlugin should handle but just in case)
  { find: '@senars/util/', replacement: path.resolve(__dirname, './packages/util/src/index.ts') },
  { find: '@senars/utils/', replacement: path.resolve(__dirname, './packages/util/src/index.ts') },
  // Top-level util (for UI imports - tsconfig excludes ui/ so explicit alias needed)
  { find: /^@senars\/util$/, replacement: path.resolve(__dirname, './packages/util/src/index.ts') },
  { find: /^@senars\/utils$/, replacement: path.resolve(__dirname, './packages/util/src/index.ts') },
  { find: '@senars/util/index', replacement: path.resolve(__dirname, './packages/util/src/index.ts') },
  // Agent index (function alias doesn't match 'index' subpath)
  { find: '@senars/agent/index', replacement: path.resolve(__dirname, './packages/agent/src/index.ts') },
  // Governance
  {
    find: '@senars/governance/artifacts',
    replacement: path.resolve(__dirname, './packages/governance/src/artifacts.ts'),
  },
  {
    find: '@senars/governance/pipeline',
    replacement: path.resolve(__dirname, './packages/governance/src/pipeline.ts'),
  },
  // Tools adapters sub-paths (rely on tsconfig @senars/tools/* -> ./packages/tools/src/*)
  {
    find: /^@senars\/tools\/adapters$/,
    replacement: path.resolve(__dirname, './packages/tools/src/adapters/index.ts'),
  },
  {
    find: '@senars/tools/adapters/self/context',
    replacement: path.resolve(__dirname, './packages/tools/src/adapters/self/context.ts'),
  },
  {
    find: '@senars/tools/adapters/filesystem',
    replacement: path.resolve(__dirname, './packages/tools/src/adapters/filesystem.ts'),
  },
  {
    find: '@senars/tools/adapters/code-exec',
    replacement: path.resolve(__dirname, './packages/tools/src/adapters/code-exec.ts'),
  },
  {
    find: '@senars/tools/adapters/shadow-worktree',
    replacement: path.resolve(__dirname, './packages/tools/src/adapters/shadow-worktree.ts'),
  },
  {
    find: '@senars/tools/adapters/scenario-execute',
    replacement: path.resolve(__dirname, './packages/tools/src/adapters/scenario-execute.ts'),
  },
  {
    find: '@senars/tools/adapters/scenario-profiles',
    replacement: path.resolve(__dirname, './packages/tools/src/adapters/scenario-profiles.ts'),
  },
  {
    find: '@senars/tools/adapters/self',
    replacement: path.resolve(__dirname, './packages/tools/src/adapters/self/index.ts'),
  },
  {
    find: '@senars/tools/adapters/codemod',
    replacement: path.resolve(__dirname, './packages/tools/src/adapters/codemod.ts'),
  },
  {
    find: '@senars/tools/adapters/proc',
    replacement: path.resolve(__dirname, './packages/tools/src/adapters/proc.ts'),
  },
  // LM index (for dynamic imports in tests)
  { find: '@senars/lm/index', replacement: path.resolve(__dirname, './packages/lm/src/index.ts') },
  {
    find: '@senars/lm/providers/llamacpp',
    replacement: path.resolve(__dirname, './packages/lm/src/providers/llamacpp.ts'),
  },
  { find: '@senars/lm/providers/constants', replacement: path.resolve(__dirname, './packages/lm/src/providers/constants.ts') },
  { find: '@senars/lm/providers', replacement: path.resolve(__dirname, './packages/lm/src/providers.ts') },
  {
    find: '@senars/lm/service/sanitize',
    replacement: path.resolve(__dirname, './packages/lm/src/service/sanitize.ts'),
  },
  // Cognitive index (for dynamic imports in tests)
  {
    find: '@senars/cognitive/index',
    replacement: path.resolve(__dirname, './packages/cognitive/src/index.ts'),
  },
  // Kernel index
  { find: '@senars/kernel/index', replacement: path.resolve(__dirname, './packages/kernel/src/index.ts') },
  { find: '@senars/kernel/env', replacement: path.resolve(__dirname, './packages/kernel/src/env.ts') },
  {
    find: '@senars/kernel/terms/codec/narsese',
    replacement: path.resolve(__dirname, './packages/terms/src/kernel-terms/codec/narsese.ts'),
  },
  {
    find: '@senars/kernel/terms/intern',
    replacement: path.resolve(__dirname, './packages/terms/src/kernel-terms/intern.ts'),
  },
  { find: '@senars/kernel/truth', replacement: path.resolve(__dirname, './packages/kernel/src/truth.ts') },
  // Game index
  { find: '@senars/game/index', replacement: path.resolve(__dirname, './packages/game/src/index.ts') },
  {
    find: '@senars/game/meta-spec',
    replacement: path.resolve(__dirname, './packages/game/src/meta-spec.ts'),
  },
  // Memory index
  { find: '@senars/memory/index', replacement: path.resolve(__dirname, './packages/memory/src/index.ts') },
  // Reason
  {
    find: '@senars/reason/inference-controller',
    replacement: path.resolve(__dirname, './packages/reason/src/inference-controller.ts'),
  },
  {
    find: '@senars/reason/strategies/base',
    replacement: path.resolve(__dirname, './packages/reason/src/strategies/base.ts'),
  },
  // Kernel gate classes (tsconfig wildcard resolves to .ts but files are at root)
  {
    find: '@senars/kernel/KernelActionGate',
    replacement: path.resolve(__dirname, './packages/governance/src/gates/KernelActionGate.ts'),
  },
  {
    find: '@senars/kernel/KernelBudgetGate',
    replacement: path.resolve(__dirname, './packages/governance/src/gates/KernelBudgetGate.ts'),
  },
  {
    find: '@senars/kernel/KernelPerceptionGate',
    replacement: path.resolve(__dirname, './packages/governance/src/gates/KernelPerceptionGate.ts'),
  },
  {
    find: '@senars/kernel/KernelRewardGate',
    replacement: path.resolve(__dirname, './packages/governance/src/gates/KernelRewardGate.ts'),
  },
  {
    find: '@senars/kernel/GateRegistry',
    replacement: path.resolve(__dirname, './packages/governance/src/gates/GateRegistry.ts'),
  },
  // Focus classes
  { find: '@senars/focus/Focus', replacement: path.resolve(__dirname, './packages/focus/src/Focus.ts') },
  {
    find: '@senars/focus/GameFocus',
    replacement: path.resolve(__dirname, './packages/focus/src/GameFocus.ts'),
  },
  {
    find: '@senars/focus/FocusBag',
    replacement: path.resolve(__dirname, './packages/focus/src/FocusBag.ts'),
  },
  // NAL logic classes
  {
    find: '@senars/logics/nal/codecs',
    replacement: path.resolve(__dirname, './packages/logics/src/nal/codecs.ts'),
  },
  {
    find: '@senars/logics/nal/rules-ast',
    replacement: path.resolve(__dirname, './packages/logics/src/nal/rules-ast.ts'),
  },
  { find: '@senars/logics/nal/rules/engine', replacement: path.resolve(__dirname, './packages/logics/src/nal/rules/engine.ts') },
  {
    find: '@senars/logics/nal/rules',
    replacement: path.resolve(__dirname, './packages/logics/src/nal/rules.ts'),
  },
  {
    find: '@senars/logics/nal/interpreter',
    replacement: path.resolve(__dirname, './packages/logics/src/nal/interpreter.ts'),
  },
  {
    find: '@senars/logics/nal/laws',
    replacement: path.resolve(__dirname, './packages/logics/src/nal/laws.ts'),
  },
  {
    find: '@senars/logics/nal/temporal',
    replacement: path.resolve(__dirname, './packages/logics/src/nal/temporal.ts'),
  },
  {
    find: '@senars/logics/nal/index',
    replacement: path.resolve(__dirname, './packages/logics/src/nal/index.ts'),
  },
  {
    find: '@senars/logics/nal/logic',
    replacement: path.resolve(__dirname, './packages/logics/src/nal/logic.ts'),
  },
  {
    find: '@senars/logics/axiomatic/logic',
    replacement: path.resolve(__dirname, './packages/logics/src/axiomatic/logic.ts'),
  },
  {
    find: '@senars/logics/axiomatic/ast',
    replacement: path.resolve(__dirname, './packages/logics/src/axiomatic/ast.ts'),
  },
  {
    find: '@senars/logics/axiomatic/sld',
    replacement: path.resolve(__dirname, './packages/logics/src/axiomatic/sld.ts'),
  },
  {
    find: '@senars/logics/axiomatic/models',
    replacement: path.resolve(__dirname, './packages/logics/src/axiomatic/models.ts'),
  },
  {
    find: '@senars/logics/axiomatic/certificates',
    replacement: path.resolve(__dirname, './packages/logics/src/axiomatic/certificates.ts'),
  },
  { find: '@senars/logics/port', replacement: path.resolve(__dirname, './packages/logics/src/port.ts') },
  { find: '@senars/logics/fuzzy', replacement: path.resolve(__dirname, './packages/logics/src/fuzzy.ts') },
  // Terms/impls
  {
    find: '@senars/terms/impls/accessors',
    replacement: path.resolve(__dirname, './packages/terms/src/impls/accessors.ts'),
  },
  {
    find: '@senars/terms/impls/intern',
    replacement: path.resolve(__dirname, './packages/terms/src/impls/intern.ts'),
  },
  {
    find: '@senars/terms/impls/factory',
    replacement: path.resolve(__dirname, './packages/terms/src/impls/factory.ts'),
  },
  {
    find: '@senars/terms/impls/valid-atom',
    replacement: path.resolve(__dirname, './packages/terms/src/impls/valid-atom.ts'),
  },
  {
    find: '@senars/terms/impls/operation-term',
    replacement: path.resolve(__dirname, './packages/terms/src/impls/operation-term.ts'),
  },
  {
    find: '@senars/terms/impls/parser-peggy',
    replacement: path.resolve(__dirname, './packages/terms/src/impls/parser-peggy.ts'),
  },
  {
    find: '@senars/terms/impls/Truth',
    replacement: path.resolve(__dirname, './packages/terms/src/impls/Truth.ts'),
  },
  {
    find: '@senars/terms/impls/serialize',
    replacement: path.resolve(__dirname, './packages/terms/src/impls/serialize.ts'),
  },
  // Memory classes
  {
    find: '@senars/memory/EpisodicMemory',
    replacement: path.resolve(__dirname, './packages/memory/src/EpisodicMemory.ts'),
  },
  {
    find: '@senars/memory/ConceptGraph',
    replacement: path.resolve(__dirname, './packages/memory/src/ConceptGraph.ts'),
  },
  {
    find: '@senars/memory/concept',
    replacement: path.resolve(__dirname, './packages/memory/src/concept.ts'),
  },
  {
    find: '@senars/memory/embedding',
    replacement: path.resolve(__dirname, './packages/memory/src/embedding.ts'),
  },
  {
    find: '@senars/memory/associative',
    replacement: path.resolve(__dirname, './packages/memory/src/associative.ts'),
  },
  {
    find: '@senars/memory/state/serialization',
    replacement: path.resolve(__dirname, './packages/memory/src/state/serialization.ts'),
  },
  {
    find: '@senars/memory/term-filter',
    replacement: path.resolve(__dirname, './packages/memory/src/term-filter.ts'),
  },
  {
    find: '@senars/memory/retrieval-verified',
    replacement: path.resolve(__dirname, './packages/memory/src/retrieval-verified.ts'),
  },
  { find: '@senars/memory/focus', replacement: path.resolve(__dirname, './packages/memory/src/focus.ts') },
  {
    find: '@senars/memory/links/Layer',
    replacement: path.resolve(__dirname, './packages/memory/src/links/Layer.ts'),
  },
  {
    find: '@senars/memory/links/types',
    replacement: path.resolve(__dirname, './packages/memory/src/links/types.ts'),
  },
  {
    find: '@senars/memory/links/index',
    replacement: path.resolve(__dirname, './packages/memory/src/links/index.ts'),
  },
  { find: '@senars/terms/index', replacement: path.resolve(__dirname, './packages/terms/src/index.ts') },
  {
    find: '@senars/terms/operators',
    replacement: path.resolve(__dirname, './packages/terms/src/operators.ts'),
  },
  {
    find: '@senars/verification/index',
    replacement: path.resolve(__dirname, './packages/verification/src/index.ts'),
  },
  {
    find: '@senars/verification/verify-derivation',
    replacement: path.resolve(__dirname, './packages/verification/src/verify-derivation.ts'),
  },
  { find: '@senars/nar/nar-io', replacement: path.resolve(__dirname, './src/nar-io.ts') },
  { find: '@senars/nar/nar-presets', replacement: path.resolve(__dirname, './src/nar-presets.ts') },
  {
    find: '@senars/nar/agent/builder',
    replacement: path.resolve(__dirname, './packages/agent/src/builder.ts'),
  },
  {
    find: '@senars/nar/agent/compaction',
    replacement: path.resolve(__dirname, './packages/agent/src/compaction.ts'),
  },
  { find: '@senars/nar/agent/index', replacement: path.resolve(__dirname, './packages/agent/src/index.ts') },
  {
    find: '@senars/nar/capability/ontology',
    replacement: path.resolve(__dirname, './packages/capability/src/ontology.ts'),
  },
  {
    find: '@senars/nar/capability/space',
    replacement: path.resolve(__dirname, './packages/capability/src/space.ts'),
  },
  {
    find: '@senars/nar/cognitive/impls/CognitiveRegistry',
    replacement: path.resolve(__dirname, './packages/cognitive/src/impls/CognitiveRegistry.ts'),
  },
  {
    find: '@senars/nar/decision/index',
    replacement: path.resolve(__dirname, './packages/decision/src/index.ts'),
  },
  {
    find: '@senars/nar/errors/index',
    replacement: path.resolve(__dirname, './packages/errors/src/index.ts'),
  },
  {
    find: '@senars/nar/cooperation/delegation',
    replacement: path.resolve(__dirname, './packages/cooperation/src/delegation.ts'),
  },
  {
    find: '@senars/nar/memory/memory',
    replacement: path.resolve(__dirname, './packages/memory/src/memory.ts'),
  },
  {
    find: '@senars/nar/rules/extended/comparison-ext',
    replacement: path.resolve(__dirname, './packages/rules/src/extended/comparison-ext.ts'),
  },
  {
    find: '@senars/nar/rules/impls/registration',
    replacement: path.resolve(__dirname, './packages/rules/src/impls/registration.ts'),
  },
  {
    find: '@senars/nar/rules/impls/rule-builder',
    replacement: path.resolve(__dirname, './packages/rules/src/impls/rule-builder.ts'),
  },
  { find: '@senars/nar/task/input', replacement: path.resolve(__dirname, './packages/task/src/input.ts') },
  { find: '@senars/nar/terms/index', replacement: path.resolve(__dirname, './packages/terms/src/index.ts') },
  {
    find: '@senars/nar/terms/operators',
    replacement: path.resolve(__dirname, './packages/terms/src/operators.ts'),
  },
  {
    find: '@senars/nar/tools/adapters/filesystem',
    replacement: path.resolve(__dirname, './packages/tools/src/adapters/filesystem.ts'),
  },
  {
    find: '@senars/nar/tools/adapters/self/context',
    replacement: path.resolve(__dirname, './packages/tools/src/adapters/self/context.ts'),
  },
  {
    find: '@senars/nar/tools/impls/Registry',
    replacement: path.resolve(__dirname, './packages/tools/src/impls/Registry.ts'),
  },
  {
    find: '@senars/utils/similarity',
    replacement: path.resolve(__dirname, './packages/util/src/similarity.ts'),
  },
  // LM system-one modules
  {
    find: '@senars/lm/embedding-runtime',
    replacement: path.resolve(__dirname, './packages/lm/src/embedding-runtime.ts'),
  },
  {
    find: '@senars/lm/provider-runtime',
    replacement: path.resolve(__dirname, './packages/lm/src/provider-runtime.ts'),
  },
  {
    find: '@senars/lm/runtime/llama-runtime',
    replacement: path.resolve(__dirname, './packages/lm/src/runtime/llama-runtime.ts'),
  },
  {
    find: '@senars/lm/system-one/action-transducer',
    replacement: path.resolve(__dirname, './packages/lm/src/system-one/action-transducer.ts'),
  },
  {
    find: '@senars/lm/system-one/algebra',
    replacement: path.resolve(__dirname, './packages/lm/src/system-one/algebra.ts'),
  },
  {
    find: '@senars/lm/system-one/calibration-fit',
    replacement: path.resolve(__dirname, './packages/lm/src/system-one/calibration-fit.ts'),
  },
  {
    find: '@senars/lm/system-one/contrastive',
    replacement: path.resolve(__dirname, './packages/lm/src/system-one/contrastive.ts'),
  },
  {
    find: '@senars/lm/system-one/distill',
    replacement: path.resolve(__dirname, './packages/lm/src/system-one/distill.ts'),
  },
  {
    find: '@senars/lm/system-one/distribution',
    replacement: path.resolve(__dirname, './packages/lm/src/system-one/distribution.ts'),
  },
  {
    find: '@senars/lm/system-one/embedding-cache',
    replacement: path.resolve(__dirname, './packages/lm/src/system-one/embedding-cache.ts'),
  },
  {
    find: '@senars/lm/system-one/head-specs',
    replacement: path.resolve(__dirname, './packages/lm/src/system-one/head-specs.ts'),
  },
  {
    find: '@senars/lm/system-one/manifold',
    replacement: path.resolve(__dirname, './packages/lm/src/system-one/manifold.ts'),
  },
  {
    find: '@senars/lm/system-one/trace-grader',
    replacement: path.resolve(__dirname, './packages/lm/src/system-one/trace-grader.ts'),
  },
  {
    find: '@senars/lm/system-one/train',
    replacement: path.resolve(__dirname, './packages/lm/src/system-one/train.ts'),
  },
  {
    find: '@senars/lm/system-one/verify',
    replacement: path.resolve(__dirname, './packages/lm/src/system-one/verify.ts'),
  },
  {
    find: '@senars/lm/system-one/wake-gate',
    replacement: path.resolve(__dirname, './packages/lm/src/system-one/wake-gate.ts'),
  },
  {
    find: '@senars/lm/system-one/wasi-runtime',
    replacement: path.resolve(__dirname, './packages/lm/src/system-one/wasi-runtime.ts'),
  },
  {
    find: '@senars/lm/service/accounting',
    replacement: path.resolve(__dirname, './packages/lm/src/service/accounting.ts'),
  },
  {
    find: '@senars/lm/service/cache',
    replacement: path.resolve(__dirname, './packages/lm/src/service/cache.ts'),
  },
  { find: '@senars/lm/lm-service', replacement: path.resolve(__dirname, './packages/lm/src/lm-service.ts') },
  {
    find: '@senars/lm/provider-seams',
    replacement: path.resolve(__dirname, './packages/lm/src/provider-seams.ts'),
  },
  {
    find: '@senars/lm/rule-templates/schemas',
    replacement: path.resolve(__dirname, './packages/lm/src/rule-templates/schemas.ts'),
  },
  {
    find: '@senars/lm/rule/response-parser',
    replacement: path.resolve(__dirname, './packages/lm/src/rule/response-parser.ts'),
  },
  {
    find: '@senars/lm/in-cycle-inventory',
    replacement: path.resolve(__dirname, './packages/lm/src/in-cycle-inventory.ts'),
  },
  // Cognitive/impls
  {
    find: '@senars/cognitive/impls/CognitiveRegistry',
    replacement: path.resolve(__dirname, './packages/cognitive/src/impls/CognitiveRegistry.ts'),
  },
  {
    find: '@senars/cognitive/impls/MetacognitiveMonitor',
    replacement: path.resolve(__dirname, './packages/cognitive/src/impls/MetacognitiveMonitor.ts'),
  },
  // Rules/impls
  {
    find: '@senars/rules/impls/rule-builder',
    replacement: path.resolve(__dirname, './packages/rules/src/impls/rule-builder.ts'),
  },
  {
    find: '@senars/rules/impls/registration',
    replacement: path.resolve(__dirname, './packages/rules/src/impls/registration.ts'),
  },
  {
    find: '@senars/rules/impls/processor',
    replacement: path.resolve(__dirname, './packages/rules/src/impls/processor.ts'),
  },
  {
    find: '@senars/rules/impls/meta-rules',
    replacement: path.resolve(__dirname, './packages/rules/src/impls/meta-rules.ts'),
  },
  {
    find: '@senars/rules/impls/hydration',
    replacement: path.resolve(__dirname, './packages/rules/src/impls/hydration.ts'),
  },
  {
    find: '@senars/rules/impls/builtin-table',
    replacement: path.resolve(__dirname, './packages/rules/src/impls/builtin-table.ts'),
  },
  {
    find: '@senars/rules/impls/ranking',
    replacement: path.resolve(__dirname, './packages/rules/src/impls/ranking.ts'),
  },
  {
    find: '@senars/rules/impls/rule-table',
    replacement: path.resolve(__dirname, './packages/rules/src/impls/rule-table.ts'),
  },
  {
    find: '@senars/rules/extended/comparison-ext',
    replacement: path.resolve(__dirname, './packages/rules/src/extended/comparison-ext.ts'),
  },
  {
    find: '@senars/rules/verifier-truth-table',
    replacement: path.resolve(__dirname, './packages/rules/src/verifier-truth-table.ts'),
  },
  // RL/impls
  {
    find: '@senars/rl/impls/QBeliefStore',
    replacement: path.resolve(__dirname, './packages/rl/src/impls/QBeliefStore.ts'),
  },
  {
    find: '@senars/rl/impls/reward-term',
    replacement: path.resolve(__dirname, './packages/rl/src/impls/reward-term.ts'),
  },
  {
    find: '@senars/rl/parity-acceptance',
    replacement: path.resolve(__dirname, './packages/rl/src/parity-acceptance.ts'),
  },
  { find: '@senars/rl/index', replacement: path.resolve(__dirname, './packages/rl/src/index.ts') },
  // Reflex
  {
    find: '@senars/reflex/EpsilonGreedyReflex',
    replacement: path.resolve(__dirname, './packages/reflex/src/EpsilonGreedyReflex.ts'),
  },
  {
    find: '@senars/reflex/Negotiator',
    replacement: path.resolve(__dirname, './packages/reflex/src/Negotiator.ts'),
  },
  {
    find: '@senars/reflex/adapters',
    replacement: path.resolve(__dirname, './packages/reflex/src/adapters.ts'),
  },
  // RLFP
  { find: '@senars/rlfp/knobs', replacement: path.resolve(__dirname, './packages/rlfp/src/knobs.ts') },
  {
    find: '@senars/rlfp/trajectory-store',
    replacement: path.resolve(__dirname, './packages/rlfp/src/trajectory-store.ts'),
  },
  { find: '@senars/rlfp/index', replacement: path.resolve(__dirname, './packages/rlfp/src/index.ts') },
  // Strategies
  {
    find: '@senars/strategies/premise/term-link',
    replacement: path.resolve(__dirname, './packages/strategies/src/premise/term-link.ts'),
  },
  {
    find: '@senars/strategies/premise/selection-strategies',
    replacement: path.resolve(__dirname, './packages/strategies/src/premise/selection-strategies.ts'),
  },
  {
    find: '@senars/strategies/premise/primitives',
    replacement: path.resolve(__dirname, './packages/strategies/src/premise/primitives.ts'),
  },
  {
    find: '@senars/strategies/sampling/WindowedRoulette',
    replacement: path.resolve(__dirname, './packages/strategies/src/sampling/WindowedRoulette.ts'),
  },
  {
    find: '@senars/strategies/lm-graph/RuleGraph',
    replacement: path.resolve(__dirname, './packages/strategies/src/lm-graph/RuleGraph.ts'),
  },
  {
    find: '@senars/strategies/attention/NullAttentionModel',
    replacement: path.resolve(__dirname, './packages/strategies/src/attention/NullAttentionModel.ts'),
  },
  {
    find: '@senars/strategies/attention/SimpleAttention',
    replacement: path.resolve(__dirname, './packages/strategies/src/attention/SimpleAttention.ts'),
  },
  // NL
  { find: '@senars/nl/firewall', replacement: path.resolve(__dirname, './packages/nl/src/firewall.ts') },
  { find: '@senars/nl/generation', replacement: path.resolve(__dirname, './packages/nl/src/generation.ts') },
  {
    find: '@senars/nl/singleflight',
    replacement: path.resolve(__dirname, './packages/nl/src/singleflight.ts'),
  },
  { find: '@senars/nl/cache', replacement: path.resolve(__dirname, './packages/nl/src/cache.ts') },
  {
    find: '@senars/nl/understanding',
    replacement: path.resolve(__dirname, './packages/nl/src/understanding.ts'),
  },
  // Kernel
  { find: '@senars/kernel/stamp', replacement: path.resolve(__dirname, './packages/kernel/src/stamp.ts') },
  { find: '@senars/kernel/types', replacement: path.resolve(__dirname, './packages/kernel/src/types.ts') },
  { find: '@senars/kernel/step', replacement: path.resolve(__dirname, './packages/kernel/src/step.ts') },
  {
    find: '@senars/kernel/event-ring',
    replacement: path.resolve(__dirname, './packages/kernel/src/event-ring.ts'),
  },
  {
    find: '@senars/kernel/gate-base',
    replacement: path.resolve(__dirname, './packages/governance/src/gates/gate-base.ts'),
  },
  // Log
  {
    find: '@senars/log/StatePersister',
    replacement: path.resolve(__dirname, './packages/log/src/StatePersister.ts'),
  },
  { find: '@senars/log/store', replacement: path.resolve(__dirname, './packages/log/src/store.ts') },
  {
    find: '@senars/log/GateEventLedger',
    replacement: path.resolve(__dirname, './packages/log/src/GateEventLedger.ts'),
  },
  {
    find: '@senars/log/DerivationLedger',
    replacement: path.resolve(__dirname, './packages/log/src/DerivationLedger.ts'),
  },
  {
    find: '@senars/log/replay-compat',
    replacement: path.resolve(__dirname, './packages/log/src/replay-compat.ts'),
  },
  {
    find: '@senars/log/KernelLedger',
    replacement: path.resolve(__dirname, './packages/log/src/KernelLedger.ts'),
  },
  // Game/impls
  { find: '@senars/game/registry', replacement: path.resolve(__dirname, './packages/game/src/registry.ts') },
  {
    find: '@senars/game/impls/ReasoningMetaGame',
    replacement: path.resolve(__dirname, './packages/game/src/impls/ReasoningMetaGame.ts'),
  },
  {
    find: '@senars/game/impls/BanditGame',
    replacement: path.resolve(__dirname, './packages/game/src/impls/BanditGame.ts'),
  },
  {
    find: '@senars/game/impls/GridWorldGame',
    replacement: path.resolve(__dirname, './packages/game/src/impls/GridWorldGame.ts'),
  },
  {
    find: '@senars/game/impls/SelfMetaGame',
    replacement: path.resolve(__dirname, './packages/game/src/impls/SelfMetaGame.ts'),
  },
  {
    find: '@senars/game/impls/ReasoningGame',
    replacement: path.resolve(__dirname, './packages/game/src/impls/ReasoningGame.ts'),
  },
  {
    find: '@senars/game/impls/MetaGame',
    replacement: path.resolve(__dirname, './packages/game/src/impls/MetaGame.ts'),
  },
  // Focus
  { find: '@senars/focus/task', replacement: path.resolve(__dirname, './packages/focus/src/task.ts') },
  { find: '@senars/focus/nal-ab', replacement: path.resolve(__dirname, './packages/focus/src/nal-ab.ts') },
  {
    find: '@senars/focus/scheduler-reward',
    replacement: path.resolve(__dirname, './packages/focus/src/scheduler-reward.ts'),
  },
  {
    find: '@senars/focus/episode-schemas',
    replacement: path.resolve(__dirname, './packages/focus/src/episode-schemas.ts'),
  },
  {
    find: '@senars/focus/schema-store',
    replacement: path.resolve(__dirname, './packages/focus/src/schema-store.ts'),
  },
  // Tools/impls
  {
    find: '@senars/tools/impls/Registry',
    replacement: path.resolve(__dirname, './packages/tools/src/impls/Registry.ts'),
  },
  {
    find: '@senars/tools/impls/self-concept',
    replacement: path.resolve(__dirname, './packages/tools/src/impls/self-concept.ts'),
  },
  {
    find: '@senars/tools/adapters/filesystem',
    replacement: path.resolve(__dirname, './packages/tools/src/adapters/filesystem.ts'),
  },
  {
    find: '@senars/tools/adapters/self/context',
    replacement: path.resolve(__dirname, './packages/tools/src/adapters/self/context.ts'),
  },
  {
    find: '@senars/tools/adapters/shadow-worktree',
    replacement: path.resolve(__dirname, './packages/tools/src/adapters/shadow-worktree.ts'),
  },
  {
    find: '@senars/tools/adapters/code-exec',
    replacement: path.resolve(__dirname, './packages/tools/src/adapters/code-exec.ts'),
  },
  { find: '@senars/tools/schemas', replacement: path.resolve(__dirname, './packages/tools/src/schemas.ts') },
  // Agent
  { find: '@senars/agent/builder', replacement: path.resolve(__dirname, './packages/agent/src/builder.ts') },
  {
    find: '@senars/agent/compaction',
    replacement: path.resolve(__dirname, './packages/agent/src/compaction.ts'),
  },
  { find: '@senars/agent/phases', replacement: path.resolve(__dirname, './packages/agent/src/phases.ts') },
  { find: '@senars/agent/recall', replacement: path.resolve(__dirname, './packages/agent/src/recall.ts') },
  {
    find: '@senars/agent/PolicyEngine',
    replacement: path.resolve(__dirname, './packages/agent/src/PolicyEngine.ts'),
  },
  // Dialogue/impls
  {
    find: '@senars/dialogue/impls/DialogueCapture',
    replacement: path.resolve(__dirname, './packages/dialogue/src/impls/DialogueCapture.ts'),
  },
  {
    find: '@senars/dialogue/impls/retrospect',
    replacement: path.resolve(__dirname, './packages/dialogue/src/impls/retrospect.ts'),
  },
  {
    find: '@senars/dialogue/impls/DialogueTextStore',
    replacement: path.resolve(__dirname, './packages/dialogue/src/impls/DialogueTextStore.ts'),
  },
  {
    find: '@senars/dialogue/types',
    replacement: path.resolve(__dirname, './packages/dialogue/src/types.ts'),
  },
  // Governance
  {
    find: '@senars/governance/pipeline',
    replacement: path.resolve(__dirname, './packages/governance/src/pipeline.ts'),
  },
  // Decision
  {
    find: '@senars/decision/index',
    replacement: path.resolve(__dirname, './packages/decision/src/index.ts'),
  },
  // Errors
  { find: '@senars/errors/index', replacement: path.resolve(__dirname, './packages/errors/src/index.ts') },
  { find: '@senars/errors/error', replacement: path.resolve(__dirname, './packages/errors/src/error.ts') },
  { find: '@senars/errors/senars-error', replacement: path.resolve(__dirname, './packages/errors/src/senars-error.ts') },
  { find: '@senars/util/bag-types', replacement: path.resolve(__dirname, './packages/util/src/bag-types.ts') },
  { find: '@senars/util/registry', replacement: path.resolve(__dirname, './packages/util/src/registry.ts') },
  // Verification
  {
    find: '@senars/verification/record',
    replacement: path.resolve(__dirname, './packages/verification/src/record.ts'),
  },
  {
    find: '@senars/verification/vectors',
    replacement: path.resolve(__dirname, './packages/verification/src/vectors.ts'),
  },
  // Metta
  {
    find: '@senars/metta/engine/egraph',
    replacement: path.resolve(__dirname, './packages/metta/src/engine/egraph.ts'),
  },
  {
    find: '@senars/metta/extensions/persistent-space',
    replacement: path.resolve(__dirname, './packages/metta/src/extensions/persistent-space.ts'),
  },
  // Query
  { find: '@senars/query/index', replacement: path.resolve(__dirname, './packages/query/src/index.ts') },
  // Ports
  {
    find: '@senars/ports/decision',
    replacement: path.resolve(__dirname, './packages/ports/src/decision.ts'),
  },
  // IO/connections
  {
    find: '@senars/io/bridge/MiddlewarePipeline',
    replacement: path.resolve(__dirname, './packages/io/src/bridge/MiddlewarePipeline.ts'),
  },
  {
    find: '@senars/io/connections/ws',
    replacement: path.resolve(__dirname, './packages/io/src/connections/ws.ts'),
  },
  {
    find: '@senars/io/connections/http',
    replacement: path.resolve(__dirname, './packages/io/src/connections/http.ts'),
  },
  {
    find: '@senars/io/connections/cli',
    replacement: path.resolve(__dirname, './packages/io/src/connections/cli.ts'),
  },
  {
    find: '@senars/io/connections/irc',
    replacement: path.resolve(__dirname, './packages/io/src/connections/irc.ts'),
  },
  {
    find: '@senars/io/connections/mcp',
    replacement: path.resolve(__dirname, './packages/io/src/connections/mcp.ts'),
  },
  {
    find: '@senars/io/connections/base',
    replacement: path.resolve(__dirname, './packages/io/src/connections/base.ts'),
  },
  {
    find: '@senars/io/connections/reply-target',
    replacement: path.resolve(__dirname, './packages/io/src/connections/reply-target.ts'),
  },
  // Meta
  {
    find: '@senars/meta/ProofMettaProposer',
    replacement: path.resolve(__dirname, './packages/meta/src/ProofMettaProposer.ts'),
  },
  // Learning
  {
    find: '@senars/learning/domain-learners',
    replacement: path.resolve(__dirname, './packages/learning/src/domain-learners.ts'),
  },
  {
    find: '@senars/learning/schema-induction',
    replacement: path.resolve(__dirname, './packages/learning/src/schema-induction.ts'),
  },
  // Motor
  {
    find: '@senars/motor/ToolRegistry',
    replacement: path.resolve(__dirname, './packages/motor/src/ToolRegistry.ts'),
  },
  // Commands
  {
    find: '@senars/commands/CommandRegistry',
    replacement: path.resolve(__dirname, './packages/commands/src/registry.ts'),
  },
  // State
  {
    find: '@senars/state/boundary',
    replacement: path.resolve(__dirname, './packages/state/src/boundary.ts'),
  },
  { find: '@senars/state/codec', replacement: path.resolve(__dirname, './packages/state/src/codec.ts') },
  // Bag
  { find: '@senars/bag/Bag', replacement: path.resolve(__dirname, './packages/bag/src/Bag.ts') },
  { find: '@senars/bag/PriorityBag', replacement: path.resolve(__dirname, './packages/bag/src/Bag.ts') },
  // Nar-*
  { find: '@senars/nar-presets', replacement: path.resolve(__dirname, './packages/nar/src/nar-presets.ts') },
  { find: '@senars/nar-lm', replacement: path.resolve(__dirname, './packages/nar/src/nar-lm.ts') },
  { find: '@senars/nar/nar/config', replacement: path.resolve(__dirname, './packages/nar/src/config.ts') },
  { find: '@senars/nar-execution', replacement: path.resolve(__dirname, './packages/nar/src/nar-execution.ts') },
  { find: '@senars/nar-lm', replacement: path.resolve(__dirname, './src/nar-lm.ts') },
  { find: '@senars/nar-io', replacement: path.resolve(__dirname, './src/nar-io.ts') },
  { find: '@senars/nar-presets', replacement: path.resolve(__dirname, './src/nar-presets.ts') },
  // Core
  { find: '@senars/core/schemas', replacement: path.resolve(__dirname, './packages/schemas/src/index.ts') },
  {
    find: '@senars/core/lens-schema',
    replacement: path.resolve(__dirname, './packages/protocol/src/lens-schema.ts'),
  },
  {
    find: '@senars/core/protocol',
    replacement: path.resolve(__dirname, './packages/protocol/src/index.ts'),
  },
  { find: '@senars/core/budget', replacement: path.resolve(__dirname, './packages/budget/src/index.ts') },
  // Capability
  {
    find: '@senars/capability/ontology',
    replacement: path.resolve(__dirname, './packages/capability/src/ontology.ts'),
  },
  {
    find: '@senars/capability/space',
    replacement: path.resolve(__dirname, './packages/capability/src/space.ts'),
  },
  {
    find: '@senars/capability/wasi-sandbox',
    replacement: path.resolve(__dirname, './packages/capability/src/wasi-sandbox.ts'),
  },
  // LM providers
  {
    find: '@senars/lm/providers/llamacpp',
    replacement: path.resolve(__dirname, './packages/lm/src/providers/llamacpp.ts'),
  },
  // Types sub-paths
  { find: '@senars/types/llm', replacement: path.resolve(__dirname, './packages/types/src/llm.ts') },
  { find: '@senars/types/truth', replacement: path.resolve(__dirname, './packages/terms/src/truth.ts') },
  { find: '@senars/types/engine', replacement: path.resolve(__dirname, './packages/types/src/engine.ts') },
  {
    find: '@senars/types/lifecycle',
    replacement: path.resolve(__dirname, './packages/types/src/lifecycle.ts'),
  },
  {
    find: '@senars/types/cognitive',
    replacement: path.resolve(__dirname, './packages/types/src/cognitive.ts'),
  },
  { find: '@senars/types/memory', replacement: path.resolve(__dirname, './packages/types/src/memory.ts') },
  { find: '@senars/types/agent', replacement: path.resolve(__dirname, './packages/types/src/agent.ts') },
  {
    find: '@senars/types/capability',
    replacement: path.resolve(__dirname, './packages/types/src/capability.ts'),
  },
  { find: '@senars/types/health', replacement: path.resolve(__dirname, './packages/types/src/health.ts') },
  {
    find: '@senars/types/episodic-memory',
    replacement: path.resolve(__dirname, './packages/types/src/episodic-memory.ts'),
  },
  { find: '@senars/types/tools', replacement: path.resolve(__dirname, './packages/types/src/tools.ts') },
  { find: '@senars/types/events', replacement: path.resolve(__dirname, './packages/types/src/events.ts') },
  { find: '@senars/types/core', replacement: path.resolve(__dirname, './packages/types/src/core.ts') },
  {
    find: '@senars/types/primitives',
    replacement: path.resolve(__dirname, './packages/util/src/primitives.ts'),
  },
  { find: '@senars/types/task', replacement: path.resolve(__dirname, './packages/types/src/task.ts') },
  {
    find: '@senars/types/transport',
    replacement: path.resolve(__dirname, './packages/types/src/transport.ts'),
  },
  { find: '@senars/types/index', replacement: path.resolve(__dirname, './packages/types/src/index.ts') },
  // Config sub-paths
  {
    find: '@senars/config/boundary',
    replacement: path.resolve(__dirname, './packages/config/src/boundary.ts'),
  },
  { find: '@senars/config/env', replacement: path.resolve(__dirname, './packages/config/src/env.ts') },
  {
    find: '@senars/config/defaults',
    replacement: path.resolve(__dirname, './packages/config/src/defaults.ts'),
  },
  { find: '@senars/config/nar', replacement: path.resolve(__dirname, './packages/config/src/nar.ts') },
  {
    find: '@senars/config/parameter-table',
    replacement: path.resolve(__dirname, './packages/config/src/parameter-table.ts'),
  },
  {
    find: '@senars/config/cognitive-parameters',
    replacement: path.resolve(__dirname, './packages/config/src/cognitive-parameters.ts'),
  },
  { find: '@senars/config/paths', replacement: path.resolve(__dirname, './packages/config/src/paths.ts') },
  // Events
  { find: '@senars/events/signal', replacement: path.resolve(__dirname, './packages/events/src/signal.ts') },
  {
    find: '@senars/events/push-queue',
    replacement: path.resolve(__dirname, './packages/events/src/push-queue.ts'),
  },
  { find: '@senars/schemas/task', replacement: path.resolve(__dirname, './packages/schemas/src/task.ts') },
  {
    find: '@senars/schemas/cognitive-events',
    replacement: path.resolve(__dirname, './packages/schemas/src/cognitive-events.ts'),
  },
  {
    find: '@senars/schemas/common',
    replacement: path.resolve(__dirname, './packages/schemas/src/common.ts'),
  },
  {
    find: '@senars/schemas/derivation-records',
    replacement: path.resolve(__dirname, './packages/schemas/src/derivation-records.ts'),
  },
  {
    find: '@senars/schemas/event-base',
    replacement: path.resolve(__dirname, './packages/schemas/src/event-base.ts'),
  },
  {
    find: '@senars/schemas/formalization',
    replacement: path.resolve(__dirname, './packages/schemas/src/formalization.ts'),
  },
  {
    find: '@senars/schemas/gate-io',
    replacement: path.resolve(__dirname, './packages/schemas/src/gate-io.ts'),
  },
  {
    find: '@senars/schemas/governance',
    replacement: path.resolve(__dirname, './packages/schemas/src/governance.ts'),
  },
  {
    find: '@senars/schemas/nar-events',
    replacement: path.resolve(__dirname, './packages/schemas/src/nar-events.ts'),
  },
  {
    find: '@senars/schemas/proposal',
    replacement: path.resolve(__dirname, './packages/schemas/src/proposal.ts'),
  },
  {
    find: '@senars/schemas/proposal-events',
    replacement: path.resolve(__dirname, './packages/schemas/src/proposal-events.ts'),
  },
  {
    find: '@senars/schemas/reasoning-budget',
    replacement: path.resolve(__dirname, './packages/schemas/src/reasoning-budget.ts'),
  },
  {
    find: '@senars/schemas/recalled-events',
    replacement: path.resolve(__dirname, './packages/schemas/src/recalled-events.ts'),
  },
  {
    find: '@senars/schemas/rule-table',
    replacement: path.resolve(__dirname, './packages/schemas/src/rule-table.ts'),
  },
  { find: '@senars/schemas/truth', replacement: path.resolve(__dirname, './packages/schemas/src/truth.ts') },
  { find: '@senars/lm/system-one/decide', replacement: path.resolve(__dirname, './packages/lm/src/system-one/decide.ts') },
  { find: '@senars/lm/system-one/label-sources', replacement: path.resolve(__dirname, './packages/lm/src/system-one/label-sources.ts') },
  { find: '@senars/lm/system-one/types', replacement: path.resolve(__dirname, './packages/lm/src/system-one/types.ts') },
  { find: '@senars/lm/system-one/policy', replacement: path.resolve(__dirname, './packages/lm/src/system-one/policy.ts') },
  { find: '@senars/lm/system-one', replacement: path.resolve(__dirname, './packages/lm/src/system-one') },
  {
    find: '@senars/ui-contract/core',
    replacement: path.resolve(__dirname, './ui-contract/src/core/index.ts'),
  },
  // @senars/nar/* package roots mapping to different packages
  { find: '@senars/nar/terms', replacement: path.resolve(__dirname, './packages/terms/src/index.ts') },
  { find: '@senars/nar/rules', replacement: path.resolve(__dirname, './packages/rules/src/index.ts') },
  {
    find: '@senars/nar/cognitive',
    replacement: path.resolve(__dirname, './packages/cognitive/src/index.ts'),
  },
  { find: '@senars/nar/bag', replacement: path.resolve(__dirname, './packages/bag/src/index.ts') },
  { find: '@senars/nar/rlfp', replacement: path.resolve(__dirname, './packages/rlfp/src/index.ts') },
  { find: '@senars/nar/game', replacement: path.resolve(__dirname, './packages/game/src/index.ts') },
  { find: '@senars/nar/nl', replacement: path.resolve(__dirname, './packages/nl/src/index.ts') },
  { find: '@senars/nar/drives', replacement: path.resolve(__dirname, './packages/drives/src/index.ts') },
  {
    find: '@senars/nar/memory/links',
    replacement: path.resolve(__dirname, './packages/memory/src/links/index.ts'),
  },
  { find: '@senars/nar/tools', replacement: path.resolve(__dirname, './packages/tools/src/index.ts') },
  // Directory index mappings (tsconfig would resolve to .ts file, not /index.ts)
  { find: '@senars/nar/metrics', replacement: path.resolve(__dirname, './packages/metrics/src/index.ts') },
  { find: '@senars/nar/query', replacement: path.resolve(__dirname, './packages/query/src/index.ts') },
  { find: '@senars/nar/reason', replacement: path.resolve(__dirname, './packages/reason/src/index.ts') },
  { find: '@senars/nar/reflex', replacement: path.resolve(__dirname, './packages/reflex/src/index.ts') },
  // Regex patterns for exact matches (prevent wildcard capture)
  { find: /^@senars\/lm$/, replacement: path.resolve(__dirname, './packages/lm/src/index.ts') },
  // Special class/export mappings
  { find: '@senars/bag/PriorityBag', replacement: path.resolve(__dirname, './packages/bag/src/Bag.ts') },
  { find: '@senars/nar-execution', replacement: path.resolve(__dirname, './packages/nar/src/nar-execution.ts') },
  { find: '@senars/strategies/premise/config', replacement: path.resolve(__dirname, './packages/strategies/src/premise/config.ts') },
  { find: '@senars/strategies/premise/prolog-resolution', replacement: path.resolve(__dirname, './packages/strategies/src/premise/prolog-resolution.ts') },
  {
    find: '@senars/strategies/premise',
    replacement: path.resolve(__dirname, './packages/strategies/src/premise/index.ts'),
  },
  {
    find: '@senars/kernel/terms',
    replacement: path.resolve(__dirname, './packages/terms/src/kernel-terms/index.ts'),
  },
  { find: '@senars/core/schemas', replacement: path.resolve(__dirname, './packages/schemas/src/index.ts') },
  {
    find: '@senars/core/lens-schema',
    replacement: path.resolve(__dirname, './packages/protocol/src/lens-schema.ts'),
  },
  {
    find: '@senars/core/protocol',
    replacement: path.resolve(__dirname, './packages/protocol/src/index.ts'),
  },
  { find: '@senars/nar-lm', replacement: path.resolve(__dirname, './src/nar-lm.ts') },
  { find: '@senars/nar-io', replacement: path.resolve(__dirname, './src/nar-io.ts') },
  { find: '@senars/nar-presets', replacement: path.resolve(__dirname, './src/nar-presets.ts') },
  { find: '@senars/nar/lm', replacement: path.resolve(__dirname, './packages/lm/src/index.ts') },
  { find: '@senars/memory/Memory', replacement: path.resolve(__dirname, './packages/memory/src/memory.ts') },
  {
    find: '@senars/agent/createCognitiveThread',
    replacement: path.resolve(__dirname, './packages/agent/src/cognitive-thread.ts'),
  },
  {
    find: '@senars/game/createGridWorldGame',
    replacement: path.resolve(__dirname, './packages/game/src/impls/GridWorldGame.ts'),
  },
  {
    find: '@senars/commands/CommandRegistry',
    replacement: path.resolve(__dirname, './packages/commands/src/registry.ts'),
  },
  {
    find: '@senars/governance/PolicyEngine',
    replacement: path.resolve(__dirname, './packages/governance/src/pipeline.ts'),
  },
  {
    find: '@senars/schemas/cognitive-events/mintCognitiveEvent',
    replacement: path.resolve(__dirname, './packages/schemas/src/cognitive-events.ts'),
  },
  {
    find: '@senars/schemas/cognitive-events/validateCognitiveEvent',
    replacement: path.resolve(__dirname, './packages/schemas/src/cognitive-events.ts'),
  },
  { find: '@senars/core/budget', replacement: path.resolve(__dirname, './packages/budget/src/index.ts') },
  { find: '@senars/memory/links/EmbeddingLayer', replacement: path.resolve(__dirname, './packages/memory/src/links/EmbeddingLayer.ts') },
  {
    find: '@senars/memory/links',
    replacement: path.resolve(__dirname, './packages/memory/src/links/index.ts'),
  },
  {
    find: '@senars/meta/ProofMettaProposer',
    replacement: path.resolve(__dirname, './packages/meta/src/ProofMettaProposer.ts'),
  },
  { find: '@senars/index', replacement: path.resolve(__dirname, './src/index.ts') },
  // Top-level package aliases (tsconfigPaths may not resolve all)
  { find: '@senars/capability/index', replacement: path.resolve(__dirname, './packages/capability/src/index.ts') },
  { find: '@senars/capability', replacement: path.resolve(__dirname, './packages/capability/src/index.ts') },
  { find: '@senars/metta/index', replacement: path.resolve(__dirname, './packages/metta/src/index.ts') },
  { find: '@senars/metta/parser/runtime', replacement: path.resolve(__dirname, './packages/metta/src/parser/runtime.ts') },
  { find: '@senars/metta/runtime/builder', replacement: path.resolve(__dirname, './packages/metta/src/runtime/builder.ts') },
  { find: '@senars/metta/types/ast', replacement: path.resolve(__dirname, './packages/metta/src/types/ast.ts') },
  { find: '@senars/metta', replacement: path.resolve(__dirname, './packages/metta/src/index.ts') },
  { find: '@senars/lm/providers/constants', replacement: path.resolve(__dirname, './packages/lm/src/providers/constants.ts') },
  { find: '@senars/lm/service/LMService', replacement: path.resolve(__dirname, './packages/lm/src/service/LMService.ts') },
  { find: '@senars/lm/context/context-budget', replacement: path.resolve(__dirname, './packages/lm/src/context/context-budget.ts') },
  { find: '@senars/lm/interfaces', replacement: path.resolve(__dirname, './packages/lm/src/interfaces.ts') },
  { find: '@senars/lm/json', replacement: path.resolve(__dirname, './packages/lm/src/json.ts') },
  { find: '@senars/lm', replacement: path.resolve(__dirname, './packages/lm/src/index.ts') },
  { find: '@senars/kernel/admission', replacement: path.resolve(__dirname, './packages/kernel/src/admission.ts') },
  { find: '@senars/kernel/budget-scopes', replacement: path.resolve(__dirname, './packages/kernel/src/budget-scopes.ts') },
  { find: '@senars/kernel/canonical-json', replacement: path.resolve(__dirname, './packages/kernel/src/canonical-json.ts') },
  { find: '@senars/kernel/control-budgets', replacement: path.resolve(__dirname, './packages/kernel/src/control-budgets.ts') },
  { find: '@senars/kernel/cycle-driver', replacement: path.resolve(__dirname, './packages/kernel/src/cycle-driver.ts') },
  { find: '@senars/kernel/ingress', replacement: path.resolve(__dirname, './packages/kernel/src/ingress.ts') },
  { find: '@senars/kernel/measurement', replacement: path.resolve(__dirname, './packages/kernel/src/measurement.ts') },
  { find: '@senars/kernel/pin-store', replacement: path.resolve(__dirname, './packages/kernel/src/pin-store.ts') },
  { find: '@senars/kernel/reputation-keys', replacement: path.resolve(__dirname, './packages/kernel/src/reputation-keys.ts') },
  { find: '@senars/kernel/revision-history', replacement: path.resolve(__dirname, './packages/kernel/src/revision-history.ts') },
  { find: '@senars/kernel/source-reputation', replacement: path.resolve(__dirname, './packages/kernel/src/source-reputation.ts') },
  { find: '@senars/kernel/thread-scope', replacement: path.resolve(__dirname, './packages/kernel/src/thread-scope.ts') },
  { find: '@senars/kernel/trust', replacement: path.resolve(__dirname, './packages/kernel/src/trust.ts') },
  { find: '@senars/kernel/truth-constants', replacement: path.resolve(__dirname, './packages/kernel/src/truth-constants.ts') },
  { find: '@senars/kernel', replacement: path.resolve(__dirname, './packages/kernel/src/index.ts') },
  { find: '@senars/logics', replacement: path.resolve(__dirname, './packages/logics/src/index.ts') },
  { find: '@senars/log/index', replacement: path.resolve(__dirname, './packages/log/src/index.ts') },
  { find: '@senars/log/EventLogAdapter', replacement: path.resolve(__dirname, './packages/log/src/EventLogAdapter.ts') },
  { find: '@senars/log/events', replacement: path.resolve(__dirname, './packages/log/src/events.ts') },
  { find: '@senars/log/replay', replacement: path.resolve(__dirname, './packages/log/src/replay.ts') },
  { find: '@senars/log/topics', replacement: path.resolve(__dirname, './packages/log/src/topics.ts') },
  { find: '@senars/log', replacement: path.resolve(__dirname, './packages/log/src/index.ts') },
  { find: '@senars/verification/interpreter', replacement: path.resolve(__dirname, './packages/verification/src/interpreter.ts') },
  { find: '@senars/verification/laws/entry', replacement: path.resolve(__dirname, './packages/verification/src/laws/entry.ts') },
  { find: '@senars/verification/laws/projection-no-laundering', replacement: path.resolve(__dirname, './packages/verification/src/laws/projection-no-laundering.ts') },
  { find: '@senars/verification/laws/projection-inverse-roundtrip', replacement: path.resolve(__dirname, './packages/verification/src/laws/projection-inverse-roundtrip.ts') },
  {
    find: '@senars/verification',
    replacement: path.resolve(__dirname, './packages/verification/src/index.ts'),
  },
  { find: '@senars/schemas/index', replacement: path.resolve(__dirname, './packages/schemas/src/index.ts') },
  { find: '@senars/schemas', replacement: path.resolve(__dirname, './packages/schemas/src/index.ts') },
  { find: '@senars/agent/ApprovalService', replacement: path.resolve(__dirname, './packages/agent/src/ApprovalService.ts') },
  { find: '@senars/agent/constants', replacement: path.resolve(__dirname, './packages/agent/src/constants.ts') },
  { find: '@senars/agent/ModelRunner', replacement: path.resolve(__dirname, './packages/agent/src/ModelRunner.ts') },
  { find: '@senars/agent/Agent', replacement: path.resolve(__dirname, './packages/agent/src/Agent.ts') },
  { find: '@senars/agent/Lifecycle', replacement: path.resolve(__dirname, './packages/agent/src/Lifecycle.ts') },
  { find: '@senars/agent/Transport', replacement: path.resolve(__dirname, './packages/agent/src/Transport.ts') },
  { find: '@senars/agent/chat', replacement: path.resolve(__dirname, './packages/agent/src/chat.ts') },
  { find: '@senars/agent/profiles', replacement: path.resolve(__dirname, './packages/agent/src/profiles.ts') },
  { find: '@senars/agent', replacement: path.resolve(__dirname, './packages/agent/src/index.ts') },
  { find: '@senars/rl', replacement: path.resolve(__dirname, './packages/rl/src/index.ts') },
  { find: '@senars/strategies/registration', replacement: path.resolve(__dirname, './packages/strategies/src/registration.ts') },
  { find: '@senars/strategies/types', replacement: path.resolve(__dirname, './packages/strategies/src/types.ts') },
  { find: '@senars/strategies/attention/NullAttentionModel', replacement: path.resolve(__dirname, './packages/strategies/src/attention/NullAttentionModel.ts') },
  { find: '@senars/strategies/attention/CompositeAttention', replacement: path.resolve(__dirname, './packages/strategies/src/attention/CompositeAttention.ts') },
  { find: '@senars/strategies/attention', replacement: path.resolve(__dirname, './packages/strategies/src/attention/index.ts') },
  { find: '@senars/strategies/index', replacement: path.resolve(__dirname, './packages/strategies/src/index.ts') },
  { find: '@senars/strategies/lm-selectors/CompositeLMRuleSelector', replacement: path.resolve(__dirname, './packages/strategies/src/lm-selectors/CompositeLMRuleSelector.ts') },
  { find: '@senars/strategies/sampling/CompositeSampling', replacement: path.resolve(__dirname, './packages/strategies/src/sampling/CompositeSampling.ts') },
  { find: '@senars/strategies/sampling/scored', replacement: path.resolve(__dirname, './packages/strategies/src/sampling/scored.ts') },
  { find: '@senars/strategies', replacement: path.resolve(__dirname, './packages/strategies/src/index.ts') },
  { find: '@senars/task/index', replacement: path.resolve(__dirname, './packages/task/src/index.ts') },
  { find: '@senars/task', replacement: path.resolve(__dirname, './packages/task/src/index.ts') },
  { find: '@senars/state/checkpoint', replacement: path.resolve(__dirname, './packages/state/src/checkpoint.ts') },
  { find: '@senars/state/index', replacement: path.resolve(__dirname, './packages/state/src/index.ts') },
  { find: '@senars/state/persisted', replacement: path.resolve(__dirname, './packages/state/src/persisted.ts') },
  { find: '@senars/state', replacement: path.resolve(__dirname, './packages/state/src/index.ts') },
  { find: '@senars/terms/impls/Stamp', replacement: path.resolve(__dirname, './packages/terms/src/impls/Stamp.ts') },
  { find: '@senars/terms/kernel-terms/codec/narsese', replacement: path.resolve(__dirname, './packages/terms/src/kernel-terms/codec/narsese.ts') },
  { find: '@senars/terms/kernel-terms/intern', replacement: path.resolve(__dirname, './packages/terms/src/kernel-terms/intern.ts') },
  { find: '@senars/terms/kernel-terms/term-internal/compound', replacement: path.resolve(__dirname, './packages/terms/src/kernel-terms/term-internal/compound.ts') },
  { find: '@senars/terms/kernel-terms', replacement: path.resolve(__dirname, './packages/terms/src/kernel-terms/index.ts') },
  { find: '@senars/terms/operators.js', replacement: path.resolve(__dirname, './packages/terms/src/operators.ts') },
  { find: '@senars/terms/reduce-task', replacement: path.resolve(__dirname, './packages/terms/src/reduce-task.ts') },
  { find: '@senars/terms/truth', replacement: path.resolve(__dirname, './packages/terms/src/truth.ts') },
  { find: '@senars/terms/truth.js', replacement: path.resolve(__dirname, './packages/terms/src/truth.ts') },
  { find: '@senars/terms/types', replacement: path.resolve(__dirname, './packages/terms/src/types.ts') },
  { find: '@senars/terms', replacement: path.resolve(__dirname, './packages/terms/src/index.ts') },
  { find: '@senars/rules/types', replacement: path.resolve(__dirname, './packages/rules/src/types.ts') },
  { find: '@senars/logics/nal/rules/engine', replacement: path.resolve(__dirname, './packages/logics/src/nal/rules/engine.ts') },
  { find: '@senars/rules/impls/recorder', replacement: path.resolve(__dirname, './packages/rules/src/impls/recorder.ts') },
  { find: '@senars/rules/index', replacement: path.resolve(__dirname, './packages/rules/src/index.ts') },
  { find: '@senars/rules', replacement: path.resolve(__dirname, './packages/rules/src/index.ts') },
  { find: '@senars/learning/aikr-processor', replacement: path.resolve(__dirname, './packages/learning/src/aikr-processor.ts') },
  { find: '@senars/learning/index', replacement: path.resolve(__dirname, './packages/learning/src/index.ts') },
  { find: '@senars/learning', replacement: path.resolve(__dirname, './packages/learning/src/index.ts') },
  { find: '@senars/focus/GameFocus.js', replacement: path.resolve(__dirname, './packages/focus/src/GameFocus.ts') },
  { find: '@senars/focus/index', replacement: path.resolve(__dirname, './packages/focus/src/index.ts') },
  { find: '@senars/focus', replacement: path.resolve(__dirname, './packages/focus/src/index.ts') },
  { find: '@senars/cognitive/impls/conflict-utils', replacement: path.resolve(__dirname, './packages/cognitive/src/impls/conflict-utils.ts') },
  { find: '@senars/codec/Codec', replacement: path.resolve(__dirname, './packages/codec/src/Codec.ts') },
  { find: '@senars/codec', replacement: path.resolve(__dirname, './packages/codec/src/index.ts') },
  { find: '@senars/cognitive/impls/SelfAnalyzerService', replacement: path.resolve(__dirname, './packages/cognitive/src/impls/SelfAnalyzerService.ts') },
  { find: '@senars/cognitive/types', replacement: path.resolve(__dirname, './packages/cognitive/src/types.ts') },
  { find: '@senars/logic/verdict', replacement: path.resolve(__dirname, './packages/logic/src/verdict.ts') },
  { find: '@senars/logic/commands', replacement: path.resolve(__dirname, './packages/logic/src/commands.ts') },
  { find: '@senars/logic/parse', replacement: path.resolve(__dirname, './packages/logic/src/parse.ts') },
  { find: '@senars/logic', replacement: path.resolve(__dirname, './packages/logic/src/index.ts') },
  { find: '@senars/cognitive/impls/CognitiveController', replacement: path.resolve(__dirname, './packages/cognitive/src/impls/CognitiveController.ts') },
  { find: '@senars/cognitive', replacement: path.resolve(__dirname, './packages/cognitive/src/index.ts') },
  { find: '@senars/autonomy/config', replacement: path.resolve(__dirname, './packages/autonomy/src/config.ts') },
  { find: '@senars/autonomy/index', replacement: path.resolve(__dirname, './packages/autonomy/src/index.ts') },
  { find: '@senars/autonomy', replacement: path.resolve(__dirname, './packages/autonomy/src/index.ts') },
  { find: '@senars/drives/impls/DriveManager', replacement: path.resolve(__dirname, './packages/drives/src/impls/DriveManager.ts') },
  { find: '@senars/drives/index', replacement: path.resolve(__dirname, './packages/drives/src/index.ts') },
  { find: '@senars/drives/meta-goals', replacement: path.resolve(__dirname, './packages/drives/src/meta-goals.ts') },
  { find: '@senars/drives/types', replacement: path.resolve(__dirname, './packages/drives/src/types.ts') },
  { find: '@senars/drives', replacement: path.resolve(__dirname, './packages/drives/src/index.ts') },
  { find: '@senars/nl/narsese-intent', replacement: path.resolve(__dirname, './packages/nl/src/narsese-intent.ts') },
  { find: '@senars/nl/normalize', replacement: path.resolve(__dirname, './packages/nl/src/normalize.ts') },
  { find: '@senars/nl/explanation', replacement: path.resolve(__dirname, './packages/nl/src/explanation.ts') },
  { find: '@senars/nl/formalizer', replacement: path.resolve(__dirname, './packages/nl/src/formalizer.ts') },
  { find: '@senars/nl/index', replacement: path.resolve(__dirname, './packages/nl/src/index.ts') },
  { find: '@senars/nl', replacement: path.resolve(__dirname, './packages/nl/src/index.ts') },
  { find: '@senars/self/ReasoningAboutReasoning', replacement: path.resolve(__dirname, './packages/self/src/ReasoningAboutReasoning.ts') },
  { find: '@senars/self/SelfOptimizer', replacement: path.resolve(__dirname, './packages/self/src/SelfOptimizer.ts') },
  { find: '@senars/self/host', replacement: path.resolve(__dirname, './packages/self/src/host.ts') },
  { find: '@senars/self/index', replacement: path.resolve(__dirname, './packages/self/src/index.ts') },
  { find: '@senars/self', replacement: path.resolve(__dirname, './packages/self/src/index.ts') },
  { find: '@senars/imagination/types', replacement: path.resolve(__dirname, './packages/imagination/src/types.ts') },
  { find: '@senars/imagination/index', replacement: path.resolve(__dirname, './packages/imagination/src/index.ts') },
  {
    find: '@senars/imagination',
    replacement: path.resolve(__dirname, './packages/imagination/src/index.ts'),
  },
  { find: '@senars/governance/gates/GateRegistry', replacement: path.resolve(__dirname, './packages/governance/src/gates/GateRegistry.ts') },
  { find: '@senars/governance/gates/KernelActionGate', replacement: path.resolve(__dirname, './packages/governance/src/gates/KernelActionGate.ts') },
  { find: '@senars/governance/gates/KernelBudgetGate', replacement: path.resolve(__dirname, './packages/governance/src/gates/KernelBudgetGate.ts') },
  { find: '@senars/governance/gates/KernelPerceptionGate', replacement: path.resolve(__dirname, './packages/governance/src/gates/KernelPerceptionGate.ts') },
  { find: '@senars/governance/gates/KernelRewardGate', replacement: path.resolve(__dirname, './packages/governance/src/gates/KernelRewardGate.ts') },
  { find: '@senars/governance/gates/gate-base', replacement: path.resolve(__dirname, './packages/governance/src/gates/gate-base.ts') },
  { find: '@senars/governance/gates/interfaces', replacement: path.resolve(__dirname, './packages/governance/src/gates/interfaces.ts') },
  { find: '@senars/governance/gates', replacement: path.resolve(__dirname, './packages/governance/src/gates/index.ts') },
  { find: '@senars/governance/index', replacement: path.resolve(__dirname, './packages/governance/src/index.ts') },
  { find: '@senars/governance/kernel-runner', replacement: path.resolve(__dirname, './packages/governance/src/kernel-runner.ts') },
  { find: '@senars/governance/mutation-classes', replacement: path.resolve(__dirname, './packages/governance/src/mutation-classes.ts') },
  { find: '@senars/governance/proposal-router-port', replacement: path.resolve(__dirname, './packages/governance/src/proposal-router-port.ts') },
  { find: '@senars/governance/risk-verdict', replacement: path.resolve(__dirname, './packages/governance/src/risk-verdict.ts') },
  { find: '@senars/governance', replacement: path.resolve(__dirname, './packages/governance/src/index.ts') },
  { find: '@senars/ports/index', replacement: path.resolve(__dirname, './packages/ports/src/index.ts') },
  { find: '@senars/ports', replacement: path.resolve(__dirname, './packages/ports/src/index.ts') },
  { find: '@senars/resources/index', replacement: path.resolve(__dirname, './packages/resources/src/index.ts') },
  { find: '@senars/resources', replacement: path.resolve(__dirname, './packages/resources/src/index.ts') },
  {
    find: '@senars/cooperation',
    replacement: path.resolve(__dirname, './packages/cooperation/src/index.ts'),
  },
  { find: '@senars/reason/inference-utils', replacement: path.resolve(__dirname, './packages/reason/src/inference-utils.ts') },
  { find: '@senars/reason/strategy-algebra', replacement: path.resolve(__dirname, './packages/reason/src/strategy-algebra.ts') },
  { find: '@senars/reason/counterfactual', replacement: path.resolve(__dirname, './packages/reason/src/counterfactual.ts') },
  { find: '@senars/reason', replacement: path.resolve(__dirname, './packages/reason/src/index.ts') },
  { find: '@senars/decision/call-sites', replacement: path.resolve(__dirname, './packages/decision/src/call-sites.ts') },
  { find: '@senars/decision/provisional-stamp', replacement: path.resolve(__dirname, './packages/decision/src/provisional-stamp.ts') },
  { find: '@senars/decision/types', replacement: path.resolve(__dirname, './packages/decision/src/types.ts') },
  { find: '@senars/decision', replacement: path.resolve(__dirname, './packages/decision/src/index.ts') },
  { find: '@senars/loop/contract', replacement: path.resolve(__dirname, './packages/loop/src/contract.ts') },
  { find: '@senars/loop/contracts/consumers', replacement: path.resolve(__dirname, './packages/loop/src/contracts/consumers.ts') },
  { find: '@senars/loop/contracts/iteration-schemas', replacement: path.resolve(__dirname, './packages/loop/src/contracts/iteration-schemas.ts') },
  { find: '@senars/loop/contracts/producers', replacement: path.resolve(__dirname, './packages/loop/src/contracts/producers.ts') },
  { find: '@senars/loop/contracts/schemas', replacement: path.resolve(__dirname, './packages/loop/src/contracts/schemas.ts') },
  { find: '@senars/loop/index', replacement: path.resolve(__dirname, './packages/loop/src/index.ts') },
  { find: '@senars/loop/log-adapter', replacement: path.resolve(__dirname, './packages/loop/src/log-adapter.ts') },
  { find: '@senars/loop/types', replacement: path.resolve(__dirname, './packages/loop/src/types.ts') },
  { find: '@senars/loop', replacement: path.resolve(__dirname, './packages/loop/src/index.ts') },
  { find: '@senars/tools/index', replacement: path.resolve(__dirname, './packages/tools/src/index.ts') },
  { find: '@senars/tools/adapters/index', replacement: path.resolve(__dirname, './packages/tools/src/adapters/index.ts') },
  { find: '@senars/tools/adapters/scenario-gen', replacement: path.resolve(__dirname, './packages/tools/src/adapters/scenario-gen.ts') },
  { find: '@senars/tools/adapters/self-tools', replacement: path.resolve(__dirname, './packages/tools/src/adapters/self-tools.ts') },
  { find: '@senars/tools/adapters', replacement: path.resolve(__dirname, './packages/tools/src/adapters/index.ts') },
  { find: '@senars/tools/impls/ToolManager', replacement: path.resolve(__dirname, './packages/tools/src/impls/ToolManager.ts') },
  { find: '@senars/tools/impls/decorator', replacement: path.resolve(__dirname, './packages/tools/src/impls/decorator.ts') },
  { find: '@senars/tools/types', replacement: path.resolve(__dirname, './packages/tools/src/types.ts') },
  { find: '@senars/tools', replacement: path.resolve(__dirname, './packages/tools/src/index.ts') },
  { find: '@senars/faculties/engine', replacement: path.resolve(__dirname, './packages/faculties/src/engine.ts') },
  { find: '@senars/faculties/index', replacement: path.resolve(__dirname, './packages/faculties/src/index.ts') },
  { find: '@senars/faculties/judgment/calibration', replacement: path.resolve(__dirname, './packages/faculties/src/judgment/calibration.ts') },
  { find: '@senars/faculties/judgment/cascade', replacement: path.resolve(__dirname, './packages/faculties/src/judgment/cascade.ts') },
  { find: '@senars/faculties/judgment/judge', replacement: path.resolve(__dirname, './packages/faculties/src/judgment/judge.ts') },
  { find: '@senars/faculties/judgment/telemetry', replacement: path.resolve(__dirname, './packages/faculties/src/judgment/telemetry.ts') },
  { find: '@senars/faculties/manifest', replacement: path.resolve(__dirname, './packages/faculties/src/manifest.ts') },
  { find: '@senars/faculties/specs', replacement: path.resolve(__dirname, './packages/faculties/src/specs.ts') },
  { find: '@senars/faculties', replacement: path.resolve(__dirname, './packages/faculties/src/index.ts') },
  { find: '@senars/facade/index', replacement: path.resolve(__dirname, './packages/facade/src/index.ts') },
  { find: '@senars/facade/lens-registry', replacement: path.resolve(__dirname, './packages/facade/src/lens-registry.ts') },
  { find: '@senars/facade/optional-subsystems', replacement: path.resolve(__dirname, './packages/facade/src/optional-subsystems.ts') },
  { find: '@senars/facade/system-one', replacement: path.resolve(__dirname, './packages/facade/src/system-one.ts') },
  { find: '@senars/facade/games', replacement: path.resolve(__dirname, './packages/facade/src/games.ts') },
  { find: '@senars/facade/runtime-instance', replacement: path.resolve(__dirname, './packages/facade/src/runtime-instance.ts') },
  { find: '@senars/facade', replacement: path.resolve(__dirname, './packages/facade/src/index.ts') },
  { find: '@senars/stream/index', replacement: path.resolve(__dirname, './packages/stream/src/index.ts') },
  { find: '@senars/stream/reasoner', replacement: path.resolve(__dirname, './packages/stream/src/reasoner.ts') },
  { find: '@senars/stream', replacement: path.resolve(__dirname, './packages/stream/src/index.ts') },
  { find: '@senars/reflex/EpsilonGreedyReflex.js', replacement: path.resolve(__dirname, './packages/reflex/src/EpsilonGreedyReflex.ts') },
  { find: '@senars/reflex/Reflex', replacement: path.resolve(__dirname, './packages/reflex/src/Reflex.ts') },
  { find: '@senars/reflex/Reflex.js', replacement: path.resolve(__dirname, './packages/reflex/src/Reflex.ts') },
  { find: '@senars/reflex/adapters.js', replacement: path.resolve(__dirname, './packages/reflex/src/adapters.ts') },
  { find: '@senars/reflex/algebra-vote', replacement: path.resolve(__dirname, './packages/reflex/src/algebra-vote.ts') },
  { find: '@senars/reflex/negotiation-types', replacement: path.resolve(__dirname, './packages/reflex/src/negotiation-types.ts') },
  { find: '@senars/reflex', replacement: path.resolve(__dirname, './packages/reflex/src/index.ts') },
  { find: '@senars/health/index', replacement: path.resolve(__dirname, './packages/health/src/index.ts') },
  { find: '@senars/health', replacement: path.resolve(__dirname, './packages/health/src/index.ts') },
  { find: '@senars/otel/index', replacement: path.resolve(__dirname, './packages/otel/src/index.ts') },
  { find: '@senars/otel/index.js', replacement: path.resolve(__dirname, './packages/otel/src/index.ts') },
  { find: '@senars/otel', replacement: path.resolve(__dirname, './packages/otel/src/index.ts') },
  { find: '@senars/query/api', replacement: path.resolve(__dirname, './packages/query/src/api.ts') },
  { find: '@senars/query/derivation', replacement: path.resolve(__dirname, './packages/query/src/derivation.ts') },
  { find: '@senars/query/memory-query', replacement: path.resolve(__dirname, './packages/query/src/memory-query.ts') },
  { find: '@senars/query', replacement: path.resolve(__dirname, './packages/query/src/index.ts') },
  { find: '@senars/proposal/cycle-trace', replacement: path.resolve(__dirname, './packages/proposal/src/cycle-trace.ts') },
  { find: '@senars/proposal/lifecycle', replacement: path.resolve(__dirname, './packages/proposal/src/lifecycle.ts') },
  { find: '@senars/proposal/lm-rule-producer', replacement: path.resolve(__dirname, './packages/proposal/src/lm-rule-producer.ts') },
  { find: '@senars/proposal/replay', replacement: path.resolve(__dirname, './packages/proposal/src/replay.ts') },
  { find: '@senars/proposal/stages', replacement: path.resolve(__dirname, './packages/proposal/src/stages.ts') },
  { find: '@senars/proposal/index', replacement: path.resolve(__dirname, './packages/proposal/src/index.ts') },
  { find: '@senars/proposal/policy-dsl', replacement: path.resolve(__dirname, './packages/proposal/src/policy-dsl.ts') },
  { find: '@senars/proposal', replacement: path.resolve(__dirname, './packages/proposal/src/index.ts') },
  { find: '@senars/rlfp/PreferenceCollector', replacement: path.resolve(__dirname, './packages/rlfp/src/PreferenceCollector.ts') },
  { find: '@senars/rlfp/RLFPLearner', replacement: path.resolve(__dirname, './packages/rlfp/src/RLFPLearner.ts') },
  { find: '@senars/rlfp/ReasoningTrajectoryLogger', replacement: path.resolve(__dirname, './packages/rlfp/src/ReasoningTrajectoryLogger.ts') },
  { find: '@senars/rlfp', replacement: path.resolve(__dirname, './packages/rlfp/src/index.ts') },
  { find: '@senars/eval/arcade-trace.js', replacement: path.resolve(__dirname, './packages/eval/src/arcade-trace.ts') },
  { find: '@senars/eval/brier-harness.js', replacement: path.resolve(__dirname, './packages/eval/src/brier-harness.ts') },
  { find: '@senars/eval/index', replacement: path.resolve(__dirname, './packages/eval/src/index.ts') },
  { find: '@senars/eval/session-state.js', replacement: path.resolve(__dirname, './packages/eval/src/session-state.ts') },
  { find: '@senars/eval', replacement: path.resolve(__dirname, './packages/eval/src/index.ts') },
  { find: '@senars/plugins', replacement: path.resolve(__dirname, './packages/plugins/src/index.ts') },
  { find: '@senars/genome/index', replacement: path.resolve(__dirname, './packages/genome/src/index.ts') },
  { find: '@senars/profiles/index', replacement: path.resolve(__dirname, './packages/profiles/src/index.ts') },
  { find: '@senars/rl/baselines', replacement: path.resolve(__dirname, './packages/rl/src/baselines/index.ts') },
  { find: '@senars/game/Game', replacement: path.resolve(__dirname, './packages/game/src/Game.ts') },
  { find: '@senars/game/impls/ArithmeticGame', replacement: path.resolve(__dirname, './packages/game/src/impls/ArithmeticGame.ts') },
  { find: '@senars/game/impls/CatchGame', replacement: path.resolve(__dirname, './packages/game/src/impls/CatchGame.ts') },
  { find: '@senars/game/impls/ConversationGame', replacement: path.resolve(__dirname, './packages/game/src/impls/ConversationGame.ts') },
  { find: '@senars/game/impls/Game2048', replacement: path.resolve(__dirname, './packages/game/src/impls/Game2048.ts') },
  { find: '@senars/game/impls/RPSGame', replacement: path.resolve(__dirname, './packages/game/src/impls/RPSGame.ts') },
  { find: '@senars/game/impls/SnakeGame', replacement: path.resolve(__dirname, './packages/game/src/impls/SnakeGame.ts') },
  { find: '@senars/game/impls/TetrisGame', replacement: path.resolve(__dirname, './packages/game/src/impls/TetrisGame.ts') },
  { find: '@senars/game/impls/TicTacToe', replacement: path.resolve(__dirname, './packages/game/src/impls/TicTacToe.ts') },
  { find: '@senars/game', replacement: path.resolve(__dirname, './packages/game/src/index.ts') },
  { find: '@senars/metrics/index', replacement: path.resolve(__dirname, './packages/metrics/src/index.ts') },
  { find: '@senars/metrics', replacement: path.resolve(__dirname, './packages/metrics/src/index.ts') },
  {
    find: '@senars/metrics/prometheus',
    replacement: path.resolve(__dirname, './packages/metrics/src/prometheus.ts'),
  },
  { find: '@senars/bin/lib/mcp', replacement: path.resolve(__dirname, './packages/bin/src/lib/mcp/index.ts') },
  { find: '@senars/bin', replacement: path.resolve(__dirname, './packages/bin/src') },
  { find: '@senars/bin/lib', replacement: path.resolve(__dirname, './packages/bin/src/lib') },
  {
    find: '@senars/bin/lib/diagnostics',
    replacement: path.resolve(__dirname, './packages/bin/src/lib/diagnostics.ts'),
  },
  { find: '@senars/budget/budget-resources', replacement: path.resolve(__dirname, './packages/budget/src/budget-resources.ts') },
  { find: '@senars/budget/budget', replacement: path.resolve(__dirname, './packages/budget/src/budget.ts') },
  { find: '@senars/budget/budget-events', replacement: path.resolve(__dirname, './packages/budget/src/budget-events.ts') },
  { find: '@senars/budget/budget-otel', replacement: path.resolve(__dirname, './packages/budget/src/budget-otel.ts') },
  { find: '@senars/budget/index', replacement: path.resolve(__dirname, './packages/budget/src/index.ts') },
  { find: '@senars/budget', replacement: path.resolve(__dirname, './packages/budget/src/index.ts') },
  { find: '@senars/trace', replacement: path.resolve(__dirname, './packages/trace/src/index.ts') },
  { find: '@senars/telemetry/index', replacement: path.resolve(__dirname, './packages/telemetry/src/index.ts') },
  { find: '@senars/telemetry', replacement: path.resolve(__dirname, './packages/telemetry/src/index.ts') },
  { find: '@senars/dialogue/index', replacement: path.resolve(__dirname, './packages/dialogue/src/index.ts') },
  { find: '@senars/dialogue', replacement: path.resolve(__dirname, './packages/dialogue/src/index.ts') },
  { find: '@senars/io/auth', replacement: path.resolve(__dirname, './packages/io/src/auth.ts') },
  { find: '@senars/io/commands/auth', replacement: path.resolve(__dirname, './packages/io/src/commands/auth.ts') },
  { find: '@senars/io/commands/connection', replacement: path.resolve(__dirname, './packages/io/src/commands/connection.ts') },
  { find: '@senars/io/commands/remote', replacement: path.resolve(__dirname, './packages/io/src/commands/remote.ts') },
  { find: '@senars/io/connection-manager', replacement: path.resolve(__dirname, './packages/io/src/connection-manager.ts') },
  { find: '@senars/io/index', replacement: path.resolve(__dirname, './packages/io/src/index.ts') },
  { find: '@senars/io/types', replacement: path.resolve(__dirname, './packages/io/src/types.ts') },
  { find: '@senars/io', replacement: path.resolve(__dirname, './packages/io/src/index.ts') },
  { find: '@senars/events/event-bus', replacement: path.resolve(__dirname, './packages/events/src/event-bus.ts') },
  { find: '@senars/events/push-queue', replacement: path.resolve(__dirname, './packages/events/src/push-queue.ts') },
  { find: '@senars/events/signal', replacement: path.resolve(__dirname, './packages/events/src/signal.ts') },
  { find: '@senars/events/bridge', replacement: path.resolve(__dirname, './packages/events/src/bridge.ts') },
  { find: '@senars/events/types', replacement: path.resolve(__dirname, './packages/events/src/types.ts') },
  { find: '@senars/events/index', replacement: path.resolve(__dirname, './packages/events/src/index.ts') },
  { find: '@senars/events', replacement: path.resolve(__dirname, './packages/events/src/index.ts') },
  { find: '@senars/errors/engine', replacement: path.resolve(__dirname, './packages/errors/src/engine.ts') },
  { find: '@senars/errors/nar-errors', replacement: path.resolve(__dirname, './packages/errors/src/nar-errors.ts') },
  { find: '@senars/errors/policy', replacement: path.resolve(__dirname, './packages/errors/src/policy.ts') },
  { find: '@senars/errors/tool', replacement: path.resolve(__dirname, './packages/errors/src/tool.ts') },
  { find: '@senars/errors/transport', replacement: path.resolve(__dirname, './packages/errors/src/transport.ts') },
  { find: '@senars/errors', replacement: path.resolve(__dirname, './packages/errors/src/index.ts') },
  { find: '@senars/commands/registry', replacement: path.resolve(__dirname, './packages/commands/src/registry.ts') },
  { find: '@senars/commands/self', replacement: path.resolve(__dirname, './packages/commands/src/self.ts') },
  { find: '@senars/commands/types', replacement: path.resolve(__dirname, './packages/commands/src/types.ts') },
  { find: '@senars/commands', replacement: path.resolve(__dirname, './packages/commands/src/index.ts') },
  { find: '@senars/feedback/ToolFeedbackObserver', replacement: path.resolve(__dirname, './packages/feedback/src/ToolFeedbackObserver.ts') },
  { find: '@senars/feedback', replacement: path.resolve(__dirname, './packages/feedback/src/index.ts') },
  { find: '@senars/bag/registration', replacement: path.resolve(__dirname, './packages/bag/src/registration.ts') },
  { find: '@senars/bag/index', replacement: path.resolve(__dirname, './packages/bag/src/index.ts') },
  { find: '@senars/constants', replacement: path.resolve(__dirname, './packages/util/src/constants.ts') },
  { find: '@senars/codec/Codec', replacement: path.resolve(__dirname, './packages/codec/src/Codec.ts') },
  { find: '@senars/bag', replacement: path.resolve(__dirname, './packages/bag/src/index.ts') },
  { find: '@senars/config/digest', replacement: path.resolve(__dirname, './packages/config/src/digest.ts') },
  { find: '@senars/config/bound-table', replacement: path.resolve(__dirname, './packages/config/src/bound-table.ts') },
  { find: '@senars/config/dialogue', replacement: path.resolve(__dirname, './packages/config/src/dialogue.ts') },
  { find: '@senars/config/parameter-ledger', replacement: path.resolve(__dirname, './packages/config/src/parameter-ledger.ts') },
  { find: '@senars/config/system-one', replacement: path.resolve(__dirname, './packages/config/src/system-one.ts') },
  { find: '@senars/config/validation', replacement: path.resolve(__dirname, './packages/config/src/validation.ts') },
  { find: '@senars/config/index', replacement: path.resolve(__dirname, './packages/config/src/index.ts') },
  { find: '@senars/config', replacement: path.resolve(__dirname, './packages/config/src/index.ts') },
  { find: '@senars/types/index', replacement: path.resolve(__dirname, './packages/types/src/index.ts') },
  { find: '@senars/types', replacement: path.resolve(__dirname, './packages/types/src/index.ts') },
  { find: '@senars/memory/MemoryService', replacement: path.resolve(__dirname, './packages/memory/src/MemoryService.ts') },
  { find: '@senars/memory/config', replacement: path.resolve(__dirname, './packages/memory/src/config.ts') },
  { find: '@senars/memory/episode-consolidator', replacement: path.resolve(__dirname, './packages/memory/src/episode-consolidator.ts') },
  { find: '@senars/memory/episodic', replacement: path.resolve(__dirname, './packages/memory/src/episodic.ts') },
  { find: '@senars/memory/in-memory-session-manager', replacement: path.resolve(__dirname, './packages/memory/src/in-memory-session-manager.ts') },
  { find: '@senars/memory/view', replacement: path.resolve(__dirname, './packages/memory/src/view.ts') },
  { find: '@senars/memory/types', replacement: path.resolve(__dirname, './packages/memory/src/types.ts') },
  { find: '@senars/memory/pressure', replacement: path.resolve(__dirname, './packages/memory/src/pressure/index.ts') },
  { find: '@senars/memory/ports/index', replacement: path.resolve(__dirname, './packages/memory/src/ports/index.ts') },
  { find: '@senars/memory/ports', replacement: path.resolve(__dirname, './packages/memory/src/ports/index.ts') },
  { find: '@senars/memory', replacement: path.resolve(__dirname, './packages/memory/src/index.ts') },
  { find: '@senars/engine/Engine', replacement: path.resolve(__dirname, './packages/engine/src/Engine.ts') },
  { find: '@senars/engine/sweep', replacement: path.resolve(__dirname, './packages/engine/src/sweep.ts') },
  { find: '@senars/engine/NAREngine', replacement: path.resolve(__dirname, './packages/engine/src/NAREngine.ts') },
  { find: '@senars/engine/index', replacement: path.resolve(__dirname, './packages/engine/src/index.ts') },
  { find: '@senars/engine', replacement: path.resolve(__dirname, './packages/engine/src/index.ts') },
  { find: '@senars/cortex/LLMCortex', replacement: path.resolve(__dirname, './packages/cortex/src/LLMCortex.ts') },
  { find: '@senars/cortex', replacement: path.resolve(__dirname, './packages/cortex/src/index.ts') },
  { find: '@senars/motor/builtin-tools', replacement: path.resolve(__dirname, './packages/motor/src/builtin-tools.ts') },
  { find: '@senars/motor/toToolSet', replacement: path.resolve(__dirname, './packages/motor/src/toToolSet.ts') },
  { find: '@senars/motor/workspace', replacement: path.resolve(__dirname, './packages/motor/src/workspace.ts') },
  { find: '@senars/motor', replacement: path.resolve(__dirname, './packages/motor/src/index.ts') },
  { find: '@senars/protocol/index', replacement: path.resolve(__dirname, './packages/protocol/src/index.ts') },
  { find: '@senars/protocol/lens-schema', replacement: path.resolve(__dirname, './packages/protocol/src/lens-schema.ts') },
  { find: '@senars/protocol/unions', replacement: path.resolve(__dirname, './packages/protocol/src/unions.ts') },
  { find: '@senars/protocol', replacement: path.resolve(__dirname, './packages/protocol/src/index.ts') },
  { find: '@senars/bridge', replacement: path.resolve(__dirname, './packages/bridge/src/index.ts') },
  { find: '@senars/admit/dsl', replacement: path.resolve(__dirname, './packages/admit/src/dsl.ts') },
  { find: '@senars/admit/sandbox', replacement: path.resolve(__dirname, './packages/admit/src/sandbox.ts') },
  { find: '@senars/admit/autonomy-dial', replacement: path.resolve(__dirname, './packages/admit/src/autonomy-dial.ts') },
  { find: '@senars/admit/book', replacement: path.resolve(__dirname, './packages/admit/src/book.ts') },
  { find: '@senars/admit/credit-pipeline', replacement: path.resolve(__dirname, './packages/admit/src/credit-pipeline.ts') },
  { find: '@senars/admit/curriculum', replacement: path.resolve(__dirname, './packages/admit/src/curriculum.ts') },
  { find: '@senars/admit/overlays', replacement: path.resolve(__dirname, './packages/admit/src/overlays.ts') },
  { find: '@senars/admit/projections', replacement: path.resolve(__dirname, './packages/admit/src/projections.ts') },
  { find: '@senars/admit/repertoire', replacement: path.resolve(__dirname, './packages/admit/src/repertoire.ts') },
  { find: '@senars/admit/sbook', replacement: path.resolve(__dirname, './packages/admit/src/sbook.ts') },
  { find: '@senars/admit/standing', replacement: path.resolve(__dirname, './packages/admit/src/standing.ts') },
  { find: '@senars/admit', replacement: path.resolve(__dirname, './packages/admit/src/index.ts') },
  { find: '@senars/worlds/index', replacement: path.resolve(__dirname, './packages/worlds/src/index.ts') },
  { find: '@senars/worlds/scorecard', replacement: path.resolve(__dirname, './packages/worlds/src/scorecard.ts') },
  { find: '@senars/worlds', replacement: path.resolve(__dirname, './packages/worlds/src/index.ts') },
  { find: '@senars/mining/schema-mining', replacement: path.resolve(__dirname, './packages/mining/src/schema-mining.ts') },
  { find: '@senars/mining/schemas', replacement: path.resolve(__dirname, './packages/mining/src/schemas.ts') },
  { find: '@senars/mining', replacement: path.resolve(__dirname, './packages/mining/src/index.ts') },
  { find: '@senars/surface/mcp/generated-server', replacement: path.resolve(__dirname, './packages/surface/src/mcp/generated-server.ts') },
  { find: '@senars/surface', replacement: path.resolve(__dirname, './packages/surface/src/index.ts') },
  { find: '@senars/cli/conversation-game', replacement: path.resolve(__dirname, './packages/cli/src/conversation-game.ts') },
  { find: '@senars/cli/systemone-format', replacement: path.resolve(__dirname, './packages/cli/src/systemone-format.ts') },
  { find: '@senars/cli', replacement: path.resolve(__dirname, './packages/cli/src/index.ts') },
  { find: '@senars/deck', replacement: path.resolve(__dirname, './src/deck/index.ts') },
  { find: '@senars/ui-shell', replacement: path.resolve(__dirname, './ui-shell/src/index.ts') },
  { find: '@senars/economy/index', replacement: path.resolve(__dirname, './packages/economy/src/index.ts') },
  { find: '@senars/economy/learning/successor-generation', replacement: path.resolve(__dirname, './packages/economy/src/learning/successor-generation.ts') },
  { find: '@senars/economy/learning/successor-proposals', replacement: path.resolve(__dirname, './packages/economy/src/learning/successor-proposals.ts') },
  { find: '@senars/economy/types', replacement: path.resolve(__dirname, './packages/economy/src/types.ts') },
  { find: '@senars/economy', replacement: path.resolve(__dirname, './packages/economy/src/index.ts') },
  { find: '@senars/oracles/pins', replacement: path.resolve(__dirname, './packages/oracles/src/pins.ts') },
  { find: '@senars/oracles/oracle', replacement: path.resolve(__dirname, './packages/oracles/src/oracle.ts') },
  { find: '@senars/oracles/pins', replacement: path.resolve(__dirname, './packages/oracles/src/pins.ts') },
  { find: '@senars/oracles/lm', replacement: path.resolve(__dirname, './packages/oracles/src/lm.ts') },
  { find: '@senars/oracles/engines/metta', replacement: path.resolve(__dirname, './packages/oracles/src/engines/metta.ts') },
  { find: '@senars/oracles', replacement: path.resolve(__dirname, './packages/oracles/src/index.ts') },
  { find: '@senars/generated/schemas', replacement: path.resolve(__dirname, './packages/generated/src/schemas.ts') },
  { find: '@senars/generated/index', replacement: path.resolve(__dirname, './packages/generated/src/index.ts') },
  { find: '@senars/generated', replacement: path.resolve(__dirname, './packages/generated/src/index.ts') },
  { find: '@senars/metta-runtime', replacement: path.resolve(__dirname, './packages/metta/src/index.ts') },
  { find: '@senars/transport', replacement: path.resolve(__dirname, './packages/io/src/index.ts') },
  { find: '@senars/utils', replacement: path.resolve(__dirname, './packages/util/src/index.ts') },
  { find: '@senars/nar/nar/core', replacement: path.resolve(__dirname, './packages/nar/src/core.ts') },
  { find: '@senars/nar/config', replacement: path.resolve(__dirname, './packages/nar/src/config.ts') },
  { find: '@senars/nar/core', replacement: path.resolve(__dirname, './packages/nar/src/core.ts') },
  { find: '@senars/system-one-wiring', replacement: path.resolve(__dirname, './packages/nar/src/system-one-wiring.ts') },
  { find: '@senars/nar', replacement: path.resolve(__dirname, './src/index.ts') },
  { find: '@senars/core', replacement: path.resolve(__dirname, './src/index.ts') },
  // UI contract/shell exact matches (prevent wildcard capture)
  {
    find: /^@senars\/ui-contract\/framework$/,
    replacement: path.resolve(__dirname, './ui-contract/src/framework/index.ts'),
  },
  {
    find: /^@senars\/ui-contract\/modulation$/,
    replacement: path.resolve(__dirname, './ui-contract/src/modulation/index.ts'),
  },
  {
    find: /^@senars\/ui-contract\/core$/,
    replacement: path.resolve(__dirname, './ui-contract/src/core/index.ts'),
  },
  {
    find: /^@senars\/ui-shell\/framework$/,
    replacement: path.resolve(__dirname, './ui-shell/src/framework/index.ts'),
  },
  {
    find: /^@senars\/ui-shell\/core$/,
    replacement: path.resolve(__dirname, './ui-shell/src/core/index.ts'),
  },
  { find: '@senars/agent/index', replacement: path.resolve(__dirname, './packages/agent/src/index.ts') },
  { find: '@senars/agent/builder', replacement: path.resolve(__dirname, './packages/agent/src/builder.ts') },
  {
    find: '@senars/agent/compaction',
    replacement: path.resolve(__dirname, './packages/agent/src/compaction.ts'),
  },
  { find: '@senars/agent/phases', replacement: path.resolve(__dirname, './packages/agent/src/phases.ts') },
  { find: '@senars/agent/recall', replacement: path.resolve(__dirname, './packages/agent/src/recall.ts') },
  {
    find: '@senars/agent/PolicyEngine',
    replacement: path.resolve(__dirname, './packages/agent/src/PolicyEngine.ts'),
  },
  {
    find: '@senars/agent/createCognitiveThread',
    replacement: path.resolve(__dirname, './packages/agent/src/cognitive-thread.ts'),
  },
  { find: '@senars/lm/index', replacement: path.resolve(__dirname, './packages/lm/src/index.ts') },
  { find: '@senars/kernel/index', replacement: path.resolve(__dirname, './packages/kernel/src/index.ts') },
  { find: '@senars/logics/index', replacement: path.resolve(__dirname, './packages/logics/src/index.ts') },
  {
    find: '@senars/logic/commands',
    replacement: path.resolve(__dirname, './packages/logic/src/commands.ts'),
  },
  { find: '@senars/logic/parse', replacement: path.resolve(__dirname, './packages/logic/src/parse.ts') },
  { find: '@senars/log/index', replacement: path.resolve(__dirname, './packages/log/src/index.ts') },
  { find: '@senars/formats/index', replacement: path.resolve(__dirname, './packages/formats/src/index.ts') },
  { find: '@senars/admit/index', replacement: path.resolve(__dirname, './packages/admit/src/index.ts') },
  { find: '@senars/worlds/index', replacement: path.resolve(__dirname, './packages/worlds/src/index.ts') },
  { find: '@senars/mining/index', replacement: path.resolve(__dirname, './packages/mining/src/index.ts') },
  { find: '@senars/surface/index', replacement: path.resolve(__dirname, './packages/surface/src/index.ts') },
  { find: '@senars/cli/index', replacement: path.resolve(__dirname, './packages/cli/src/index.ts') },
  { find: '@senars/deck/index', replacement: path.resolve(__dirname, './src/deck/index.ts') },
  { find: '@senars/economy/index', replacement: path.resolve(__dirname, './packages/economy/src/index.ts') },
  {
    find: '@senars/generated/index',
    replacement: path.resolve(__dirname, './packages/generated/src/index.ts'),
  },
  { find: '@senars/events/index', replacement: path.resolve(__dirname, './packages/events/src/index.ts') },
  { find: '@senars/errors/index', replacement: path.resolve(__dirname, './packages/errors/src/index.ts') },
  {
    find: '@senars/commands/index',
    replacement: path.resolve(__dirname, './packages/commands/src/index.ts'),
  },
  {
    find: '@senars/feedback/index',
    replacement: path.resolve(__dirname, './packages/feedback/src/index.ts'),
  },
  { find: '@senars/bag/index', replacement: path.resolve(__dirname, './packages/bag/src/index.ts') },
  { find: '@senars/config/index', replacement: path.resolve(__dirname, './packages/config/src/index.ts') },
  { find: '@senars/memory/index', replacement: path.resolve(__dirname, './packages/memory/src/index.ts') },
  { find: '@senars/engine/index', replacement: path.resolve(__dirname, './packages/engine/src/index.ts') },
  { find: '@senars/cortex/index', replacement: path.resolve(__dirname, './packages/cortex/src/index.ts') },
  { find: '@senars/motor/index', replacement: path.resolve(__dirname, './packages/motor/src/index.ts') },
  {
    find: '@senars/protocol/index',
    replacement: path.resolve(__dirname, './packages/protocol/src/index.ts'),
  },
  {
    find: '@senars/verification/index',
    replacement: path.resolve(__dirname, './packages/verification/src/index.ts'),
  },
  { find: '@senars/bridge/index', replacement: path.resolve(__dirname, './packages/bridge/src/index.ts') },
  { find: '@senars/schemas/index', replacement: path.resolve(__dirname, './packages/schemas/src/index.ts') },
  { find: '@senars/rl/index', replacement: path.resolve(__dirname, './packages/rl/src/index.ts') },
  {
    find: '@senars/strategies/index',
    replacement: path.resolve(__dirname, './packages/strategies/src/index.ts'),
  },
  { find: '@senars/task/index', replacement: path.resolve(__dirname, './packages/task/src/index.ts') },
  { find: '@senars/state/index', replacement: path.resolve(__dirname, './packages/state/src/index.ts') },
  { find: '@senars/terms/index', replacement: path.resolve(__dirname, './packages/terms/src/index.ts') },
  { find: '@senars/rules/index', replacement: path.resolve(__dirname, './packages/rules/src/index.ts') },
  {
    find: '@senars/learning/index',
    replacement: path.resolve(__dirname, './packages/learning/src/index.ts'),
  },
  { find: '@senars/focus/index', replacement: path.resolve(__dirname, './packages/focus/src/index.ts') },
  {
    find: '@senars/cognitive/index',
    replacement: path.resolve(__dirname, './packages/cognitive/src/index.ts'),
  },
  {
    find: '@senars/autonomy/index',
    replacement: path.resolve(__dirname, './packages/autonomy/src/index.ts'),
  },
  { find: '@senars/drives/index', replacement: path.resolve(__dirname, './packages/drives/src/index.ts') },
  { find: '@senars/nl/index', replacement: path.resolve(__dirname, './packages/nl/src/index.ts') },
  { find: '@senars/self/index', replacement: path.resolve(__dirname, './packages/self/src/index.ts') },
  {
    find: '@senars/imagination/index',
    replacement: path.resolve(__dirname, './packages/imagination/src/index.ts'),
  },
  {
    find: '@senars/governance/index',
    replacement: path.resolve(__dirname, './packages/governance/src/index.ts'),
  },
  { find: '@senars/ports/index', replacement: path.resolve(__dirname, './packages/ports/src/index.ts') },
  {
    find: '@senars/resources/index',
    replacement: path.resolve(__dirname, './packages/resources/src/index.ts'),
  },
  {
    find: '@senars/cooperation/index',
    replacement: path.resolve(__dirname, './packages/cooperation/src/index.ts'),
  },
  { find: '@senars/reason/index', replacement: path.resolve(__dirname, './packages/reason/src/index.ts') },
  {
    find: '@senars/decision/index',
    replacement: path.resolve(__dirname, './packages/decision/src/index.ts'),
  },
  { find: '@senars/loop/index', replacement: path.resolve(__dirname, './packages/loop/src/index.ts') },
  { find: '@senars/tools/index', replacement: path.resolve(__dirname, './packages/tools/src/index.ts') },
  {
    find: '@senars/faculties/index',
    replacement: path.resolve(__dirname, './packages/faculties/src/index.ts'),
  },
  { find: '@senars/facade/index', replacement: path.resolve(__dirname, './packages/facade/src/index.ts') },
  { find: '@senars/stream/index', replacement: path.resolve(__dirname, './packages/stream/src/index.ts') },
  { find: '@senars/reflex/index', replacement: path.resolve(__dirname, './packages/reflex/src/index.ts') },
  { find: '@senars/health/index', replacement: path.resolve(__dirname, './packages/health/src/index.ts') },
  { find: '@senars/otel/index', replacement: path.resolve(__dirname, './packages/otel/src/index.ts') },
  { find: '@senars/query/index', replacement: path.resolve(__dirname, './packages/query/src/index.ts') },
  {
    find: '@senars/proposal/index',
    replacement: path.resolve(__dirname, './packages/proposal/src/index.ts'),
  },
  { find: '@senars/rlfp/index', replacement: path.resolve(__dirname, './packages/rlfp/src/index.ts') },
  { find: '@senars/eval/index', replacement: path.resolve(__dirname, './packages/eval/src/index.ts') },
  { find: '@senars/plugins/index', replacement: path.resolve(__dirname, './packages/plugins/src/index.ts') },
  { find: '@senars/game/index', replacement: path.resolve(__dirname, './packages/game/src/index.ts') },
  { find: '@senars/metrics/index', replacement: path.resolve(__dirname, './packages/metrics/src/index.ts') },
  { find: '@senars/budget/index', replacement: path.resolve(__dirname, './packages/budget/src/index.ts') },
  { find: '@senars/trace/index', replacement: path.resolve(__dirname, './packages/trace/src/index.ts') },
  {
    find: '@senars/telemetry/index',
    replacement: path.resolve(__dirname, './packages/telemetry/src/index.ts'),
  },
  {
    find: '@senars/capability/index',
    replacement: path.resolve(__dirname, './packages/capability/src/index.ts'),
  },
  {
    find: '@senars/dialogue/index',
    replacement: path.resolve(__dirname, './packages/dialogue/src/index.ts'),
  },
  { find: '@senars/metta/index', replacement: path.resolve(__dirname, './packages/metta/src/index.ts') },
  { find: '@senars/io/index', replacement: path.resolve(__dirname, './packages/io/src/index.ts') },
  {
    find: '@senars/tools/adapters',
    replacement: path.resolve(__dirname, './packages/tools/src/adapters/index.ts'),
  },
  // Dialogue wildcard (tsconfig has it but explicit is fine)
  { find: '@senars/dialogue/*', replacement: path.resolve(__dirname, './packages/dialogue/src/*') },
  // Scripts aliases for test helpers
  {
    find: '@senars/scripts/capability-manifest-core',
    replacement: path.resolve(__dirname, './scripts/capability-manifest-core.ts'),
  },
  { find: '@senars/scripts/lib', replacement: path.resolve(__dirname, './scripts/lib') },
  { find: '@senars/scripts/lib/*', replacement: path.resolve(__dirname, './scripts/lib/*') },
  // lit decorators (for esbuild UI builds)
  {
    find: 'lit/decorators',
    replacement: path.resolve(__dirname, './ui/node_modules/lit/decorators.js'),
  },
  {
    find: 'lit/decorators.js',
    replacement: path.resolve(__dirname, './ui/node_modules/lit/decorators.js'),
  },
  {
    find: 'lit/static-html.js',
    replacement: path.resolve(__dirname, './ui/node_modules/lit/static-html.js'),
  },
  {
    find: 'lit/static-html',
    replacement: path.resolve(__dirname, './ui/node_modules/lit/static-html.js'),
  },
];

export default defineConfig({
  // Explicit tsconfig: Oxc auto-discovery skips files outside a project's
  // `include`, which left lit decorators untransformed for ui-components.
  tsconfig: 'tsconfig.root.json',
  plugins: [normalizeImportsPlugin],
  resolve: {
    alias: aliases,
  },
  transformMode: {
    web: ['**/*.ts'],
    ssr: ['**/*.ts'],
  },
  experimental: {
    vm: {
      isolate: false,
    },
  },
  // Exclude problematic native modules from transformation
  deps: {
    external: [
      'node-llama-cpp',
      'src/lm/providers/embedded-llamacpp.ts',
      'src/lm/providers/llamacpp.ts',
    ],
    include: ['@senars/metrics/prometheus', '@senars/tools/adapters/self/context'],
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      // E2E needs live transports; run via `pnpm test:e2e:*` (sets VITEST_E2E=1)
      ...(process.env.VITEST_E2E ? [] : ['**/tests/e2e/**']),
    ],
    setupFiles: ['./tests/setup/vitest-setup.ts'],
    testTimeout: 15000,
    teardownTimeout: 10000,
    coverage: { provider: 'v8', reporter: ['text', 'json', 'html'] },
    // Forks pool for E2E (native modules); threads for unit tests (shared module cache).
    pool: process.env.VITEST_E2E ? 'forks' : 'threads',
    maxConcurrency: 8,
    // Isolation only for E2E; unit tests share module cache to avoid 354x import overhead.
    isolate: !!process.env.VITEST_E2E,
    // Cache transformed modules on disk; reuse across reruns/cold starts.
    fsModuleCache: true,
    // Suppress AI SDK deprecation warnings and localStorage experimental warnings
    env: {
      AI_SDK_LOG_WARNINGS: 'false',
      NODE_OPTIONS: '--no-warnings',
      LM_PROVIDER: 'mock',
    },
  },
});
