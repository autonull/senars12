/**
 * Oracle Spec Table — declarative oracle configurations.
 *
 * Provider-variant config templates as data, keyed by spec id; every
 * entry's `operation` is a declared gateway operation (oracle.ts).
 * New oracle = 1 spec entry. Auto-generates configs and validation.
 */

import { z } from 'zod';
import {
  nonEmpty,
  nonNegativeInt,
  positiveInt,
  temperature,
  unitInterval,
} from '@senars/config/boundary';
import { SenarsError } from '@senars/errors/senars-error';
import type { OracleOperation } from './oracle';
import {
  LmGenerateInput,
  LmGenerateOutput,
  LmEmbedInput,
  LmEmbedOutput,
  Z3Input,
  Z3Output,
  RetrievalInput,
  RetrievalOutput,
  FormalizationNarseseInput,
  FormalizationNarseseOutput,
  FormalizationPrologInput,
  FormalizationPrologOutput,
  DistillationTrainInput,
  DistillationTrainOutput,
  DistillationPredictInput,
  DistillationPredictOutput,
  GbnfGenerateInput,
  GbnfGenerateOutput,
  CreditAssignmentInput,
  CreditAssignmentOutput,
  CascadeGatesInput,
  CascadeGatesOutput,
  LearnedHeadInput,
  LearnedHeadOutput,
  ImaginationInput,
  ImaginationOutput,
  ClingoInput,
  ClingoOutput,
  MinisatInput,
  MinisatOutput,
  TauPrologInput,
  TauPrologOutput,
} from './oracle-spec-schemas';

export type OracleProvider =
  | 'openai'
  | 'anthropic'
  | 'llamacpp'
  | 'z3'
  | 'clingo'
  | 'minisat'
  | 'tau-prolog'
  | 'custom';

// One operation vocabulary (TODO17 S3): the gateway list in oracle.ts is the
// single declaration; spec entries name declared operations only. The S2
// tripwire pinned 13 legacy names with no declared entry — each is remapped
// to its nearest declared operation at its spec entry below, and the
// fictional 'lemma-promotion.score' spec (no gateway operation exists) is
// deleted rather than remapped.
export type { OracleOperation } from './oracle';

export interface OracleSpec {
  /** Unique operation identifier (e.g., 'lm.generateText') */
  operation: OracleOperation;
  /** Provider name */
  provider: OracleProvider;
  /** Human-readable name */
  name: string;
  /** Description of what this oracle does */
  description: string;
  /** Input schema (Zod) */
  inputSchema: z.ZodSchema<any>;
  /** Output schema (Zod) */
  outputSchema: z.ZodSchema<any>;
  /** Default configuration */
  defaultConfig?: Record<string, unknown>;
  /** Required environment variables */
  requiredEnv?: string[];
  /** Optional: cost per call (milli-dollars) */
  costMilli?: number;
  /** Optional: max latency budget (ms) */
  maxLatencyMs?: number;
  /** Optional: whether this oracle can run offline */
  offlineCapable?: boolean;
}

export const ORACLE_SPECS: Record<string, OracleSpec> = {
  'lm.generateText': {
    operation: 'lm.generateText',
    provider: 'openai',
    name: 'LM Text Generation',
    description: 'Generate text using an LM provider (OpenAI, Anthropic, llama.cpp)',
    inputSchema: LmGenerateInput,
    outputSchema: LmGenerateOutput,
    defaultConfig: { temperature: 0.7, maxTokens: 2048 },
    requiredEnv: ['OPENAI_API_KEY'],
    costMilli: 500,
    maxLatencyMs: 30000,
    offlineCapable: false,
  },
  'lm.generateText.llamacpp': {
    operation: 'lm.generateText',
    provider: 'llamacpp',
    name: 'LM Text Generation (llama.cpp)',
    description: 'Generate text using local llama.cpp',
    inputSchema: LmGenerateInput,
    outputSchema: LmGenerateOutput,
    defaultConfig: { temperature: 0.7, maxTokens: 2048 },
    requiredEnv: ['LM_LLAMACPP_MODEL'],
    costMilli: 0,
    maxLatencyMs: 60000,
    offlineCapable: true,
  },
  'lm.embed': {
    operation: 'embedding.generate',
    provider: 'openai',
    name: 'LM Embeddings',
    description: 'Generate embeddings using OpenAI',
    inputSchema: LmEmbedInput,
    outputSchema: LmEmbedOutput,
    defaultConfig: { model: 'text-embedding-3-small' },
    requiredEnv: ['OPENAI_API_KEY'],
    costMilli: 100,
    maxLatencyMs: 10000,
    offlineCapable: false,
  },
  'lm.embed.llamacpp': {
    operation: 'embedding.generate',
    provider: 'llamacpp',
    name: 'LM Embeddings (llama.cpp)',
    description: 'Generate embeddings using local llama.cpp',
    inputSchema: LmEmbedInput,
    outputSchema: LmEmbedOutput,
    defaultConfig: {},
    requiredEnv: ['LM_LLAMACPP_MODEL'],
    costMilli: 0,
    maxLatencyMs: 30000,
    offlineCapable: true,
  },
  'engine.z3': {
    operation: 'engine.z3',
    provider: 'z3',
    name: 'Z3 SMT Solver',
    description: 'Solve SMT constraints using Z3',
    inputSchema: Z3Input,
    outputSchema: Z3Output,
    defaultConfig: { timeoutMs: 30000 },
    costMilli: 0,
    maxLatencyMs: 30000,
    offlineCapable: true,
  },
  'engine.clingo': {
    operation: 'engine.clingo',
    provider: 'clingo',
    name: 'Clingo ASP Solver',
    description: 'Solve Answer Set Programming problems using Clingo',
    inputSchema: ClingoInput,
    outputSchema: ClingoOutput,
    defaultConfig: { timeoutMs: 30000 },
    costMilli: 0,
    maxLatencyMs: 30000,
    offlineCapable: true,
  },
  'engine.minisat': {
    operation: 'engine.minisat',
    provider: 'minisat',
    name: 'MiniSat SAT Solver',
    description: 'Solve SAT problems using MiniSat',
    inputSchema: MinisatInput,
    outputSchema: MinisatOutput,
    defaultConfig: { timeoutMs: 30000 },
    costMilli: 0,
    maxLatencyMs: 30000,
    offlineCapable: true,
  },
  'engine.tau-prolog': {
    operation: 'engine.tau-prolog',
    provider: 'tau-prolog',
    name: 'Tau Prolog Engine',
    description: 'Execute Prolog queries using Tau Prolog',
    inputSchema: TauPrologInput,
    outputSchema: TauPrologOutput,
    defaultConfig: { timeoutMs: 30000 },
    costMilli: 0,
    maxLatencyMs: 30000,
    offlineCapable: true,
  },
  'retrieval.semantic': {
    operation: 'retrieval.query',
    provider: 'custom',
    name: 'Semantic Retrieval',
    description: 'Retrieve relevant documents using semantic similarity',
    inputSchema: RetrievalInput,
    outputSchema: RetrievalOutput,
    defaultConfig: { topK: 10, mode: 'vector' },
    costMilli: 0,
    maxLatencyMs: 5000,
    offlineCapable: true,
  },
  'retrieval.keyword': {
    operation: 'retrieval.query',
    provider: 'custom',
    name: 'Keyword Retrieval',
    description: 'Retrieve relevant documents using keyword matching',
    inputSchema: RetrievalInput,
    outputSchema: RetrievalOutput,
    defaultConfig: { topK: 10, mode: 'keyword' },
    costMilli: 0,
    maxLatencyMs: 1000,
    offlineCapable: true,
  },
  'formalization.narsese': {
    operation: 'formalization.nlToFormal',
    provider: 'custom',
    name: 'Narsese Formalization',
    description: 'Convert natural language to Narsese',
    inputSchema: FormalizationNarseseInput,
    outputSchema: FormalizationNarseseOutput,
    defaultConfig: {},
    costMilli: 0,
    maxLatencyMs: 5000,
    offlineCapable: true,
  },
  'formalization.prolog': {
    operation: 'formalization.nlToFormal',
    provider: 'custom',
    name: 'Prolog Formalization',
    description: 'Convert natural language to Prolog',
    inputSchema: FormalizationPrologInput,
    outputSchema: FormalizationPrologOutput,
    defaultConfig: {},
    costMilli: 0,
    maxLatencyMs: 5000,
    offlineCapable: true,
  },
  'distillation.train': {
    operation: 'distillation.fitCalibration',
    provider: 'custom',
    name: 'Distillation Training',
    description: 'Train a distilled model from teacher predictions',
    inputSchema: DistillationTrainInput,
    outputSchema: DistillationTrainOutput,
    defaultConfig: { epochs: 10 },
    costMilli: 0,
    maxLatencyMs: 300000,
    offlineCapable: true,
  },
  'distillation.predict': {
    operation: 'learnedHead.evaluate',
    provider: 'custom',
    name: 'Distillation Prediction',
    description: 'Run inference with a distilled model',
    inputSchema: DistillationPredictInput,
    outputSchema: DistillationPredictOutput,
    defaultConfig: {},
    costMilli: 0,
    maxLatencyMs: 1000,
    offlineCapable: true,
  },
  'gbnf.generate': {
    operation: 'gbnf.generateGrammar',
    provider: 'custom',
    name: 'GBNF Grammar Generation',
    description: 'Generate text constrained by a GBNF grammar',
    inputSchema: GbnfGenerateInput,
    outputSchema: GbnfGenerateOutput,
    defaultConfig: { maxTokens: 512 },
    costMilli: 0,
    maxLatencyMs: 10000,
    offlineCapable: true,
  },
  'credit-assignment.evaluate': {
    operation: 'creditAssignment.mcReturn',
    provider: 'custom',
    name: 'Credit Assignment Evaluation',
    description: 'Evaluate credit assignment for a derivation',
    inputSchema: CreditAssignmentInput,
    outputSchema: CreditAssignmentOutput,
    defaultConfig: {},
    costMilli: 0,
    maxLatencyMs: 1000,
    offlineCapable: true,
  },
  'cascade-gates.execute': {
    operation: 'cascade.groundedness',
    provider: 'custom',
    name: 'Cascade Gates Execution',
    description: 'Execute a cascade of gates for decision making',
    inputSchema: CascadeGatesInput,
    outputSchema: CascadeGatesOutput,
    defaultConfig: {},
    costMilli: 0,
    maxLatencyMs: 5000,
    offlineCapable: true,
  },
  'learned-head.predict': {
    operation: 'learnedHead.evaluate',
    provider: 'custom',
    name: 'Learned Head Prediction',
    description: 'Run prediction with a learned head',
    inputSchema: LearnedHeadInput,
    outputSchema: LearnedHeadOutput,
    defaultConfig: {},
    costMilli: 0,
    maxLatencyMs: 1000,
    offlineCapable: true,
  },
  'imagination.simulate': {
    operation: 'imagination.run',
    provider: 'custom',
    name: 'Imagination Simulation',
    description: 'Simulate future trajectories using imagination',
    inputSchema: ImaginationInput,
    outputSchema: ImaginationOutput,
    defaultConfig: { horizon: 10, numTrajectories: 5 },
    costMilli: 0,
    maxLatencyMs: 30000,
    offlineCapable: true,
  },
  // No 'lemma-promotion.score' spec: no declared gateway operation exists
  // for lemma scoring (LemmaPromotionManager.promote is internal, not
  // oracle-callable); the S2 fictional entry was deleted in S3, not remapped.
};

/** Create a validated oracle config from a spec with optional overrides. */
export function createOracleConfig(
  specKey: string,
  overrides?: Record<string, unknown>
): OracleSpec & { config: Record<string, unknown> } {
  const spec = ORACLE_SPECS[specKey];
  if (!spec) {
    throw new SenarsError(`Unknown oracle spec: ${specKey}`, 'VALIDATION_ERROR');
  }
  return {
    ...spec,
    config: { ...spec.defaultConfig, ...overrides },
  };
}

/** Get all specs for a given operation (e.g., all 'lm.generateText' providers). */
export function getSpecsByOperation(operation: OracleOperation): OracleSpec[] {
  return Object.values(ORACLE_SPECS).filter((s) => s.operation === operation);
}

/** Get all specs for a given provider. */
export function getSpecsByProvider(provider: OracleProvider): OracleSpec[] {
  return Object.values(ORACLE_SPECS).filter((s) => s.provider === provider);
}

/** Validate an oracle config against its spec. */
export function validateOracleConfig(specKey: string, config: unknown): void {
  const spec = ORACLE_SPECS[specKey];
  if (!spec) {
    throw new SenarsError(`Unknown oracle spec: ${specKey}`, 'VALIDATION_ERROR');
  }
  spec.inputSchema.parse(config);
}
