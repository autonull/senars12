import type { Migration } from './extension-points.js';

/**
 * Schema migrations for observe data structures.
 *
 * Version history:
 * - v1: Initial schema
 * - v2: Added `status` field to RepairTask (open/verified/promoted/rejected)
 * - v3: Added `capabilities` to ObserveProgram for capability manifest
 * - v4: Added `contentHash` to Manifest for integrity verification
 */

export const repairTaskMigrations: Migration[] = [
  {
    version: 2,
    up: (data: any) => {
      // v1 -> v2: Add status field with default 'open'
      return {
        ...data,
        status: data.status ?? 'open',
        _version: 2,
      };
    },
    down: (data: any) => {
      const { status, ...rest } = data;
      return { ...rest, _version: 1 };
    },
  },
];

export const programConfigMigrations: Migration[] = [
  {
    version: 2,
    up: (data: any) => {
      // v1 -> v2: Add capabilities array
      return {
        ...data,
        capabilities: data.capabilities ?? [],
        _version: 2,
      };
    },
    down: (data: any) => {
      const { capabilities, ...rest } = data;
      return { ...rest, _version: 1 };
    },
  },
];

export const manifestMigrations: Migration[] = [
  {
    version: 2,
    up: (data: any) => {
      // v1 -> v2: Add contentHash for integrity
      return {
        ...data,
        contentHash: data.contentHash ?? '',
        _version: 2,
      };
    },
    down: (data: any) => {
      const { contentHash, ...rest } = data;
      return { ...rest, _version: 1 };
    },
  },
];

export const verdictMigrations: Migration[] = [
  {
    version: 2,
    up: (data: any) => {
      // v1 -> v2: Ensure contentHash exists
      return {
        ...data,
        contentHash: data.contentHash ?? '',
        _version: 2,
      };
    },
    down: (data: any) => {
      const { contentHash, ...rest } = data;
      return { ...rest, _version: 1 };
    },
  },
];

/**
 * Register all observe schema migrations with the extension registry.
 */
export function registerObserveMigrations(registry: {
  registerMigrations: (name: string, migrations: Migration[]) => void;
}): void {
  registry.registerMigrations('RepairTask', repairTaskMigrations);
  registry.registerMigrations('ProgramConfig', programConfigMigrations);
  registry.registerMigrations('Manifest', manifestMigrations);
  registry.registerMigrations('Verdict', verdictMigrations);
}

/**
 * Migrate a data object to the latest schema version.
 */
export function migrateToLatest(
  registry: { migrate: (name: string, data: any, targetVersion?: number) => any },
  schemaName: string,
  data: any
): any {
  return registry.migrate(schemaName, data);
}
