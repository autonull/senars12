import type { CheckContext, CheckResult, CheckKind } from './schema.js';
import type { RepairTask, RepairContext, PatchProposal } from './schema.js';
import type { ObserveProgram, ScenarioProfile } from './programs.js';
import type { Manifest, Artifacts } from './schema.js';
import type { Page } from 'playwright-core';

/**
 * Extension Points for the Observe System
 *
 * Allows third-party code to register custom checks, recorders,
 * repair generators, and program generators without modifying core.
 */

// ============ CHECK EXTENSIONS ============

export interface CheckExtension {
  kind: CheckKind;
  expectationId: string;
  run: (ctx: CheckContext) => Promise<CheckResult> | CheckResult;
}

const checkExtensions = new Map<string, CheckExtension>();

export function registerCheck(extension: CheckExtension): void {
  const key = `${extension.kind}:${extension.expectationId}`;
  checkExtensions.set(key, extension);
}

export function getCheckExtension(kind: CheckKind, expectationId: string): CheckExtension | undefined {
  return checkExtensions.get(`${kind}:${expectationId}`);
}

export function getAllCheckExtensions(): CheckExtension[] {
  return Array.from(checkExtensions.values());
}

// ============ RECORDER EXTENSIONS ============

export interface RecorderExtension {
  name: string;
  start: (bundleDir: string, options: { surfaces: string[]; keyframeMarks: string[]; maxFrames: number; lane: string }) => Promise<void>;
  stop: () => Promise<Artifacts>;
  frame?: (page: Page) => Promise<Buffer>;
}

const recorderExtensions = new Map<string, RecorderExtension>();

export function registerRecorder(extension: RecorderExtension): void {
  recorderExtensions.set(extension.name, extension);
}

export function getRecorderExtension(name: string): RecorderExtension | undefined {
  return recorderExtensions.get(name);
}

export function getAllRecorderExtensions(): RecorderExtension[] {
  return Array.from(recorderExtensions.values());
}

// ============ REPAIR GENERATOR EXTENSIONS ============

export interface RepairGenerator {
  signature: string;           // Matches finding signature (e.g., "unmet-expectation:validator:my_check")
  generate: (task: RepairTask, ctx: RepairContext) => Promise<PatchProposal[]> | PatchProposal[];
}

const repairGenerators = new Map<string, RepairGenerator>();

export function registerRepairGenerator(generator: RepairGenerator): void {
  repairGenerators.set(generator.signature, generator);
}

export function getRepairGenerator(signature: string): RepairGenerator | undefined {
  return repairGenerators.get(signature);
}

export function getAllRepairGenerators(): RepairGenerator[] {
  return Array.from(repairGenerators.values());
}

// ============ PROGRAM GENERATOR EXTENSIONS ============

export interface ProgramGenerator {
  profile: string;
  generate: (seed: string) => Promise<ObserveProgram> | ObserveProgram;
}

const programGenerators = new Map<string, ProgramGenerator>();

export function registerProgramGenerator(generator: ProgramGenerator): void {
  programGenerators.set(generator.profile, generator);
}

export function getProgramGenerator(profile: string): ProgramGenerator | undefined {
  return programGenerators.get(profile);
}

export function getAllProgramGenerators(): ProgramGenerator[] {
  return Array.from(programGenerators.values());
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

export function registerCapability(name: string, provider: () => any, version = '1.0.0'): void {
  capabilityRegistry.set(name, { version, provider });
}

export function getCapability(name: string): { version: string; provider: () => any } | undefined {
  return capabilityRegistry.get(name);
}

export function validateCapabilities(program: ObserveProgramWithCapabilities): { valid: boolean; missing: string[] } {
  const missing: string[] = [];
  for (const cap of program.capabilities || []) {
    if (!capabilityRegistry.has(cap.name) && !cap.optional) {
      missing.push(cap.name);
    }
  }
  return { valid: missing.length === 0, missing };
}

// ============ SCHEMA MIGRATION ============

export interface Migration {
  version: number;
  up: (data: any) => any;
  down?: (data: any) => any;
}

const migrations = new Map<string, Migration[]>();

export function registerMigrations(schemaName: string, schemaMigrations: Migration[]): void {
  migrations.set(schemaName, [...(migrations.get(schemaName) || []), ...schemaMigrations].sort((a, b) => a.version - b.version));
}

export function migrate(schemaName: string, data: any, targetVersion?: number): any {
  const schemaMigrations = migrations.get(schemaName) || [];
  let result = data;
  const currentVersion = data._version || 0;
  const target = targetVersion ?? Math.max(...schemaMigrations.map(m => m.version));

  for (const m of schemaMigrations) {
    if (m.version > currentVersion && m.version <= target) {
      result = m.up(result);
    }
  }
  result._version = target;
  return result;
}