/**
 * Publish metadata declaration (TODO16 A6/U8) — the single home for what
 * staged tarballs claim about themselves: per-package descriptions
 * (curated from each package's own index header/purpose), the shared
 * license/repository/author fields, runnable quickstart snippets for
 * the top packages, and the generated per-package README. `build-publish`
 * is the only consumer; staged `package.json` and `README.md` derive
 * from here, never from hand-edited per-package copies.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const PUBLISH_LICENSE = 'AGPL-3.0-only';
export const PUBLISH_AUTHOR = { name: 'autonull' } as const;
export const PUBLISH_REPOSITORY_URL = 'https://github.com/autonull/senars12.git';
export const PUBLISH_KEYWORDS: readonly string[] = [
  'senars',
  'narsese',
  'nal',
  'neuro-symbolic',
  'reasoning',
  'cognitive-architecture',
];

/** Curated one-line descriptions, grounded in each package's index header. */
const DESCRIPTIONS: Readonly<Record<string, string>> = {
  senars: 'SeNARS facade — library entrypoint and the `senars` CLI shim.',
  '@senars/admit': 'Artifact lifecycle, repertoire, curriculum and admission governance.',
  '@senars/agent': 'Agent builder and runtime — chat, sessions and tool wiring.',
  '@senars/autonomy': 'Autonomy loop — heartbeat, policies and tick outcomes.',
  '@senars/bag': 'AIKR priority bags — the one bounded concept substrate.',
  '@senars/bin': 'The `senars` command-line application (all top-level commands).',
  '@senars/bridge': 'Chat bridge — streaming agent events to transports.',
  '@senars/budget': 'Budget scopes, slices and charging for cognitive work.',
  '@senars/capability': 'Capability ontology and sandboxed capability space.',
  '@senars/cli': 'CLI command utilities, flag parsing and chat tiers.',
  '@senars/codec': 'Serialization codec backends and registry.',
  '@senars/cognitive': 'Cognitive selectors, derivation and sampling primitives.',
  '@senars/commands': 'REPL command definitions (core, episodes, dialogue, LM).',
  '@senars/config': 'Configuration schemas, cognitive bounds and resolution.',
  '@senars/cooperation': 'Multi-agent cooperation and delegation contracts.',
  '@senars/cortex': 'Cortex adapters — LM-backed generation heads.',
  '@senars/decision': 'Decision-layer contracts (judgment queries, synthesis vocabulary).',
  '@senars/dialogue': 'Dialogue capture, attribution and retrospective adaptation.',
  '@senars/drives': 'Intrinsic drives and bootstrap goals.',
  '@senars/economy': 'The one task economy — pure functions over EconomyState.',
  '@senars/engine': 'Engine port types (stimulus, context, derivation contracts).',
  '@senars/errors': 'SenarsError taxonomy — code, context and cause for the kernel.',
  '@senars/eval': 'Evaluation harness — arcade traces, spans and scoring.',
  '@senars/events': 'Cognitive event taxonomy and emission.',
  '@senars/facade': 'NarFacade — the programmatic surface over NARCore.',
  '@senars/faculties': 'Faculty engine — oracle-bound cognitive faculties.',
  '@senars/feedback': 'Skill and tool feedback observer contracts.',
  '@senars/focus': 'Attention focus and the self meta-game.',
  '@senars/game': 'Seeded games (RPS, Snake, 2048, …) and the Game port.',
  '@senars/generated': 'Generated contract schemas — single source for shared types.',
  '@senars/genome': 'Schema-driven code generation pipeline (Zod → types, codecs, tools).',
  '@senars/governance': 'Self-improvement governance — proposals, policy, derivation ledger.',
  '@senars/health': 'Readiness/health checks for endpoints and `senars doctor`.',
  '@senars/imagination': 'Imagination treadmill and oracle-backed simulation.',
  '@senars/io': 'Transport connections (CLI, IRC, WS, HTTP, MCP) and auth.',
  '@senars/kernel': 'Cognitive kernel ports — env, truth, tasks, budgets, the step fold.',
  '@senars/learning': 'AIKR learning processor and shells.',
  '@senars/lm': 'Language-model providers, routing and the LM service.',
  '@senars/log': 'Event log adapters over the log store.',
  '@senars/logic': 'Stand-alone logic proof surface (prove, convert, check).',
  '@senars/logics': 'Axiomatic logic engines — SLD resolution, CNF/models, NAL codecs.',
  '@senars/loop': 'The cognitive loop — appraisal and repair.',
  '@senars/memory': 'Memory contracts — concept/task storage ports.',
  '@senars/meta': 'Proof-guided MeTTa synthesis (ProofMettaProposer).',
  '@senars/metta': 'MeTTa port and agent.',
  '@senars/metrics': 'Reasoning HTTP routes and metrics endpoints.',
  '@senars/mining': 'Schema mining, surprise detection and learning from logs.',
  '@senars/motor': 'Motor tools and the tool runtime surface.',
  '@senars/nar': 'NAR — neuro-symbolic agent runtime (memory, inference, beliefs).',
  '@senars/nl': 'Natural-language ingress — normalization and the formalization firewall.',
  '@senars/observe': 'Self-observation bundles, bisection and verification tooling.',
  '@senars/oracles': 'Oracle registry — pinned, budgeted effectful operations.',
  '@senars/otel': 'OpenTelemetry tracing ports and adapters.',
  '@senars/ports': 'Cycle-path capability ports the core needs.',
  '@senars/profiles': 'Run profiles as artifacts (logic, coprocessor, agent).',
  '@senars/proposal': 'Proposal cycle traces and self-improvement proposals.',
  '@senars/protocol': 'Protocol schemas and connection vocabulary.',
  '@senars/query': 'Memory query API — beliefs, answers and term filters.',
  '@senars/reason': 'Reasoning contracts and derivation types.',
  '@senars/reflex': 'Reflex parameters and cognitive parameter defaults.',
  '@senars/resources': 'Resource contracts — declared lifecycles for growing containers.',
  '@senars/rl': 'Reinforcement-learning baselines and arms.',
  '@senars/rlfp': 'Policy optimization over tunable cognitive knobs.',
  '@senars/rules': 'Built-in NAL/meta rule table with AIKR bounds.',
  '@senars/schemas': 'Unified schema barrel over the generated genome contracts.',
  '@senars/self': 'Self-modification drivers (architecture, tool management).',
  '@senars/state': 'Persistent state boundaries and boundary codecs.',
  '@senars/strategies': 'Attention and sampling strategies.',
  '@senars/stream': 'LM batching queue — provisional beliefs and backpressure.',
  '@senars/surface': 'Generated MCP/CLI surfaces and transport servers.',
  '@senars/task': 'Task types and creators for the cognitive loop.',
  '@senars/telemetry': 'Telemetry collection for gates and measurements.',
  '@senars/terms': 'NARSese term interning, parser, serializer and truth algebra.',
  '@senars/tools': 'Self-tools and tool adapters (discovery, explain, register).',
  '@senars/trace': 'Phase timers and flame-chart traces.',
  '@senars/types': 'Shared core types (tasks, truth, stamps) for consumers.',
  '@senars/ui': 'Web UI client and server entrypoints.',
  '@senars/ui-components': 'Lit design-system components for the SeNARS web UI.',
  '@senars/ui-contract': 'Neutral UI contract cell types shared by core and web.',
  '@senars/ui-server': 'HTTP handlers and routes for the SeNARS web UI server.',
  '@senars/ui-webllm': 'Browser WebLLM language-model provider adapter.',
  '@senars/util': 'Shared utilities — collections, text, numeric, hashing, disposal.',
  '@senars/verification': 'Verification laws, cross-engine checks and interpreters.',
  '@senars/worlds': 'Seeded habitats, world packs, scorecards and arenas.',
};

/** First sentence of a package index header, when one exists. */
const headerDescription = (root: string, dir: string): string | undefined => {
  const index = join(root, dir, 'src/index.ts');
  if (!existsSync(index)) return undefined;
  const match = readFileSync(index, 'utf8').match(/^\s*\/\*\*(.*?)\*\//s);
  const text = match?.[1]?.split('\n').map((l) => l.replace(/^\s*\*\s?/, '').trim()).filter(Boolean)[0];
  return text ? text.split(/\.\s/)[0]!.replace(/\.$/, '') : undefined;
};

/** Description resolution: source manifest → curated map → package header → generic. */
export const publishDescription = (
  name: string,
  dir: string,
  root: string,
  manifestDescription?: string
): string =>
  manifestDescription ??
  DESCRIPTIONS[name] ??
  headerDescription(root, dir) ??
  `SeNARS ${name.replace('@senars/', '')} package. See the repository docs.`;

/** Runnable quickstart snippets for the top packages (executed by the U5 journey). */
const SNIPPETS: Readonly<Record<string, string>> = {
  senars: [
    "import { Agent } from 'senars';",
    '',
    "console.log('Agent:', typeof Agent);",
  ].join('\n'),
  '@senars/nar': [
    "import { createNAR } from '@senars/nar';",
    "import { Truth } from '@senars/terms';",
    '',
    'const nar = createNAR({ maxConcepts: 100000 });',
    'await nar.initialize();',
    "await nar.input('(cat --> animal).', 'belief', Truth.create(0.9, 0.9));",
    "await nar.input('(kitty --> cat).', 'belief', Truth.create(0.9, 0.9));",
    "await nar.input('(animal --> mortal).', 'belief', Truth.create(0.9, 0.9));",
    "await nar.input('(kitty --> mortal).', 'question');",
    'for (let i = 0; i < 10; i++) await nar.run(1);',
    "const { answer } = await nar.query.ask('(kitty-->mortal).');",
    'console.log(answer);',
    'await nar.dispose();',
  ].join('\n'),
  '@senars/agent': [
    "import { PriorityBag } from '@senars/agent';",
    '',
    'const bag = new PriorityBag({ capacity: 3 });',
    "bag.add({ id: 'a', priority: 0.9 });",
    "bag.add({ id: 'b', priority: 0.5 });",
    'console.log(bag.toArray().map((item) => item.id).join(\',\'));',
  ].join('\n'),
  '@senars/lm': [
    "import { resolveLMConfig } from '@senars/lm';",
    '',
    'console.log(resolveLMConfig().provider);',
  ].join('\n'),
};

export const publishSnippet = (name: string): string | undefined => SNIPPETS[name];

/** Generated per-package README for staged tarballs. */
export const publishReadme = (input: {
  readonly name: string;
  readonly dir: string;
  readonly description: string;
  readonly exports: readonly string[];
}): string => {
  const main = input.exports.includes('.') ? input.name : undefined;
  const subpaths = input.exports.filter((e) => e !== '.').slice(0, 12);
  const lines = [
    `# ${input.name}`,
    '',
    input.description,
    '',
    '## Install',
    '',
    '```sh',
    `npm install ${input.name}`,
    '```',
    '',
  ];
  const snippet = publishSnippet(input.name);
  if (snippet) {
    lines.push('## Quickstart', '', '```js', snippet, '```', '');
  }
  if (main || subpaths.length > 0) {
    lines.push('## Entry points', '');
    if (main) lines.push(`- \`${main}\``);
    for (const sub of subpaths) lines.push(`- \`${input.name}${sub.slice(1)}\``);
    if (input.exports.length > subpaths.length + 1) {
      lines.push(`- …and ${input.exports.length - subpaths.length - 1} more subpaths (see \`exports\` in package.json)`);
    }
    lines.push('');
  }
  lines.push(
    '## License',
    '',
    `${PUBLISH_LICENSE} — see the repository: ${PUBLISH_REPOSITORY_URL}`,
    ''
  );
  return lines.join('\n');
};
