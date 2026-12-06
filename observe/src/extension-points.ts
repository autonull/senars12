import type { Page } from 'playwright-core';
import type { ExtensionRegistry } from './extension-registry.js';
import type { ObserveProgram, ScenarioProfile } from './programs.js';
import type {
  CheckContext,
  CheckKind,
  CheckResult,
  Manifest,
  PatchProposal,
  RepairTask,
} from './schema.js';

/** Artifact name → content hash mapping produced by a recorder. */
export type Artifacts = Record<string, string>;

/** Context passed to repair generators. */
export interface RepairContext {
  readonly manifest: Manifest;
  readonly bundleDir: string;
  readonly findings: readonly { id: string; signature: string; kind: string }[];
}

/**
 * Extension Points for the Observe System
 *
 * Allows third-party code to register custom checks, recorders,
 * repair generators, and program generators without modifying core.
 *
 * Functions accept an optional ExtensionRegistry instance (from DI container).
 * If not provided, falls back to module-level maps for backward compatibility.
 */

// ============ CHECK EXTENSIONS ============

export interface CheckExtension {
  kind: CheckKind;
  expectationId: string;
  run: (ctx: CheckContext) => Promise<CheckResult> | CheckResult;
}

const checkExtensions = new Map<string, CheckExtension>();

function getCheckRegistry(registry?: ExtensionRegistry): {
  register: (ext: CheckExtension) => void;
  get: (kind: string, id: string) => CheckExtension | undefined;
  all: () => CheckExtension[];
} {
  if (registry) {
    return {
      register: (ext) => registry.registerCheck(ext),
      get: (kind, id) => registry.getCheckExtension(kind, id),
      all: () => registry.getAllCheckExtensions(),
    };
  }
  return {
    register: (ext) => {
      checkExtensions.set(`${ext.kind}:${ext.expectationId}`, ext);
    },
    get: (kind, id) => checkExtensions.get(`${kind}:${id}`),
    all: () => Array.from(checkExtensions.values()),
  };
}

export function registerCheck(extension: CheckExtension, registry?: ExtensionRegistry): void {
  getCheckRegistry(registry).register(extension);
}

export function getCheckExtension(
  kind: CheckKind,
  expectationId: string,
  registry?: ExtensionRegistry
): CheckExtension | undefined {
  return getCheckRegistry(registry).get(kind, expectationId);
}

export function getAllCheckExtensions(registry?: ExtensionRegistry): CheckExtension[] {
  return getCheckRegistry(registry).all();
}

// ============ RECORDER EXTENSIONS ============

export interface RecorderExtension {
  name: string;
  start: (
    bundleDir: string,
    options: { surfaces: string[]; keyframeMarks: string[]; maxFrames: number; lane: string }
  ) => Promise<void>;
  stop: () => Promise<Artifacts>;
  frame?: (page: Page) => Promise<Buffer>;
}

const recorderExtensions = new Map<string, RecorderExtension>();

function getRecorderRegistry(registry?: ExtensionRegistry): {
  register: (ext: RecorderExtension) => void;
  get: (name: string) => RecorderExtension | undefined;
  all: () => RecorderExtension[];
} {
  if (registry) {
    return {
      register: (ext) => registry.registerRecorder(ext),
      get: (name) => registry.getRecorderExtension(name),
      all: () => registry.getAllRecorderExtensions(),
    };
  }
  return {
    register: (ext) => {
      recorderExtensions.set(ext.name, ext);
    },
    get: (name) => recorderExtensions.get(name),
    all: () => Array.from(recorderExtensions.values()),
  };
}

export function registerRecorder(extension: RecorderExtension, registry?: ExtensionRegistry): void {
  getRecorderRegistry(registry).register(extension);
}

export function getRecorderExtension(
  name: string,
  registry?: ExtensionRegistry
): RecorderExtension | undefined {
  return getRecorderRegistry(registry).get(name);
}

export function getAllRecorderExtensions(registry?: ExtensionRegistry): RecorderExtension[] {
  return getRecorderRegistry(registry).all();
}

// ============ REPAIR GENERATOR EXTENSIONS ============

export interface RepairGenerator {
  signature: string; // Matches finding signature (e.g., "unmet-expectation:validator:my_check")
  generate: (task: RepairTask, ctx: RepairContext) => Promise<PatchProposal[]> | PatchProposal[];
}

const repairGenerators = new Map<string, RepairGenerator>();

function getRepairRegistry(registry?: ExtensionRegistry): {
  register: (ext: RepairGenerator) => void;
  get: (sig: string) => RepairGenerator | undefined;
  all: () => RepairGenerator[];
} {
  if (registry) {
    return {
      register: (ext) => registry.registerRepairGenerator(ext),
      get: (sig) => registry.getRepairGenerator(sig),
      all: () => registry.getAllRepairGenerators(),
    };
  }
  return {
    register: (ext) => {
      repairGenerators.set(ext.signature, ext);
    },
    get: (sig) => repairGenerators.get(sig),
    all: () => Array.from(repairGenerators.values()),
  };
}

export function registerRepairGenerator(
  generator: RepairGenerator,
  registry?: ExtensionRegistry
): void {
  getRepairRegistry(registry).register(generator);
}

export function getRepairGenerator(
  signature: string,
  registry?: ExtensionRegistry
): RepairGenerator | undefined {
  return getRepairRegistry(registry).get(signature);
}

export function getAllRepairGenerators(registry?: ExtensionRegistry): RepairGenerator[] {
  return getRepairRegistry(registry).all();
}

// ============ PROGRAM GENERATOR EXTENSIONS ============

export interface ProgramGenerator {
  profile: string;
  generate: (seed: string) => Promise<ObserveProgram> | ObserveProgram;
}

const programGenerators = new Map<string, ProgramGenerator>();

function getProgramRegistry(registry?: ExtensionRegistry): {
  register: (ext: ProgramGenerator) => void;
  get: (profile: string) => ProgramGenerator | undefined;
  all: () => ProgramGenerator[];
} {
  if (registry) {
    return {
      register: (ext) => registry.registerProgramGenerator(ext),
      get: (profile) => registry.getProgramGenerator(profile),
      all: () => registry.getAllProgramGenerators(),
    };
  }
  return {
    register: (ext) => {
      programGenerators.set(ext.profile, ext);
    },
    get: (profile) => programGenerators.get(profile),
    all: () => Array.from(programGenerators.values()),
  };
}

export function registerProgramGenerator(
  generator: ProgramGenerator,
  registry?: ExtensionRegistry
): void {
  getProgramRegistry(registry).register(generator);
}

export function getProgramGenerator(
  profile: string,
  registry?: ExtensionRegistry
): ProgramGenerator | undefined {
  return getProgramRegistry(registry).get(profile);
}

export function getAllProgramGenerators(registry?: ExtensionRegistry): ProgramGenerator[] {
  return getProgramRegistry(registry).all();
}

// ============ CAPABILITY MANIFEST ============

export interface CapabilityRequirement {
  name: string;
  version?: string;
  optional?: boolean;
}

export interface ObserveProgramWithCapabilities extends ObserveProgram {
  capabilities?: CapabilityRequirement[];
}

const capabilityRegistry = new Map<string, { version: string; provider: () => any }>();

function getCapabilityRegistry(registry?: ExtensionRegistry): {
  register: (name: string, provider: () => any, version: string) => void;
  get: (name: string) => { version: string; provider: () => any } | undefined;
  validate: (program: ObserveProgramWithCapabilities) => { valid: boolean; missing: string[] };
} {
  if (registry) {
    return {
      register: (name, provider, version) => registry.registerCapability(name, provider, version),
      get: (name) => registry.getCapability(name),
      validate: (program) => registry.validateCapabilities(program),
    };
  }
  return {
    register: (name, provider, version) => {
      capabilityRegistry.set(name, { version, provider });
    },
    get: (name) => capabilityRegistry.get(name),
    validate: (program) => {
      const missing: string[] = [];
      for (const cap of program.capabilities || []) {
        if (!capabilityRegistry.has(cap.name) && !cap.optional) missing.push(cap.name);
      }
      return { valid: missing.length === 0, missing };
    },
  };
}

export function registerCapability(
  name: string,
  provider: () => any,
  version: string = '1.0.0',
  registry?: ExtensionRegistry
): void {
  getCapabilityRegistry(registry).register(name, provider, version);
}

export function getCapability(
  name: string,
  registry?: ExtensionRegistry
): { version: string; provider: () => any } | undefined {
  return getCapabilityRegistry(registry).get(name);
}

export function validateCapabilities(
  program: ObserveProgramWithCapabilities,
  registry?: ExtensionRegistry
): { valid: boolean; missing: string[] } {
  return getCapabilityRegistry(registry).validate(program);
}

// ============ SCHEMA MIGRATION ============

export interface Migration {
  version: number;
  up: (data: any) => any;
  down?: (data: any) => any;
}

const migrations = new Map<string, Migration[]>();

function getMigrationRegistry(registry?: ExtensionRegistry): {
  register: (name: string, migs: Migration[]) => void;
  migrate: (name: string, data: any, target?: number) => any;
} {
  if (registry) {
    return {
      register: (name, migs) => registry.registerMigrations(name, migs),
      migrate: (name, data, target) => registry.migrate(name, data, target),
    };
  }
  return {
    register: (name, migs) => {
      const existing = migrations.get(name) || [];
      const merged = [...existing, ...migs].sort((a, b) => a.version - b.version);
      migrations.set(name, merged);
    },
    migrate: (name, data, target) => {
      const schemaMigrations = migrations.get(name) || [];
      let result = data;
      const currentVersion = data._version || 0;
      const t = target ?? Math.max(...schemaMigrations.map((m) => m.version), currentVersion);
      for (const m of schemaMigrations) {
        if (m.version > currentVersion && m.version <= t) result = m.up(result);
      }
      result._version = t;
      return result;
    },
  };
}

export function registerMigrations(
  schemaName: string,
  schemaMigrations: Migration[],
  registry?: ExtensionRegistry
): void {
  getMigrationRegistry(registry).register(schemaName, schemaMigrations);
}

export function migrate(
  schemaName: string,
  data: any,
  targetVersion?: number,
  registry?: ExtensionRegistry
): any {
  return getMigrationRegistry(registry).migrate(schemaName, data, targetVersion);
}
