import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { HealthCheckResult, HealthReport } from '@senars/types/health';
import { errMsg } from '@senars/util/error';
import type { SchemaStore } from '@senars/focus/schema-store';
import type { GateRegistry } from '@senars/governance/gates/GateRegistry';

/**
 * O3 (TODO20): shared readiness checks. Consumed by the HTTP `/health/ready`
 * endpoint and available to `pnpm doctor` when a wired NAR is present.
 */
export interface HealthCheckDeps {
  lmReachable?: () => Promise<boolean>;
  schemaStore?: SchemaStore;
  gates?: Pick<GateRegistry, 'isInitialized'>;
  eventLog?: { append(event: unknown): Promise<unknown> | unknown };
}

export type { HealthCheckResult, HealthReport };

export async function runHealthChecks(deps: HealthCheckDeps = {}): Promise<HealthReport> {
  const [lm, schemaStore, gates, eventLog] = await Promise.all([
    checkLM(deps),
    checkSchemaStore(deps),
    checkGates(deps),
    checkEventLog(deps),
  ]);
  const checks = { lm, schemaStore, gates, eventLog };
  const required = Object.values(checks);
  return { ready: required.every((c) => c.ok), checks };
}

const checkLM = async ({ lmReachable }: HealthCheckDeps): Promise<HealthCheckResult> =>
  !lmReachable
    ? { ok: true, detail: 'no lm probe configured' }
    : lmReachable().then(
        (ok) => ({ ok, detail: ok ? 'provider reachable' : 'provider unreachable' }),
        (e: unknown) => ({ ok: false, detail: errMsg(e) })
      );

const checkSchemaStore = ({ schemaStore }: HealthCheckDeps): HealthCheckResult => {
  if (!schemaStore) return { ok: true, detail: 'no schema store' };
  try {
    const dir = mkdtempSync(join(tmpdir(), 'senars-health-'));
    try {
      schemaStore.save(join(dir, 'probe.json'));
      return { ok: true, detail: `${schemaStore.size()} schemas` };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  } catch (e) {
    return { ok: false, detail: errMsg(e) };
  }
};

const checkGates = ({ gates }: HealthCheckDeps): HealthCheckResult => {
  if (!gates) return { ok: true, detail: 'no gate registry' };
  const ok = gates.isInitialized();
  return { ok, detail: ok ? 'responsive' : 'not initialized' };
};

const checkEventLog = ({ eventLog }: HealthCheckDeps): Promise<HealthCheckResult> => {
  if (!eventLog) return Promise.resolve({ ok: true, detail: 'no event log' });
  try {
    return Promise.resolve(
      eventLog.append({
        engine: 'nar',
        type: 'health',
        correlationId: 'probe',
        payload: { status: 'probe', cycleCount: 0, errorRate: 0 },
      })
    ).then(
      () => ({ ok: true, detail: 'appendable' }),
      (e: unknown) => ({ ok: false, detail: errMsg(e) })
    );
  } catch (e) {
    return Promise.resolve({ ok: false, detail: errMsg(e) });
  }
};
