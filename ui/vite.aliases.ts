import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const contractSrc = resolve(root, '../ui-contract/src');
const shellSrc = resolve(root, '../ui-shell/src');
const consolidatedSrc = resolve(root, '../src');

/**
 * One alias table for Vite, Vitest, and Storybook.
 * Updated for consolidated src/ structure (core, util, io, metta, nar packages removed).
 * Uses @senars/senars/client-safe for client-safe imports (no llama.cpp).
 * Matches tsconfig.json paths for @senars/util/* subpaths.
 * IMPORTANT: More specific aliases MUST come before general ones.
 */
const utilSrc = resolve(root, '../packages/util/src');
const configSrc = resolve(root, '../packages/config/src');
const bagSrc = resolve(root, '../packages/bag/src');
const uiComponentsSrc = resolve(root, '../packages/ui-components/src');
const eventsSrc = resolve(root, '../packages/events/src');
const errorsSrc = resolve(root, '../packages/errors/src');
const termsSrc = resolve(root, '../packages/terms/src');
const memorySrc = resolve(consolidatedSrc, 'memory');
const typesSrc = resolve(root, '../packages/types/src');
const schemasSrc = resolve(root, '../packages/schemas/src');
const protocolSrc = resolve(consolidatedSrc, 'protocol');

// All @senars/util/* subpaths from tsconfig.json + catch-all
const utilSubpaths = [
  // Explicit mappings from tsconfig
  { alias: '@senars/util/assert', path: 'assert.ts' },
  { alias: '@senars/util/bag', path: 'bag.ts' },
  { alias: '@senars/util/collections', path: 'collections/index.ts' },
  { alias: '@senars/util/diagnostics', path: 'diagnostics.ts' },
  { alias: '@senars/util/errors', path: '../errors/index.ts' },
  { alias: '@senars/util/eval', path: 'eval.ts' },
  { alias: '@senars/util/events', path: '../events/index.ts' },
  { alias: '@senars/util/id', path: 'id.ts' },
  { alias: '@senars/util/ledger', path: 'ledger.ts' },
  { alias: '@senars/util/logger', path: 'logger.ts' },
  { alias: '@senars/util/lru-cache', path: 'lru-cache.ts' },
  { alias: '@senars/util/memory', path: '../memory/in-memory-session-manager.ts' },
  { alias: '@senars/util/numeric', path: 'numeric.ts' },
  { alias: '@senars/util/object', path: 'object.ts' },
  { alias: '@senars/util/random', path: 'random.ts' },
  { alias: '@senars/util/result', path: 'result.ts' },
  { alias: '@senars/util/tally', path: 'tally.ts' },
  { alias: '@senars/util/types/cognitive', path: '../types/cognitive.ts' },
  { alias: '@senars/util/types/memory', path: '../types/memory.ts' },
  { alias: '@senars/util/types/transport', path: '../types/transport.ts' },
  // Catch-all util/* -> util/*.ts
  { alias: '@senars/util/unify', path: 'unify.ts' },
  { alias: '@senars/util/truth-schema', path: 'truth-schema.ts' },
  { alias: '@senars/util/truth-algebra', path: 'truth-algebra.ts' },
  { alias: '@senars/util/similarity', path: 'similarity.ts' },
  { alias: '@senars/util/collections', path: 'collections/index.ts' },
  { alias: '@senars/util/bandit', path: 'bandit.ts' },
  { alias: '@senars/util/bounded-map', path: 'bounded-map.ts' },
  { alias: '@senars/util/capability-risk', path: 'capability-risk.ts' },
  { alias: '@senars/util/circuit-breaker', path: 'circuit-breaker.ts' },
  { alias: '@senars/util/cli', path: 'cli.ts' },
  { alias: '@senars/util/clock', path: 'clock.ts' },
  { alias: '@senars/util/cognitive-schemas', path: 'cognitive-schemas.ts' },
  { alias: '@senars/util/disposal', path: 'disposal.ts' },
  { alias: '@senars/util/divergence', path: 'divergence.ts' },
  { alias: '@senars/util/env-validate', path: 'env-validate.ts' },
  { alias: '@senars/util/error', path: 'error.ts' },
  { alias: '@senars/util/feedback', path: 'feedback.ts' },
  { alias: '@senars/util/format', path: 'format.ts' },
  { alias: '@senars/util/fs', path: 'fs.ts' },
  { alias: '@senars/util/guards', path: 'guards.ts' },
  { alias: '@senars/util/hash', path: 'hash.ts' },
  { alias: '@senars/util/health-status', path: 'health-status.ts' },
  { alias: '@senars/util/json', path: 'json.ts' },
  { alias: '@senars/util/keyed-collection', path: 'keyed-collection.ts' },
  { alias: '@senars/util/middleware', path: 'middleware.ts' },
  { alias: '@senars/util/origins', path: 'origins.ts' },
  { alias: '@senars/util/prompt', path: 'prompt.ts' },
  { alias: '@senars/util/rate-limit', path: 'rate-limit.ts' },
  { alias: '@senars/util/registry', path: 'registry.ts' },
  { alias: '@senars/util/retry', path: 'retry.ts' },
  { alias: '@senars/util/shutdown', path: 'shutdown.ts' },
  { alias: '@senars/util/stats', path: 'stats.ts' },
  { alias: '@senars/util/text', path: 'text.ts' },
  { alias: '@senars/util/witness', path: 'witness.ts' },
  { alias: '@senars/util/alphabet', path: 'alphabet.ts' },
  { alias: '@senars/util/async', path: 'async.ts' },
  { alias: '@senars/util/config-migrate', path: 'config-migrate.ts' },
];

export const resolveAliases = [
  { find: /^spacegraphjs$/, replacement: resolve(root, 'spacegraphjs7/src/index.ts') },
  { find: /^spacegraphjs\/(.*)$/, replacement: resolve(root, 'spacegraphjs7/src/$1') },
  {
    find: /^@spacegraphjs\/shared\/(.*)$/,
    replacement: resolve(root, 'spacegraphjs7/packages/shared/src/$1'),
  },
  {
    find: /^@spacegraphjs\/renderer\/(.*)$/,
    replacement: resolve(root, 'spacegraphjs7/packages/renderer/src/$1'),
  },
  {
    find: /^@spacegraphjs\/turn-map\/(.*)$/,
    replacement: resolve(root, 'spacegraphjs7/packages/turn-map/src/$1'),
  },
  {
    find: '@spacegraphjs/turn-map',
    replacement: resolve(root, 'spacegraphjs7/packages/turn-map/src/turnMap.ts'),
  },
  {
    find: /^@spacegraphjs\/svg-renderer\/(.*)$/,
    replacement: resolve(root, 'spacegraphjs7/packages/svg-renderer/src/$1'),
  },
  {
    find: '@spacegraphjs/svg-renderer',
    replacement: resolve(root, 'spacegraphjs7/packages/svg-renderer/src/index.ts'),
  },
  {
    find: '@spacegraphjs/shared',
    replacement: resolve(root, 'spacegraphjs7/packages/shared/src/types.ts'),
  },
  {
    find: '@spacegraphjs/renderer',
    replacement: resolve(root, 'spacegraphjs7/packages/renderer/src/index.ts'),
  },
  // Client-safe core exports (no server-only deps)
  {
    find: /^@senars\/core\/lens-schema$/,
    replacement: resolve(consolidatedSrc, 'protocol/lens-schema.ts'),
  },
  {
    find: '@senars/core/verify-derivation',
    replacement: resolve(consolidatedSrc, 'rules/verifier-truth-table.ts'),
  },
  { find: '@senars/core/protocol', replacement: resolve(consolidatedSrc, 'protocol/index.ts') },
  { find: '@senars/core/schemas', replacement: resolve(consolidatedSrc, 'schemas/index.ts') },
  {
    find: '@senars/core/schemas/governance',
    replacement: resolve(consolidatedSrc, 'schemas/governance.ts'),
  },
  {
    find: '@senars/core/schemas/formalization',
    replacement: resolve(consolidatedSrc, 'schemas/formalization.ts'),
  },
  { find: '@senars/core/schemas/truth', replacement: resolve(consolidatedSrc, 'schemas/truth.ts') },
  {
    find: '@senars/core/schemas/cognitive-events',
    replacement: resolve(consolidatedSrc, 'schemas/cognitive-events.ts'),
  },
  {
    find: '@senars/core/schemas/gate-io',
    replacement: resolve(consolidatedSrc, 'schemas/gate-io.ts'),
  },
  {
    find: '@senars/core/schemas/reasoning-budget',
    replacement: resolve(consolidatedSrc, 'schemas/reasoning-budget.ts'),
  },
  {
    find: '@senars/core/schemas/derivation-records',
    replacement: resolve(consolidatedSrc, 'schemas/derivation-records.ts'),
  },
  // Main core entry - use client-safe for browser
  { find: '@senars/core', replacement: resolve(consolidatedSrc, 'client-safe.ts') },
  // @senars/util/* subpaths matching tsconfig.json paths (MUST come before @senars/util)
  ...utilSubpaths.flatMap(({ alias, path }) => [
    { find: alias, replacement: resolve(utilSrc, path) },
    { find: `${alias}.js`, replacement: resolve(utilSrc, path) },
  ]),
  // util main entry - MUST come after all subpaths
  { find: '@senars/util', replacement: resolve(utilSrc, 'index.ts') },
  // @senars/schemas/* subpaths
  {
    find: '@senars/schemas/cognitive-events',
    replacement: resolve(schemasSrc, 'cognitive-events.ts'),
  },
  { find: '@senars/schemas/common', replacement: resolve(schemasSrc, 'common.ts') },
  {
    find: '@senars/schemas/derivation-records',
    replacement: resolve(schemasSrc, 'derivation-records.ts'),
  },
  { find: '@senars/schemas/event-base', replacement: resolve(schemasSrc, 'event-base.ts') },
  { find: '@senars/schemas/formalization', replacement: resolve(schemasSrc, 'formalization.ts') },
  { find: '@senars/schemas/gate-io', replacement: resolve(schemasSrc, 'gate-io.ts') },
  { find: '@senars/schemas/governance', replacement: resolve(schemasSrc, 'governance.ts') },
  { find: '@senars/schemas/lens-schema', replacement: resolve(protocolSrc, 'lens-schema.ts') },
  { find: '@senars/schemas/nar-events', replacement: resolve(schemasSrc, 'nar-events.ts') },
  { find: '@senars/schemas/proposal', replacement: resolve(schemasSrc, 'proposal.ts') },
  {
    find: '@senars/schemas/reasoning-budget',
    replacement: resolve(schemasSrc, 'reasoning-budget.ts'),
  },
  { find: '@senars/schemas/rule-table', replacement: resolve(schemasSrc, 'rule-table.ts') },
  { find: '@senars/schemas/truth', replacement: resolve(schemasSrc, 'truth.ts') },
  { find: /^@senars\/ui-shell\/framework$/, replacement: resolve(shellSrc, 'framework/index.ts') },
  { find: /^@senars\/ui-shell\/core$/, replacement: resolve(shellSrc, 'core/index.ts') },
  { find: '@senars/ui-shell', replacement: resolve(shellSrc, 'index.ts') },
  {
    find: /^@senars\/ui-contract\/modulation$/,
    replacement: resolve(contractSrc, 'modulation/index.ts'),
  },
  {
    find: /^@senars\/ui-contract\/framework$/,
    replacement: resolve(contractSrc, 'framework/index.ts'),
  },
  { find: /^@senars\/ui-contract\/core$/, replacement: resolve(contractSrc, 'core/index.ts') },
  { find: '@senars/ui-contract', replacement: resolve(contractSrc, 'index.ts') },
  // Consolidated-tree packages referenced by the browser graph. These mirror
  // tsconfig.root.json; the browser entry for `@senars/nar` is the client-safe
  // barrel, never the server one. Subpaths come before their package root.
  { find: '@senars/config/digest', replacement: resolve(configSrc, 'digest.ts') },
  { find: '@senars/config/boundary', replacement: resolve(configSrc, 'boundary.ts') },
  { find: '@senars/config/env', replacement: resolve(configSrc, 'env.ts') },
  {
    find: '@senars/config/parameter-ledger',
    replacement: resolve(configSrc, 'parameter-ledger.ts'),
  },
  { find: '@senars/config', replacement: resolve(configSrc, 'index.ts') },
  { find: '@senars/terms/truth', replacement: resolve(termsSrc, 'truth.ts') },
  { find: '@senars/types/llm', replacement: resolve(typesSrc, 'llm.ts') },
  { find: '@senars/types/episodic-memory', replacement: resolve(typesSrc, 'episodic-memory.ts') },
  { find: '@senars/types/engine', replacement: resolve(typesSrc, 'engine.ts') },
  { find: '@senars/types/agent', replacement: resolve(typesSrc, 'agent.ts') },
  { find: '@senars/types/cognitive', replacement: resolve(typesSrc, 'cognitive.ts') },
  { find: '@senars/types/core', replacement: resolve(typesSrc, 'core.ts') },
  { find: '@senars/types/health', replacement: resolve(typesSrc, 'health.ts') },
  { find: '@senars/types/lifecycle', replacement: resolve(typesSrc, 'lifecycle.ts') },
  { find: '@senars/types/memory', replacement: resolve(typesSrc, 'memory.ts') },
  { find: '@senars/types/primitives', replacement: resolve(utilSrc, 'primitives.ts') },
  { find: '@senars/types/tools', replacement: resolve(typesSrc, 'tools.ts') },
  { find: '@senars/types/transport', replacement: resolve(typesSrc, 'transport.ts') },
  { find: '@senars/terms', replacement: resolve(termsSrc, 'index.ts') },
  { find: '@senars/types', replacement: resolve(typesSrc, 'index.ts') },
  { find: '@senars/errors/index', replacement: resolve(errorsSrc, 'index.ts') },
  { find: '@senars/errors', replacement: resolve(errorsSrc, 'index.ts') },
  { find: '@senars/bag', replacement: resolve(bagSrc, 'index.ts') },
  { find: '@senars/ui-components/framework/facet', replacement: resolve(uiComponentsSrc, 'framework/facet.ts') },
  { find: '@senars/ui-components/framework/surface', replacement: resolve(uiComponentsSrc, 'framework/surface.ts') },
  { find: '@senars/ui-components/framework/validator', replacement: resolve(uiComponentsSrc, 'framework/validator.ts') },
  { find: '@senars/ui-components/framework', replacement: resolve(uiComponentsSrc, 'framework/index.ts') },
  { find: '@senars/ui-components', replacement: resolve(uiComponentsSrc, 'index.ts') },
  { find: '@senars/events/push-queue', replacement: resolve(eventsSrc, 'push-queue.ts') },
  { find: '@senars/events/signal', replacement: resolve(eventsSrc, 'signal.ts') },
  { find: '@senars/events', replacement: resolve(eventsSrc, 'index.ts') },
  { find: '@senars/memory/types', replacement: resolve(memorySrc, 'types.ts') },
  { find: '@senars/memory', replacement: resolve(memorySrc, 'index.ts') },
  { find: '@senars/protocol', replacement: resolve(protocolSrc, 'index.ts') },
  { find: '@senars/generated', replacement: resolve(root, '../packages/generated/src/index.ts') },
  { find: '@senars/autonomy', replacement: resolve(consolidatedSrc, 'autonomy/index.ts') },
  { find: '@senars/reflex', replacement: resolve(consolidatedSrc, 'reflex/index.ts') },
  { find: '@senars/schemas/task', replacement: resolve(schemasSrc, 'task.ts') },
  {
    find: '@senars/schemas/recalled-events',
    replacement: resolve(schemasSrc, 'recalled-events.ts'),
  },
  { find: '@senars/nar', replacement: resolve(consolidatedSrc, 'client-safe.ts') },
  { find: '@senars/lm', replacement: resolve(consolidatedSrc, 'lm/index.ts') },
  { find: '@senars/metrics', replacement: resolve(consolidatedSrc, 'metrics/index.ts') },
];
