import { CAPABILITY_MAP } from './capability-map.generated';
import { CAPABILITY_STATUSES, type CapabilityMap, type CapabilityMapEntry, type CapabilityStatus } from './capability-map-types';

export { CAPABILITY_STATUSES };
export type {
  CapabilityAvailability,
  CapabilityMap,
  CapabilityMapEntry,
  CapabilityMapFaculty,
  CapabilityMapOracleOperation,
  CapabilityMapSlashCommand,
  CapabilityStatus,
} from './capability-map-types';

export const capabilityMap: CapabilityMap = CAPABILITY_MAP;

export const isCapabilityStatus = (value: string): value is CapabilityStatus =>
  (CAPABILITY_STATUSES as readonly string[]).includes(value);

export interface CapabilityMapFilter {
  readonly category?: string;
  readonly status?: CapabilityStatus | 'all';
  readonly query?: string;
}

export const filterCapabilityEntries = (
  entries: readonly CapabilityMapEntry[],
  filter: CapabilityMapFilter = {}
): CapabilityMapEntry[] => {
  const query = filter.query?.trim().toLowerCase();
  return entries.filter((entry) => {
    if (filter.category && filter.category !== 'all' && entry.category !== filter.category) return false;
    if (filter.status && filter.status !== 'all' && entry.status !== filter.status) return false;
    if (!query) return true;
    return (
      entry.id.toLowerCase().includes(query) ||
      entry.name.toLowerCase().includes(query) ||
      entry.behavior.toLowerCase().includes(query) ||
      entry.dependsOn.some((dep) => dep.toLowerCase().includes(query))
    );
  });
};
