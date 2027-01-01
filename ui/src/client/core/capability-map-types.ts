/** Types for the generated capability product map. */
export const CAPABILITY_STATUSES = ['UI-wired', 'protocol-ready', 'CLI-only', 'missing probe'] as const;
export type CapabilityStatus = (typeof CAPABILITY_STATUSES)[number];

export interface CapabilityAvailability {
  readonly available: boolean;
  readonly reason?: string;
}

export interface CapabilityMapEntry {
  readonly id: string;
  readonly name: string;
  readonly category: string;
  readonly owner: string;
  readonly behavior: string;
  readonly status: CapabilityStatus;
  readonly availability: CapabilityAvailability;
  readonly dependsOn: readonly string[];
  readonly tests: readonly string[];
  readonly sources: readonly string[];
}

export interface CapabilityMapFaculty {
  readonly id: string;
  readonly name: string;
  readonly category: string;
  readonly status: CapabilityStatus;
  readonly availability: CapabilityAvailability;
  readonly oracleOperations: readonly string[];
  readonly tests: readonly string[];
  readonly sources: readonly string[];
}

export interface CapabilityMapOracleOperation {
  readonly id: string;
  readonly capabilityId: string;
  readonly status: CapabilityStatus;
  readonly availability: CapabilityAvailability;
  readonly usedBy: readonly string[];
  readonly tests: readonly string[];
  readonly sources: readonly string[];
}

export interface CapabilityMapSlashCommand {
  readonly command: string;
  readonly usage: string;
  readonly description: string;
  readonly status: CapabilityStatus;
  readonly availability: CapabilityAvailability;
  readonly uiCommand?: string;
  readonly surface?: string;
  readonly reason?: string;
}

export interface CapabilityMap {
  readonly generatedBy: string;
  readonly summary: Readonly<Record<CapabilityStatus, number>>;
  readonly categories: readonly string[];
  readonly entries: readonly CapabilityMapEntry[];
  readonly faculties: readonly CapabilityMapFaculty[];
  readonly oracleOperations: readonly CapabilityMapOracleOperation[];
  readonly slashCommands: readonly CapabilityMapSlashCommand[];
}
