import { createLogger } from '@senars/util/logger';
import { computeChecksum, type ChecksummableState } from '@senars/common/persistence';
import { CURRENT_STATE_VERSION, createDefaultSubsystems, type CognitiveState } from './types';

const logger = createLogger({ scope: 'server:persistence:migrator' });

type RawState = Record<string, any>;

/** Upgrades a raw state payload from version N to N+1. Mutates the (already cloned) payload. */
export type StateUpgrader = (state: RawState) => RawState;

function fillSubsystemDefaults(state: RawState): RawState {
  const now = typeof state.timestamp === 'number' ? state.timestamp : Date.now();
  const defaults = createDefaultSubsystems(now) as unknown as Record<string, any>;
  const subsystems: Record<string, any> = { ...(state.subsystems ?? {}) };

  for (const [key, def] of Object.entries(defaults)) {
    const value = subsystems[key];
    if (value === undefined || value === null) {
      subsystems[key] = def;
    } else if (typeof def === 'object' && !Array.isArray(def) && typeof value === 'object' && !Array.isArray(value)) {
      // Fill subfields added after this state's version (e.g. drives.lastUpdated, kernel.reputationState).
      subsystems[key] = { ...def, ...value };
    }
  }

  state.subsystems = subsystems;
  return state;
}

/** v0 (pre-versioned payload) -> v1: establish envelope + subsystem shape. */
function upgrader0to1(state: RawState): RawState {
  if (!state.tenantId) throw new Error('Cannot migrate v0 state: missing tenantId');
  if (!state.sessionId) throw new Error('Cannot migrate v0 state: missing sessionId');
  state.timestamp ??= Date.now();
  state.metadata = {
    savedAt: state.timestamp,
    clientVersion: '0.0.0',
    serverVersion: '0.0.0',
    checksum: '',
    ...(state.metadata ?? {}),
  };
  return fillSubsystemDefaults(state);
}

/** v1 -> v2: subsystem defaults for keys/subfields introduced after v1. */
function upgrader1to2(state: RawState): RawState {
  state.metadata = {
    savedAt: state.timestamp ?? Date.now(),
    clientVersion: '0.0.0',
    serverVersion: '0.0.0',
    checksum: '',
    ...(state.metadata ?? {}),
  };
  return fillSubsystemDefaults(state);
}

export function getStateVersion(state: unknown): number {
  if (typeof state !== 'object' || state === null) return 0;
  const version = (state as RawState).version;
  return typeof version === 'number' && Number.isInteger(version) && version >= 0 ? version : 0;
}

export class StateMigrator {
  private readonly upgraders = new Map<number, StateUpgrader>([
    [0, upgrader0to1],
    [1, upgrader1to2],
  ]);

  register(fromVersion: number, upgrader: StateUpgrader): this {
    this.upgraders.set(fromVersion, upgrader);
    return this;
  }

  needsMigration(state: unknown, targetVersion: number = CURRENT_STATE_VERSION): boolean {
    return getStateVersion(state) < targetVersion;
  }

  /**
   * Upgrade `state` step-by-step to `targetVersion` (default: current).
   * Input is not mutated. Migrated states get a recomputed checksum and
   * `metadata.migratedFrom`. States at/above the target pass through unchanged
   * (no downgrades).
   */
  migrate<T = CognitiveState>(state: T, targetVersion: number = CURRENT_STATE_VERSION): T {
    if (!Number.isInteger(targetVersion) || targetVersion < 1) {
      throw new Error(`Invalid target state version: ${targetVersion}`);
    }
    if (targetVersion > CURRENT_STATE_VERSION) {
      throw new Error(`Target state version ${targetVersion} exceeds supported version ${CURRENT_STATE_VERSION}`);
    }

    const fromVersion = getStateVersion(state);
    if (fromVersion > CURRENT_STATE_VERSION) {
      throw new Error(`State version ${fromVersion} is newer than supported version ${CURRENT_STATE_VERSION}`);
    }
    if (fromVersion >= targetVersion) {
      return state;
    }

    let current: RawState = JSON.parse(JSON.stringify(state)) as RawState;
    for (let v = fromVersion; v < targetVersion; v++) {
      const upgrader = this.upgraders.get(v);
      if (!upgrader) {
        throw new Error(`No state upgrader registered from version ${v} to ${v + 1}`);
      }
      current = upgrader(current);
      current.version = v + 1;
    }

    current.metadata = { ...(current.metadata ?? {}), migratedFrom: fromVersion };
    current.metadata.checksum = computeChecksum(current as unknown as ChecksummableState);

    logger.info('Migrated persisted state', { fromVersion, toVersion: targetVersion, tenantId: current.tenantId });
    return current as T;
  }
}

export const stateMigrator = new StateMigrator();

export function migrateState<T = CognitiveState>(state: T, targetVersion?: number): T {
  return stateMigrator.migrate(state, targetVersion);
}
