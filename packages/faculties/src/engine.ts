/**
 * Faculty Engine — executes faculty invocations through the oracle seam.
 */

import { createHash } from 'crypto';
import { ORACLE_OP_TABLE } from '@senars/generated';
import { SenarsError } from '@senars/errors/senars-error';
import type { Clock, IDGenerator } from '@senars/kernel/env';
import { DeterministicClock, DeterministicIDGenerator, DeterministicRNG } from '@senars/kernel/env';
import type { ILMService } from '@senars/lm/interfaces';
import type { Oracle, OracleInput, OracleOutput, OracleRegistry } from '@senars/oracles/oracle';
import { createOracleRegistry, createStandardOracleRegistry } from '@senars/oracles/oracle';
import type { OraclePinStore } from '@senars/oracles/pins';
import {
  TermOp,
  termInterner,
  type CompoundTerm,
  type Term,
  type VariableTerm,
} from '@senars/terms/kernel-terms/intern';
import type {
  FacultyInput,
  FacultyOracleMeta,
  FacultyOutput,
  FacultyRegistry,
  FacultySpec,
} from './specs';
import { createFacultyRegistry } from './specs';
import {
  defaultManifests,
  degradeChain,
  resolveBinding,
  type BindingDecision,
  type FacultyManifest,
} from './manifest';

import {
  applyBindings,
  asTerm,
  flattenConjunction,
  termToProlog,
} from './faculty-prolog';

import { buildPrompt, hashInput, parseOracleOutput } from './faculty-output';
import type {
  FacultyEngineConfig,
  FacultyEngineStats,
  FacultyInvocationContext,
} from './faculty-engine-types';

export type {
  FacultyEngineConfig,
  FacultyEngineStats,
  FacultyInvocationContext,
} from './faculty-engine-types';

export class FacultyEngine {
  private registry: FacultyRegistry;
  private oracles: OracleRegistry;
  private clock: Clock;
  private ids: IDGenerator;
  private pinStore: OraclePinStore | null;
  private defaultTimeoutMs: number;
  private enableFallback: boolean;
  private telemetry: boolean;
  private readonly configuredManifests?: readonly FacultyManifest[];
  private isReplay = false;

  private stats: FacultyEngineStats = {
    totalInvocations: 0,
    successfulInvocations: 0,
    failedInvocations: 0,
    fallbackInvocations: 0,
    pinnedInvocations: 0,
    totalDurationMs: 0,
    byFaculty: {},
  };

  private telemetryCallbacks: Array<
    (context: FacultyInvocationContext, output: FacultyOutput) => void
  > = [];

  constructor(config: FacultyEngineConfig = {}) {
    this.registry = config.registry ?? createFacultyRegistry();
    this.oracles =
      config.oracles ?? createStandardOracleRegistry(config.lmService as any, config.pinStore);
    this.clock = config.clock ?? new DeterministicClock();
    this.ids = config.ids ?? new DeterministicIDGenerator(new DeterministicRNG());
    this.pinStore = config.pinStore ?? null;
    this.defaultTimeoutMs = config.defaultTimeoutMs ?? 30000;
    this.enableFallback = config.enableFallback ?? true;
    this.telemetry = config.telemetry ?? true;
    this.configuredManifests = config.manifests;
  }

  /** Manifests for binding: configured, else one core manifest per registered spec. */
  private manifestsList(): readonly FacultyManifest[] {
    return this.configuredManifests ?? defaultManifests(this.registry.getAll());
  }

  /** Oracle-as-effect descriptor from the genome op table (unknown ops refuse kind). */
  private effectOf(operation: string): { kind: string; evidenceKind: string; egress: string; budgetDims: readonly string[] } {
    const row = (ORACLE_OP_TABLE as Record<string, { evidenceKind: string; egress: string; budgetDims: readonly string[] }>)[operation];
    return {
      kind: `oracle:${operation}`,
      evidenceKind: row?.evidenceKind ?? 'unknown',
      egress: row?.egress ?? 'none',
      budgetDims: row?.budgetDims ?? [],
    };
  }

  /** Set the pin store. */
  setPinStore(store: OraclePinStore): void {
    this.pinStore = store;
  }

  /** Enable/disable replay mode. */
  setReplayMode(replay: boolean): void {
    this.isReplay = replay;
  }

  /** Add a telemetry callback. */
  onTelemetry(callback: (context: FacultyInvocationContext, output: FacultyOutput) => void): void {
    this.telemetryCallbacks.push(callback);
  }

  /** Invoke a faculty. */
  async invoke<T = unknown>(input: FacultyInput): Promise<FacultyOutput<T>> {
    const invocationId = this.ids.uuid();
    const startTs = this.clock.now();
    const facultyName = input.faculty;

    const spec = this.registry.get(facultyName);
    if (!spec) {
      throw new SenarsError(`Faculty ${facultyName} not registered`, 'OPERATION_ERROR');
    }

    if (!spec.enabled) {
      throw new SenarsError(`Faculty ${facultyName} is disabled`, 'OPERATION_ERROR');
    }

    // Binding fold (S3.1): the recorded decision; unbound capability refuses here.
    const decision = resolveBinding(facultyName, this.manifestsList());
    let producingManifestId = decision.manifestId;
    let degradedFrom: string | undefined;

    // Get oracle for this faculty to extract provider/version for pinning
    const oracle = this.oracles.get(spec.oracleOperation);
    const provider = oracle?.provider ?? 'unknown';
    const version = oracle?.version;

    const context: FacultyInvocationContext = {
      invocationId,
      faculty: facultyName,
      input,
      startTs,
      binding: decision,
    };

    this.stats.totalInvocations++;
    this.initFacultyStats(facultyName);
    const facultyStats = this.stats.byFaculty[facultyName]!;
    facultyStats.calls++;

    let output: FacultyOutput<T>;
    let fallbackUsed = false;

    try {
      // Build oracle input first (needed for pinning)
      const oracleInput = this.buildOracleInput(input, spec);

      // Check pin store first if in replay mode
      if (this.isReplay && this.pinStore) {
        const pinned = await this.pinStore.getPin(
          spec.oracleOperation,
          oracleInput.args,
          provider,
          version,
          oracleInput.context
        );
        if (pinned !== null) {
          this.stats.pinnedInvocations++;
          this.stats.successfulInvocations++;
          facultyStats.successes++;
          output = pinned as FacultyOutput<T>;
          output.fallbackUsed = false;
          output.oracleMeta = {
            ...output.oracleMeta,
            manifestId: decision.manifestId,
            effect: this.effectOf(spec.oracleOperation),
          } as FacultyOracleMeta;
          this.emitTelemetry(context, output);
          return output;
        }
      }

      // Invoke through oracle
      output = await this.invokeThroughOracle<T>(input, spec, context, oracleInput);
      this.stats.successfulInvocations++;
      facultyStats.successes++;

      // Pin the result if not in replay mode
      if (!this.isReplay && this.pinStore) {
        const queryDigest = this.pinStore.hashInput(oracleInput.args);
        await this.pinStore.pin(
          spec.oracleOperation,
          queryDigest,
          provider,
          version,
          oracleInput.context,
          output
        );
      }
    } catch (error) {
      this.stats.failedInvocations++;
      facultyStats.calls--; // Don't count failed as call for avg

      if (this.enableFallback) {
        // Degrade along the binding chain (S3.1): each hop's spec fallback is
        // the terminal manifestation; exhaustion rethrows the original error.
        const chain = degradeChain(decision, this.manifestsList());
        let degradedOutput: FacultyOutput<T> | undefined;
        for (const [index, manifest] of chain.entries()) {
          const targetSpec = this.registry.get(manifest.provides);
          if (!targetSpec?.fallback) continue;
          this.stats.fallbackInvocations++;
          facultyStats.fallbacks++;
          try {
            const fallbackOutput = await targetSpec.fallback(input);
            if (fallbackOutput) {
              degradedOutput = {
                ...fallbackOutput,
                fallbackUsed: true,
                faculty: facultyName,
              } as FacultyOutput<T>;
              producingManifestId = manifest.id;
              degradedFrom = index > 0 ? decision.manifestId : undefined;
              break;
            }
          } catch {
            // Next hop in the degrade chain.
          }
        }
        if (degradedOutput) {
          output = degradedOutput;
          fallbackUsed = true;
          this.stats.successfulInvocations++; // Fallback success counts as success
          facultyStats.successes++;
        } else {
          throw error;
        }
      } else {
        throw error;
      }
    } finally {
      const durationMs = this.clock.now() - startTs;
      this.stats.totalDurationMs += durationMs;
      this.updateFacultyAvgDuration(facultyName, durationMs);
    }

    output.fallbackUsed = fallbackUsed;
    output.oracleMeta = {
      ...output.oracleMeta,
      manifestId: producingManifestId,
      degradedFrom,
      effect: this.effectOf(spec.oracleOperation),
    } as FacultyOracleMeta;
    this.emitTelemetry(context, output);
    return output;
  }

  /** Invoke a faculty through the oracle. */
  private async invokeThroughOracle<T>(
    input: FacultyInput,
    spec: FacultySpec,
    context: FacultyInvocationContext,
    oracleInput: OracleInput
  ): Promise<FacultyOutput<T>> {
    const oracle = this.oracles.get(spec.oracleOperation);
    if (!oracle) {
      throw new SenarsError(`No oracle registered for ${spec.oracleOperation}`, 'OPERATION_ERROR');
    }

    const oracleOutput = await oracle.call(oracleInput);

    // Parse oracle output into faculty output
    const facultyOutput = parseOracleOutput<T>(oracleOutput, spec, oracleInput.args, input);

    // Attach oracle metadata
    facultyOutput.oracleMeta = {
      operation: spec.oracleOperation,
      callId: oracleOutput.meta.callId,
      provider: oracleOutput.meta.provider,
      pinned: oracleOutput.meta.pinned,
      durationMs: oracleOutput.meta.durationMs,
    };

    return facultyOutput;
  }

  /** Build oracle input from faculty input. */
  private buildOracleInput(input: FacultyInput, spec: FacultySpec): OracleInput {
    const { primary, secondary, context } = input;

    switch (spec.oracleOperation) {
      case 'lm.generateText': {
        const prompt = buildPrompt(input, spec);
        return {
          operation: 'lm.generateText',
          args: [prompt, { task: 'quality', temperature: 0.3 }],
        };
      }
      case 'lm.generateObject': {
        const prompt = buildPrompt(input, spec);
        // Schema would be derived from spec.outputSchema
        return {
          operation: 'lm.generateObject',
          args: [prompt, {}, { task: 'structured', temperature: 0.3 }],
        };
      }
      case 'retrieval.query': {
        const query = primary.toString();
        return {
          operation: 'retrieval.query',
          args: [
            query,
            { topK: context?.maxResults ?? 10, threshold: context?.confidenceThreshold ?? 0.7 },
          ],
        };
      }
      case 'engine.z3': {
        const script = this.buildZ3Script(input, spec);
        return {
          operation: 'engine.z3',
          args: [script, { timeoutMs: spec.timeoutMs }],
        };
      }
      case 'engine.clingo': {
        const program = this.buildClingoProgram(input, spec);
        return {
          operation: 'engine.clingo',
          args: [program, { timeoutMs: spec.timeoutMs, format: 'json' }],
        };
      }
      case 'engine.tau-prolog': {
        const program = this.buildPrologProgram(input, spec);
        const query = this.buildPrologQuery(input, spec);
        return {
          operation: 'engine.tau-prolog',
          args: [program, query, { timeoutMs: spec.timeoutMs, maxSolutions: 10 }],
        };
      }
      case 'formalization.nlToFormal': {
        const text = primary.toString();
        const ctx = context as any;
        return {
          operation: 'formalization.nlToFormal',
          args: [text, ctx],
        };
      }
      case 'formalization.formalToNl': {
        const genInput = (context?.metadata?.generationInput as any) ?? {
          term: primary.toString(),
          direction: 'to-natural',
        };
        return {
          operation: 'formalization.formalToNl',
          args: [genInput],
        };
      }
      default:
        throw new SenarsError(
          `Unsupported oracle operation: ${spec.oracleOperation}`,
          'OPERATION_ERROR'
        );
    }
  }

  /** Engine-faculty program from invocation metadata — never fabricated. */
  private metadataProgram(input: FacultyInput, spec: FacultySpec, key: string): string {
    const program = input.context?.metadata?.[key];
    if (typeof program !== 'string' || program.length === 0) {
      throw new SenarsError(
        `Faculty ${spec.name} (${spec.oracleOperation}) requires context.metadata.${key} (program/script supplied by the caller)`,
        'OPERATION_ERROR'
      );
    }
    return program;
  }

  /** Build Z3 script from caller-supplied metadata. */
  private buildZ3Script(input: FacultyInput, spec: FacultySpec): string {
    return this.metadataProgram(input, spec, 'z3Script');
  }

  /** Build Clingo program from caller-supplied metadata. */
  private buildClingoProgram(input: FacultyInput, spec: FacultySpec): string {
    return this.metadataProgram(input, spec, 'clingoProgram');
  }

  /**
   * Build the Prolog program: caller-supplied `prologProgram` metadata
   * wins; otherwise derive facts from the secondary term (a conjunction
   * flattens to one fact per conjunct). With neither, refuse loud —
   * a program is never fabricated.
   */
  private buildPrologProgram(input: FacultyInput, spec: FacultySpec): string {
    const metadata = input.context?.metadata?.prologProgram;
    if (typeof metadata === 'string' && metadata.length > 0) return metadata;
    const secondary = input.secondary ? asTerm(input.secondary) : undefined;
    if (secondary) {
      return flattenConjunction(secondary)
        .map((fact) => `${termToProlog(fact)}.`)
        .join('\n');
    }
    return this.metadataProgram(input, spec, 'prologProgram');
  }

  /** Build the Prolog query: metadata wins, else derive from the primary term. */
  private buildPrologQuery(input: FacultyInput, spec: FacultySpec): string {
    const metadata = input.context?.metadata?.prologQuery;
    if (typeof metadata === 'string' && metadata.length > 0) return metadata;
    return termToProlog(asTerm(input.primary));
  }

  /** Initialize faculty stats. */
  private initFacultyStats(faculty: string): void {
    if (!this.stats.byFaculty[faculty]) {
      this.stats.byFaculty[faculty] = {
        calls: 0,
        successes: 0,
        fallbacks: 0,
        avgDurationMs: 0,
      };
    }
  }

  /** Update faculty average duration. */
  private updateFacultyAvgDuration(faculty: string, durationMs: number): void {
    const fs = this.stats.byFaculty[faculty];
    if (fs) {
      fs.avgDurationMs = (fs.avgDurationMs * (fs.calls - 1) + durationMs) / fs.calls;
    }
  }

  /** Emit telemetry. */
  private emitTelemetry(context: FacultyInvocationContext, output: FacultyOutput): void {
    if (!this.telemetry) return;
    for (const callback of this.telemetryCallbacks) {
      try {
        callback(context, output);
      } catch {
        // Ignore telemetry errors
      }
    }
  }

  /** Get engine statistics. */
  getStats(): FacultyEngineStats {
    return { ...this.stats };
  }

  /** Get available faculties. */
  getAvailableFaculties(): FacultySpec[] {
    return this.registry.getEnabled();
  }

  /** Check if a faculty is available. */
  hasFaculty(name: string): boolean {
    return this.registry.has(name as any);
  }
}

/** Create a faculty engine. */
export function createFacultyEngine(config?: FacultyEngineConfig): FacultyEngine {
  return new FacultyEngine(config);
}

/** Global faculty engine instance. */
export const facultyEngine = createFacultyEngine();

/** Convenience function to invoke a faculty. */
export async function invokeFaculty<T = unknown>(input: FacultyInput): Promise<FacultyOutput<T>> {
  return facultyEngine.invoke<T>(input);
}
