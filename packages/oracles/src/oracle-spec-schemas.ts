/**
 * Oracle Spec Schemas — Zod input/output contracts for declarative oracle specs.
 */

import { z } from 'zod';
import {
  nonEmpty,
  nonNegativeInt,
  positiveInt,
  temperature,
  unitInterval,
} from '@senars/config/boundary';

/** Input schema for LM text generation. */
export const LmGenerateInput = z
  .object({
    prompt: nonEmpty,
    systemPrompt: z.string().optional(),
    temperature: temperature.optional(),
    maxTokens: positiveInt.optional(),
    stopSequences: z.array(z.string()).optional(),
    seed: z.number().int().optional(),
  })
  .strict();

/** Output schema for LM text generation. */
export const LmGenerateOutput = z
  .object({
    text: z.string(),
    usage: z
      .object({
        promptTokens: nonNegativeInt,
        completionTokens: nonNegativeInt,
        totalTokens: nonNegativeInt,
      })
      .optional(),
    finishReason: z.enum(['stop', 'length', 'content_filter', 'tool_calls', 'error']).optional(),
  })
  .strict();

/** Input schema for LM embedding. */
export const LmEmbedInput = z
  .object({
    texts: z.array(nonEmpty).min(1),
    model: z.string().optional(),
  })
  .strict();

/** Output schema for LM embedding. */
export const LmEmbedOutput = z
  .object({
    embeddings: z.array(z.array(z.number())),
    usage: z
      .object({
        promptTokens: nonNegativeInt,
        totalTokens: nonNegativeInt,
      })
      .optional(),
  })
  .strict();

/** Input schema for engine Z3. */
export const Z3Input = z
  .object({
    smtLib: nonEmpty,
    timeoutMs: positiveInt.optional(),
  })
  .strict();

/** Output schema for engine Z3. */
export const Z3Output = z
  .object({
    result: z.enum(['sat', 'unsat', 'unknown']),
    model: z.record(z.string(), z.unknown()).optional(),
    proof: z.string().optional(),
    timeMs: nonNegativeInt,
  })
  .strict();

/** Input schema for semantic retrieval. */
export const RetrievalInput = z
  .object({
    query: nonEmpty,
    topK: positiveInt.optional(),
    mode: z.enum(['vector', 'keyword', 'hybrid']).optional(),
    filter: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

/** Output schema for semantic retrieval. */
export const RetrievalOutput = z
  .object({
    results: z.array(
      z.object({
        id: nonEmpty,
        score: unitInterval,
        content: z.string(),
        metadata: z.record(z.string(), z.unknown()).optional(),
      })
    ),
  })
  .strict();

/** Input schema for formalization narsese. */
export const FormalizationNarseseInput = z
  .object({
    text: nonEmpty,
    context: z.string().optional(),
  })
  .strict();

/** Output schema for formalization narsese. */
export const FormalizationNarseseOutput = z
  .object({
    term: nonEmpty,
    confidence: unitInterval,
  })
  .strict();

/** Input schema for formalization prolog. */
export const FormalizationPrologInput = z
  .object({
    text: nonEmpty,
    context: z.string().optional(),
  })
  .strict();

/** Output schema for formalization prolog. */
export const FormalizationPrologOutput = z
  .object({
    clauses: z.array(nonEmpty),
  })
  .strict();

/** Input schema for distillation train. */
export const DistillationTrainInput = z
  .object({
    dataset: z.array(
      z.object({
        input: z.string(),
        output: z.string(),
      })
    ),
    epochs: positiveInt.optional(),
  })
  .strict();

/** Output schema for distillation train. */
export const DistillationTrainOutput = z
  .object({
    modelPath: z.string(),
    metrics: z.object({
      loss: z.number(),
      accuracy: unitInterval,
    }),
  })
  .strict();

/** Input schema for distillation predict. */
export const DistillationPredictInput = z
  .object({
    input: nonEmpty,
    modelPath: z.string(),
  })
  .strict();

/** Output schema for distillation predict. */
export const DistillationPredictOutput = z
  .object({
    output: z.string(),
    confidence: unitInterval,
  })
  .strict();

/** Input schema for GBNF generate. */
export const GbnfGenerateInput = z
  .object({
    grammar: nonEmpty,
    prompt: z.string().optional(),
    maxTokens: positiveInt.optional(),
  })
  .strict();

/** Output schema for GBNF generate. */
export const GbnfGenerateOutput = z
  .object({
    text: z.string(),
    valid: z.boolean(),
  })
  .strict();

/** Input schema for credit assignment evaluate. */
export const CreditAssignmentInput = z
  .object({
    derivationId: nonEmpty,
    premises: z.array(nonEmpty),
    conclusion: nonEmpty,
  })
  .strict();

/** Output schema for credit assignment evaluate. */
export const CreditAssignmentOutput = z
  .object({
    credit: unitInterval,
    breakdown: z.record(z.string(), z.number()),
  })
  .strict();

/** Input schema for cascade gates execute. */
export const CascadeGatesInput = z
  .object({
    gates: z.array(
      z.object({
        name: nonEmpty,
        condition: z.string(),
      })
    ),
    context: z.record(z.string(), z.unknown()),
  })
  .strict();

/** Output schema for cascade gates execute. */
export const CascadeGatesOutput = z
  .object({
    passed: z.boolean(),
    failedGates: z.array(nonEmpty),
    trace: z.array(
      z.object({
        gate: nonEmpty,
        result: z.boolean(),
        reason: z.string().optional(),
      })
    ),
  })
  .strict();

/** Input schema for learned head predict. */
export const LearnedHeadInput = z
  .object({
    features: z.array(z.number()),
    headId: nonEmpty,
  })
  .strict();

/** Output schema for learned head predict. */
export const LearnedHeadOutput = z
  .object({
    prediction: z.number(),
    confidence: unitInterval,
  })
  .strict();

/** Input schema for imagination simulate. */
export const ImaginationInput = z
  .object({
    state: z.record(z.string(), z.unknown()),
    horizon: positiveInt.optional(),
    numTrajectories: positiveInt.optional(),
  })
  .strict();

/** Output schema for imagination simulate. */
export const ImaginationOutput = z
  .object({
    trajectories: z.array(
      z.object({
        states: z.array(z.record(z.string(), z.unknown())),
        rewards: z.array(z.number()),
        totalReward: z.number(),
      })
    ),
  })
  .strict();

/** Input schema for engine clingo. */
export const ClingoInput = z
  .object({
    program: nonEmpty,
    timeoutMs: positiveInt.optional(),
  })
  .strict();

/** Output schema for engine clingo. */
export const ClingoOutput = z
  .object({
    result: z.enum(['sat', 'unsat', 'unknown']),
    models: z.array(z.record(z.string(), z.unknown())).optional(),
    timeMs: nonNegativeInt,
  })
  .strict();

/** Input schema for engine minisat. */
export const MinisatInput = z
  .object({
    cnf: nonEmpty,
    timeoutMs: positiveInt.optional(),
  })
  .strict();

/** Output schema for engine minisat. */
export const MinisatOutput = z
  .object({
    result: z.enum(['sat', 'unsat', 'unknown']),
    model: z.array(z.number().int()).optional(),
    timeMs: nonNegativeInt,
  })
  .strict();

/** Input schema for engine tau-prolog. */
export const TauPrologInput = z
  .object({
    program: nonEmpty,
    query: nonEmpty,
    timeoutMs: positiveInt.optional(),
  })
  .strict();

/** Output schema for engine tau-prolog. */
export const TauPrologOutput = z
  .object({
    solutions: z.array(z.record(z.string(), z.unknown())),
    timeMs: nonNegativeInt,
  })
  .strict();

/** All oracle specifications — single source of truth. */
