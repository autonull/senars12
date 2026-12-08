import type { GateName, GateOutcome } from '@senars/schemas/gate-io';
import type { MeasurementPort } from '@senars/kernel/measurement';
import {
  bagPressure,
  gateDecisionsTotal,
  gateVetoesTotal,
  handoversTotal,
  incGenericCounter,
  schemaPromotionsTotal,
} from '@senars/metrics/prometheus';
import { decisionSpan, tracingEnabled } from '@senars/otel/index';

/**
 * O1/O4: one call per gate verdict — Prometheus counter + fire-and-forget span.
 *
 * `correlationId` rides the span only: as a Prometheus label it would mint a
 * series per utterance, and a counter nobody can join to the events that explain
 * it is the thing §2 of TODO33 set out to fix.
 *
 * It arrives as a thunk because a budget charge is one candidate rule, and minting
 * an id and an attributes literal per charge to hand a tracer nobody installed was
 * ~10k discarded ids per cycle. The thunk is memoized, so when a collector *is*
 * attached the span still carries the id the refusal event carries.
 */
export function recordGateDecision(
  gate: GateName,
  operation: string,
  { granted, reason }: GateOutcome,
  correlation?: string | (() => string)
): void {
  gateDecisionsTotal.inc({ gate, decision: granted ? 'granted' : 'denied' });
  if (tracingEnabled()) {
    const correlationId = typeof correlation === 'function' ? correlation() : correlation;
    decisionSpan(`gate.${gate}.${operation}`, {
      'gate.type': gate,
      'gate.operation': operation,
      'gate.granted': granted,
      ...(reason ? { 'gate.veto_reason': reason } : {}),
      ...(correlationId ? { 'correlation.id': correlationId } : {}),
    });
  }
  if (!granted && reason) gateVetoesTotal.inc({ gate, reason });
}

export function recordSchemaPromotion(scope: string, count: number): void {
  schemaPromotionsTotal.inc({ scope }, count);
}

export function recordHandover(): void {
  handoversTotal.inc();
}

export function pressureToString(pressure: number): string {
  return pressure >= 0.9 ? 'critical' : pressure >= 0.7 ? 'elevated' : 'normal';
}

export function pressureToNumber(pressure: string): number {
  switch (pressure) {
    case 'critical':
      return 1.0;
    case 'elevated':
      return 0.8;
    case 'normal':
      return 0.3;
    default:
      return 0;
  }
}

export function recordBagPressure(bag: string, pressure: number): void {
  bagPressure.set({ bag }, pressure);
}

/**
 * The production measurement port (C57): existing Prometheus + OTel fan-out
 * behind the kernel `MeasurementPort`, so gates/instances record through one
 * plane. The generic `record` facet lazily registers Prometheus counters.
 */
export function createTelemetryMeasurement(): MeasurementPort {
  return {
    recordGateDecision: (gate, operation, granted, reason, correlationId) =>
      recordGateDecision(
        gate as GateName,
        operation,
        { granted, reason },
        correlationId
      ),
    recordSchemaPromotion,
    recordHandover,
    recordBagPressure,
    record: (name, value, labels) => incGenericCounter(name, labels ?? {}, value),
    probe: async () => [],
  };
}
