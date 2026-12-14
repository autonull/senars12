/**
 * RuntimeInstance — the composition root's per-instance bundle (TODO15 §1.5/S1.3).
 *
 * One instance owns its registries: faculties, oracles, gates, contracts,
 * thread scopes, codecs, and the deterministic Env (clock/rng/ids).
 * No module-scope singletons are consulted — two instances in one process
 * share nothing, which shadow validation, profile cells, and the federation
 * exchange (§1.11) all rely on. Every part is injectable for tests and for
 * composition roots that wire their own configured registries.
 */
import { randomUUID } from 'node:crypto';
import { CommandRegistry } from '@senars/commands/registry';
import { createCodecRegistry, type CodecRegistry } from '@senars/codec/Codec';
import { ConnectionManager } from '@senars/io/connection-manager';
import type { MeasurementPort } from '@senars/kernel/measurement';
import { createTelemetryMeasurement } from '@senars/governance/telemetry';
import { createLensRegistry, type LensRegistry } from './lens-registry';
import { createFacultyRegistry, type FacultyRegistry } from '@senars/faculties/specs';
import { createGateRegistry, type GateRegistry } from '@senars/governance/gates/GateRegistry';
import { createEnv, type Env, type TimestampMs } from '@senars/kernel/env';
import { ThreadScope } from '@senars/kernel/thread-scope';
import { createContractRegistry, type ContractRegistry } from '@senars/loop/contract';
import { createStandardOracleRegistry, type OracleRegistry } from '@senars/oracles/oracle';
import { CycleTrace } from '@senars/proposal/cycle-trace';
import type { OraclePinStore } from '@senars/oracles/pins';

export interface RuntimeInstance {
  /** Deterministic environment (clock/rng/ids + the instance's registries). */
  readonly env: Env;
  readonly faculties: FacultyRegistry;
  readonly oracles: OracleRegistry;
  readonly gates: GateRegistry;
  readonly contracts: ContractRegistry;
  readonly threadScope: ThreadScope;
  readonly codecs: CodecRegistry;
  /** Instance cycle telemetry (C12): stage regions recorded by this instance's cycles. */
  readonly cycleTrace: CycleTrace;
  /** Instance command surface (C36): slash/dot commands registered here, not on module state. */
  readonly commands: CommandRegistry;
  /** Instance bot transports (C36): connection factories + live connections. */
  readonly connections: ConnectionManager;
  /** Instance measurement plane (C57): gates record here; probes are per-instance. */
  readonly measurement: MeasurementPort;
  /** Instance named log filters (C48): lenses for auditor/UI views over the log. */
  readonly lenses: LensRegistry;
  /** Owning instance identity (federation §1.11: seq is instance-local). */
  readonly instanceId: string;
}

export interface RuntimeInstanceOptions {
  /** Deterministic RNG seed (default: the deterministic default seed). */
  seed?: number;
  initialTime?: TimestampMs;
  /** LM service for the standard oracle registry (null/absent = no LM oracles). */
  lmService?: Parameters<typeof createStandardOracleRegistry>[0];
  pinStore?: OraclePinStore;
  faculties?: FacultyRegistry;
  oracles?: OracleRegistry;
  gates?: GateRegistry;
  contracts?: ContractRegistry;
  threadScope?: ThreadScope;
  codecs?: CodecRegistry;
  cycleTrace?: CycleTrace;
  commands?: CommandRegistry;
  connections?: ConnectionManager;
  measurement?: MeasurementPort;
  lenses?: LensRegistry;
  /** Explicit instance id (default: minted from the instance env's id generator). */
  instanceId?: string;
}

/** Assemble one isolated runtime instance from factories (or injected parts). */
export function createRuntimeInstance(options: RuntimeInstanceOptions = {}): RuntimeInstance {
  const measurement = options.measurement ?? createTelemetryMeasurement();
  const faculties = options.faculties ?? createFacultyRegistry();
  const oracles =
    options.oracles ??
    createStandardOracleRegistry(options.lmService ?? null, options.pinStore);
  const env = createEnv({
    seed: options.seed,
    initialTime: options.initialTime,
    oracles,
    faculties,
  });
  return {
    env,
    // Seeded instances mint deterministically (replay); unseeded instances
    // get a process-unique id (the fixed default seed would collide).
    instanceId: options.instanceId ?? (options.seed !== undefined ? env.ids.uuid() : randomUUID()),
    faculties,
    oracles,
    gates: options.gates ?? createGateRegistry(measurement),
    contracts: options.contracts ?? createContractRegistry(),
    threadScope: options.threadScope ?? new ThreadScope(),
    codecs: options.codecs ?? createCodecRegistry(),
    cycleTrace: options.cycleTrace ?? new CycleTrace(),
    commands: options.commands ?? new CommandRegistry(),
    connections: options.connections ?? new ConnectionManager(),
    measurement,
    lenses: options.lenses ?? createLensRegistry(),
  };
}
