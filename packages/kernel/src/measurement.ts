/**
 * Kernel MeasurementPort — the one measurement plane (TODO15 §1.1/S3.2, C57).
 *
 * Sinks are facets behind this port: the Prometheus/OTel telemetry adapter
 * (production default), in-memory counting (tests, hermetic runs), or a
 * composite of both. Health is a facet too: `probe()` returns per-instance
 * integrity probes (the §4 subset composition roots register). Cycle-trace
 * telemetry (C12) feeds the same plane through the instance that owns both.
 *
 * Vocabulary is kernel-owned strings/booleans only — gate names and reasons
 * are loaded data, never generated-schema imports.
 */

/** One health/integrity probe outcome. */
export interface HealthProbeResult {
  readonly name: string;
  readonly healthy: boolean;
  readonly detail?: string;
}

/** A registered probe function (per-instance integrity checks). */
export type HealthProbe = () => Promise<HealthProbeResult>;

/** The unified measurement port. */
export interface MeasurementPort {
  /** Record one gate verdict (the telemetry fan-out's hot path). */
  recordGateDecision(
    gate: string,
    operation: string,
    granted: boolean,
    reason?: string,
    correlationId?: string | (() => string)
  ): void;
  recordSchemaPromotion(scope: string, count: number): void;
  recordHandover(): void;
  recordBagPressure(bag: string, pressure: number): void;
  /** Generic counter facet for subsystem metrics. */
  record(name: string, value: number, labels?: Readonly<Record<string, string>>): void;
  /** Run this instance's registered health/integrity probes. */
  probe(): Promise<readonly HealthProbeResult[]>;
}

/** A no-op measurement port (hermetic runs that must not fan out anywhere). */
export const NOOP_MEASUREMENT: MeasurementPort = {
  recordGateDecision: () => {},
  recordSchemaPromotion: () => {},
  recordHandover: () => {},
  recordBagPressure: () => {},
  record: () => {},
  probe: async () => [],
};

/** In-memory measurement: counts everything, probes what was registered. */
export class InMemoryMeasurement implements MeasurementPort {
  readonly gateDecisions: { gate: string; operation: string; granted: boolean; reason?: string }[] = [];
  readonly counters = new Map<string, number>();
  private readonly probes: HealthProbe[] = [];

  /** Register an integrity probe for this instance. */
  addProbe(probe: HealthProbe): void {
    this.probes.push(probe);
  }

  recordGateDecision(
    gate: string,
    operation: string,
    granted: boolean,
    reason?: string,
    correlationId?: string | (() => string)
  ): void {
    void correlationId;
    this.gateDecisions.push({ gate, operation, granted, reason });
    this.bump(`gate.decisions.${gate}`, 1, { decision: granted ? 'granted' : 'denied' });
    if (!granted && reason) this.bump(`gate.vetoes.${gate}`, 1, { reason });
  }

  recordSchemaPromotion(scope: string, count: number): void {
    this.bump('schema.promotions', count, { scope });
  }

  recordHandover(): void {
    this.bump('handovers', 1);
  }

  recordBagPressure(bag: string, pressure: number): void {
    this.counters.set(`bag.pressure.${bag}`, pressure);
  }

  record(name: string, value: number, labels?: Readonly<Record<string, string>>): void {
    this.bump(name, value, labels);
  }

  async probe(): Promise<readonly HealthProbeResult[]> {
    const results: HealthProbeResult[] = [];
    for (const probe of this.probes) results.push(await probe());
    return results;
  }

  private bump(name: string, value: number, labels?: Readonly<Record<string, string>>): void {
    const suffix = labels
      ? Object.entries(labels)
          .sort(([a], [b]) => (a < b ? -1 : 1))
          .map(([k, v]) => `${k}=${v}`)
          .join(',')
      : '';
    const key = suffix ? `${name}{${suffix}}` : name;
    this.counters.set(key, (this.counters.get(key) ?? 0) + value);
  }
}

/** Fan every call out to all ports; probes concatenate. */
export function compositeMeasurement(...ports: readonly MeasurementPort[]): MeasurementPort {
  return {
    recordGateDecision: (gate, operation, granted, reason, correlationId) => {
      for (const port of ports) port.recordGateDecision(gate, operation, granted, reason, correlationId);
    },
    recordSchemaPromotion: (scope, count) => {
      for (const port of ports) port.recordSchemaPromotion(scope, count);
    },
    recordHandover: () => {
      for (const port of ports) port.recordHandover();
    },
    recordBagPressure: (bag, pressure) => {
      for (const port of ports) port.recordBagPressure(bag, pressure);
    },
    record: (name, value, labels) => {
      for (const port of ports) port.record(name, value, labels);
    },
    probe: async () => (await Promise.all(ports.map((p) => p.probe()))).flat(),
  };
}
