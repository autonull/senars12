/** Faculty engine output shaping, prompting, and input hashing. */

import { createHash } from 'crypto';
import type { OracleOutput } from '@senars/oracles/oracle';
import type { FacultyInput, FacultyOutput, FacultySpec } from './specs';
import { applyBindings, asTerm } from './faculty-prolog';

/** Parse oracle output into faculty output. */
export const parseOracleOutput = <T>(
  oracleOutput: OracleOutput,
  spec: FacultySpec,
  oracleArgs: unknown[],
  input?: FacultyInput
): FacultyOutput<T> => {
  // Tau-Prolog engine results carry solutions, not faculty conclusions:
  // translate each solution into a conclusion term by applying its
  // bindings to the primary (query) term. A failed query yields no
  // conclusions — never a fabricated one.
  let result = oracleOutput.value as T;
  if (spec.oracleOperation === 'engine.tau-prolog') {
    const value = oracleOutput.value as
      | { success?: unknown; solutions?: Array<{ bindings?: Record<string, unknown> }> }
      | null;
    const primary = input ? asTerm(input.primary) : undefined;
    const inferenceType = input?.context?.metadata?.inferenceType;
    const conclusions =
      value?.success === true && Array.isArray(value.solutions)
        ? value.solutions.map((solution) => ({
            term: primary
              ? applyBindings(primary, solution.bindings ?? {})
              : undefined,
            bindings: solution.bindings ?? {},
            inferenceType: typeof inferenceType === 'string' ? inferenceType : 'deduction',
          }))
        : [];
    result = { conclusions } as T;
  }
  // Confidence: the oracle value's own claim when present, else neutral 0.5
  // (unknown) — never an invented evidence strength.
  const claimed = (oracleOutput.value as { confidence?: unknown } | null)?.confidence;
  const confidence =
    typeof claimed === 'number' && Number.isFinite(claimed)
      ? Math.min(1, Math.max(0, claimed))
      : 0.5;
  return {
    faculty: spec.name,
    result,
    confidence,
    evidence: [
      {
        source: 'oracle',
        description: `Oracle ${spec.oracleOperation} result`,
        strength: confidence,
        oracleCallId: oracleOutput.meta.callId,
      },
    ],
    fallbackUsed: false,
    durationMs: oracleOutput.meta.durationMs,
  };
}

/** Hash faculty input for pinning. */
export const hashInput = (input: FacultyInput): string => {
  const json = JSON.stringify(
    {
      faculty: input.faculty,
      primary: input.primary?.toString(),
      secondary: input.secondary?.toString(),
      context: input.context,
    },
    (_, v) => (typeof v === 'bigint' ? v.toString() : v)
  );
  return createHash('sha256').update(json).digest('hex').substring(0, 32);
}

/** Build prompt for LM oracles. */
export const buildPrompt = (input: FacultyInput, spec: FacultySpec): string => {
  const { primary, secondary, context } = input;
  const primaryStr = primary.toString();
  const secondaryStr = secondary?.toString() ?? '';

  // Faculty-specific prompt templates
  const templates: Record<string, string> = {
    grounding: `Find concrete referents for: ${primaryStr}`,
    abduction: `Generate hypotheses explaining: ${primaryStr}`,
    induction: `Induce general pattern from: ${primaryStr} with examples: ${secondaryStr}`,
    analogy: `Find analogies between: ${primaryStr} and ${secondaryStr}`,
    evaluation: `Evaluate outcome: ${primaryStr} against goal: ${secondaryStr}`,
    communication:
      context?.metadata?.direction === 'to-natural'
        ? `Translate to natural language: ${primaryStr}`
        : `Translate to Narsese: ${primaryStr}`,
    planning: `Decompose goal into plan: ${primaryStr}`,
  };

  return templates[spec.name] ?? `Process: ${primaryStr}`;
}
