/**
 * Profiles as artifacts (TODO15 §1.5/S3.2) — `senars` with profiles as data:
 * logic, coprocessor, agent, device (+ domain packs). A profile artifact is
 * admitted data instantiated into a RuntimeInstance with injected env — no
 * registry singleton, no Env overrides, no globals mutated. Empty profile
 * (no faculties) is legal. Device profile imports zero LM.
 */

import { SenarsError } from '@senars/errors/senars-error';
import { CORE_FACULTIES, FacultyRegistry } from '@senars/faculties/specs';
import { createRuntimeInstance, type RuntimeInstance } from '@senars/facade/runtime-instance';
import type { ILMService } from '@senars/lm/interfaces';
import { unique } from '@senars/util/collections';

/** Builtin profile ids. */
export const PROFILE_KINDS = ['logic', 'coprocessor', 'agent', 'device', 'auditor'] as const;

export type ProfileKind = (typeof PROFILE_KINDS)[number];

/** A profile artifact (§1.5): composition data, instantiated per instance. */
export interface ProfileArtifact {
  /** Profile id (builtin kind or user-defined). */
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /** Whether LM-backed faculties/oracles are required. */
  readonly requiresLM: boolean;
  /** Faculty names to bind (empty = legal empty profile). */
  readonly faculties: readonly string[];
  /** Oracle names the profile expects available. */
  readonly oracles: readonly string[];
  /** Domain pack ids included (artifact references). */
  readonly artifacts: readonly string[];
  /** Budget/parameter defaults. */
  readonly budget: Readonly<Record<string, unknown>>;
  /** Manifest-id overrides per capability (binding fold inputs). */
  readonly bindingOverrides?: Readonly<Record<string, string>>;
  /** Policy artifact reference. */
  readonly policy?: string;
  /** Transport names to attach. */
  readonly transports?: readonly string[];
  /** Lens (view) names to attach. */
  readonly lenses?: readonly string[];
}

/** Builtin profile artifacts (data migrated from the deleted registry). */
export const BUILTIN_PROFILES: Record<ProfileKind, ProfileArtifact> = {
  logic: {
    id: 'logic',
    name: 'Logic',
    description:
      'Pure logical reasoning engine. No LM required. Suitable for theorem proving, verification, and formal reasoning.',
    requiresLM: false,
    faculties: ['inference', 'abduction', 'induction', 'revision'],
    oracles: ['z3', 'clingo', 'minisat', 'prolog', 'metta'],
    artifacts: ['core-logic', 'math', 'verification'],
    budget: { maxDepth: 100, fuelBudget: 10000, truthThreshold: 0.5, enableTemporal: true },
  },
  coprocessor: {
    id: 'coprocessor',
    name: 'Coprocessor',
    description:
      'Logic engine with embedding oracle for semantic search. Lightweight LM for embeddings only.',
    requiresLM: true,
    faculties: ['inference', 'abduction', 'induction', 'revision', 'grounding', 'communication'],
    oracles: ['z3', 'clingo', 'minisat', 'prolog', 'metta', 'embedding'],
    artifacts: ['core-logic', 'embeddings', 'retrieval'],
    budget: {
      maxDepth: 50,
      fuelBudget: 5000,
      truthThreshold: 0.6,
      embeddingModel: 'sentence-transformers/all-MiniLM-L6-v2',
      enableTemporal: true,
    },
  },
  agent: {
    id: 'agent',
    name: 'Agent',
    description:
      'Full autonomous agent with all faculties, LM, and self-modification capabilities.',
    requiresLM: true,
    faculties: [
      'inference',
      'abduction',
      'induction',
      'revision',
      'grounding',
      'communication',
      'planning',
      'evaluation',
      'analogy',
      'governance',
    ],
    oracles: ['z3', 'clingo', 'minisat', 'prolog', 'metta', 'embedding', 'lm', 'simulation', 'retrieval'],
    artifacts: ['core-logic', 'embeddings', 'retrieval', 'planning', 'learning', 'self-mod', 'games', 'dialogue'],
    budget: {
      maxDepth: 200,
      fuelBudget: 50000,
      truthThreshold: 0.5,
      enableTemporal: true,
      enableSelfModification: true,
      enableLearning: true,
      autonomyLevel: 'supervised',
    },
  },
  auditor: {
    id: 'auditor',
    name: 'Auditor',
    description:
      'Read-oriented inspection profile: evaluation/governance faculties over log lenses (Deck successor, C48).',
    requiresLM: false,
    faculties: ['evaluation', 'governance', 'revision'],
    oracles: [],
    artifacts: ['verification'],
    budget: { maxDepth: 20, truthThreshold: 0.5 },
    lenses: ['all', 'proposals', 'derivations'],
  },
  device: {
    id: 'device',
    name: 'Device',
    description:
      'Minimal profile for edge/embedded deployment. Zero LM. Only essential faculties.',
    requiresLM: false,
    faculties: ['inference', 'grounding'],
    oracles: ['z3', 'minisat'],
    artifacts: ['core-logic-minimal'],
    budget: { maxDepth: 10, fuelBudget: 1000, truthThreshold: 0.7, enableTemporal: false, wasmOnly: true },
  },
};

/** Get a builtin profile artifact by id. */
export function getProfile(id: string): ProfileArtifact | undefined {
  return (BUILTIN_PROFILES as Record<string, ProfileArtifact | undefined>)[id];
}

/** All builtin profile artifacts, in declaration order. */
export function listProfiles(): ProfileArtifact[] {
  return PROFILE_KINDS.map((kind) => BUILTIN_PROFILES[kind]);
}

/** Validate profile constraints (device: zero-LM, WASM-compatible oracles only). */
export function validateProfile(artifact: ProfileArtifact): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (artifact.id === 'device' && artifact.requiresLM) {
    errors.push('Device profile cannot require LM');
  }
  if (
    artifact.id === 'device' &&
    artifact.oracles.some((o) => !['z3', 'minisat', 'clingo'].includes(o))
  ) {
    errors.push('Device profile only supports WASM-compatible oracles');
  }
  return { valid: errors.length === 0, errors };
}

/** Profile as JSON schema (MCP elicitation surface). */
export function profileToJSONSchema(id: string): object {
  const profile = getProfile(id);
  if (!profile) {
    throw new SenarsError(`Profile not found: ${id}`, 'CONFIGURATION_ERROR', { kind: id });
  }
  return {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: profile.name,
    description: profile.description,
    type: 'object',
    properties: {
      kind: { const: profile.id },
      faculties: { type: 'array', items: { type: 'string' }, default: profile.faculties },
      oracles: { type: 'array', items: { type: 'string' }, default: profile.oracles },
      budget: { type: 'object', default: profile.budget },
      artifacts: { type: 'array', items: { type: 'string' }, default: profile.artifacts },
    },
    required: ['kind'],
  };
}

/**
 * Structural registry adapter for consumers shaped around get/getAll/
 * toJSONSchema (MCP server). The registry *class* is gone — profiles are data.
 */
export function createProfileRegistry(): {
  getAll(): ProfileArtifact[];
  get(kind: string): ProfileArtifact | undefined;
  toJSONSchema(kind: string): object;
} {
  return { getAll: listProfiles, get: getProfile, toJSONSchema: profileToJSONSchema };
}

/**
 * Instantiate a profile artifact into an isolated RuntimeInstance: the
 * faculty registry carries only the profile's faculties, and LM oracles are
 * wired only when the profile requires LM. Env is injected per instance —
 * no globals are mutated (the deleted Env-overrides model).
 */
export function instantiateProfile(
  artifact: ProfileArtifact,
  options: { lmService?: ILMService | null; seed?: number; initialTime?: number } = {}
): RuntimeInstance {
  const faculties = new FacultyRegistry();
  for (const spec of CORE_FACULTIES) {
    if (artifact.faculties.includes(spec.name)) faculties.register(spec);
  }
  return createRuntimeInstance({
    faculties,
    lmService: artifact.requiresLM ? (options.lmService ?? null) : null,
    seed: options.seed,
    initialTime: options.initialTime,
  });
}

/** CLI profile loader (`--profile=<kind>`). */
export function loadProfileFromCLI(args: string[]): ProfileArtifact | null {
  const profileArg = args.find((a) => a.startsWith('--profile='));
  if (!profileArg) return null;
  return getProfile(profileArg.split('=')[1]!) ?? null;
}

/** Merge profiles (overlay unions explicitly listed axes). */
export function mergeProfiles(base: ProfileArtifact, overlay: Partial<ProfileArtifact>): ProfileArtifact {
  return {
    ...base,
    ...overlay,
    faculties: unique([...base.faculties, ...(overlay.faculties ?? [])]),
    oracles: unique([...base.oracles, ...(overlay.oracles ?? [])]),
    artifacts: unique([...base.artifacts, ...(overlay.artifacts ?? [])]),
    budget: { ...base.budget, ...overlay.budget },
    bindingOverrides: { ...base.bindingOverrides, ...overlay.bindingOverrides },
  };
}

/** Domain packs. */
export const DOMAIN_PACKS = {
  math: {
    name: 'Mathematics',
    description: 'Mathematical reasoning pack',
    faculties: ['inference', 'induction', 'abduction'],
    oracles: ['z3', 'clingo'],
    schemas: ['arithmetic', 'algebra', 'calculus'],
  },
  verification: {
    name: 'Verification',
    description: 'Formal verification pack',
    faculties: ['inference', 'revision', 'governance'],
    oracles: ['z3', 'clingo', 'minisat'],
    schemas: ['temporal-logic', 'model-checking', 'proof-certificates'],
  },
  embeddings: {
    name: 'Embeddings',
    description: 'Semantic embeddings pack',
    faculties: ['grounding', 'communication'],
    oracles: ['embedding', 'retrieval'],
    schemas: ['vector-search', 'semantic-similarity'],
  },
  planning: {
    name: 'Planning',
    description: 'Planning and execution pack',
    faculties: ['planning', 'evaluation', 'governance'],
    oracles: ['simulation', 'lm'],
    schemas: ['task-decomposition', 'plan-execution', 'replanning'],
  },
  learning: {
    name: 'Learning',
    description: 'Learning and adaptation pack',
    faculties: ['evaluation', 'analogy', 'governance'],
    oracles: ['lm', 'rlfp'],
    schemas: ['preference-learning', 'distillation', 'curriculum'],
  },
  'self-mod': {
    name: 'Self-Modification',
    description: 'Governed self-modification pack',
    faculties: ['governance', 'evaluation'],
    oracles: ['codemod', 'shadow-worktree'],
    schemas: ['admission-proposal', 'policy-evaluation', 'rollback'],
  },
  games: {
    name: 'Games',
    description: 'Game environments pack',
    faculties: ['planning', 'evaluation', 'inference'],
    oracles: ['simulation'],
    schemas: ['chess', 'go', 'atari', 'procgen'],
  },
  dialogue: {
    name: 'Dialogue',
    description: 'Natural language dialogue pack',
    faculties: ['communication', 'grounding', 'inference'],
    oracles: ['lm', 'embedding'],
    schemas: ['conversation', 'qa', 'summarization'],
  },
  'core-logic': {
    name: 'Core Logic',
    description: 'Core logical reasoning',
    faculties: ['inference', 'abduction', 'induction', 'revision'],
    oracles: ['z3', 'clingo', 'minisat', 'prolog', 'metta'],
    schemas: ['nal', 'axiomatic', 'fuzzy'],
  },
  'core-logic-minimal': {
    name: 'Core Logic (Minimal)',
    description: 'Minimal core logic for edge deployment',
    faculties: ['inference'],
    oracles: ['z3', 'minisat'],
    schemas: ['nal-basic'],
  },
  retrieval: {
    name: 'Retrieval',
    description: 'Information retrieval pack',
    faculties: ['grounding', 'communication'],
    oracles: ['embedding', 'retrieval'],
    schemas: ['vector-index', 'keyword-search', 'hybrid-search'],
  },
} as const;

/** Get domain pack. */
export function getDomainPack(
  name: string
): (typeof DOMAIN_PACKS)[keyof typeof DOMAIN_PACKS] | undefined {
  return DOMAIN_PACKS[name as keyof typeof DOMAIN_PACKS];
}

/** Get all domain packs. */
export function getAllDomainPacks(): typeof DOMAIN_PACKS {
  return DOMAIN_PACKS;
}
