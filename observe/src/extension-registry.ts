import type { CheckExtension, RecorderExtension, RepairGenerator, ProgramGenerator, CapabilityRequirement, ObserveProgramWithCapabilities } from './extension-points.js';
import type { Migration } from './extension-points.js';
import { getLogger } from './logger.js';

const logger = getLogger('ExtensionRegistry');

/**
 * DI-integrated Extension Registry for the Observe System.
 * 
 * Allows third-party code to register custom checks, recorders,
 * repair generators, program generators, capabilities, and schema migrations
 * through the DI container.
 */
export class ExtensionRegistry {
  #checkExtensions = new Map<string, CheckExtension>();
  #recorderExtensions = new Map<string, RecorderExtension>();
  #repairGenerators = new Map<string, RepairGenerator>();
  #programGenerators = new Map<string, ProgramGenerator>();
  #capabilities = new Map<string, { version: string; provider: () => any }>();
  #migrations = new Map<string, Migration[]>();

  // ============ CHECK EXTENSIONS ============

  registerCheck(extension: CheckExtension): void {
    const key = `${extension.kind}:${extension.expectationId}`;
    this.#checkExtensions.set(key, extension);
    logger.debug('Registered check extension', { key });
  }

  getCheckExtension(kind: string, expectationId: string): CheckExtension | undefined {
    return this.#checkExtensions.get(`${kind}:${expectationId}`);
  }

  getAllCheckExtensions(): CheckExtension[] {
    return Array.from(this.#checkExtensions.values());
  }

  // ============ RECORDER EXTENSIONS ============

  registerRecorder(extension: RecorderExtension): void {
    this.#recorderExtensions.set(extension.name, extension);
    logger.debug('Registered recorder extension', { name: extension.name });
  }

  getRecorderExtension(name: string): RecorderExtension | undefined {
    return this.#recorderExtensions.get(name);
  }

  getAllRecorderExtensions(): RecorderExtension[] {
    return Array.from(this.#recorderExtensions.values());
  }

  // ============ REPAIR GENERATOR EXTENSIONS ============

  registerRepairGenerator(generator: RepairGenerator): void {
    this.#repairGenerators.set(generator.signature, generator);
    logger.debug('Registered repair generator', { signature: generator.signature });
  }

  getRepairGenerator(signature: string): RepairGenerator | undefined {
    return this.#repairGenerators.get(signature);
  }

  getAllRepairGenerators(): RepairGenerator[] {
    return Array.from(this.#repairGenerators.values());
  }

  // ============ PROGRAM GENERATOR EXTENSIONS ============

  registerProgramGenerator(generator: ProgramGenerator): void {
    this.#programGenerators.set(generator.profile, generator);
    logger.debug('Registered program generator', { profile: generator.profile });
  }

  getProgramGenerator(profile: string): ProgramGenerator | undefined {
    return this.#programGenerators.get(profile);
  }

  getAllProgramGenerators(): ProgramGenerator[] {
    return Array.from(this.#programGenerators.values());
  }

  // ============ CAPABILITY MANIFEST ============

  registerCapability(name: string, provider: () => any, version = '1.0.0'): void {
    this.#capabilities.set(name, { version, provider });
    logger.debug('Registered capability', { name, version });
  }

  getCapability(name: string): { version: string; provider: () => any } | undefined {
    return this.#capabilities.get(name);
  }

  validateCapabilities(program: ObserveProgramWithCapabilities): { valid: boolean; missing: string[] } {
    const missing: string[] = [];
    for (const cap of program.capabilities || []) {
      if (!this.#capabilities.has(cap.name) && !cap.optional) {
        missing.push(cap.name);
      }
    }
    return { valid: missing.length === 0, missing };
  }

  // ============ SCHEMA MIGRATION ============

  registerMigrations(schemaName: string, schemaMigrations: Migration[]): void {
    const existing = this.#migrations.get(schemaName) || [];
    const merged = [...existing, ...schemaMigrations].sort((a, b) => a.version - b.version);
    this.#migrations.set(schemaName, merged);
    logger.debug('Registered migrations', { schemaName, count: merged.length });
  }

  migrate(schemaName: string, data: any, targetVersion?: number): any {
    const schemaMigrations = this.#migrations.get(schemaName) || [];
    let result = data;
    const currentVersion = data._version || 0;
    const target = targetVersion ?? Math.max(...schemaMigrations.map(m => m.version), currentVersion);

    for (const m of schemaMigrations) {
      if (m.version > currentVersion && m.version <= target) {
        logger.debug('Applying migration', { schemaName, version: m.version });
        result = m.up(result);
      }
    }
    result._version = target;
    return result;
  }

  getMigrationHistory(schemaName: string): Migration[] {
    return this.#migrations.get(schemaName) || [];
  }

  // ============ UTILITY ============

  clear(): void {
    this.#checkExtensions.clear();
    this.#recorderExtensions.clear();
    this.#repairGenerators.clear();
    this.#programGenerators.clear();
    this.#capabilities.clear();
    this.#migrations.clear();
  }

  getStats(): {
    checks: number;
    recorders: number;
    repairGenerators: number;
    programGenerators: number;
    capabilities: number;
    migrations: Record<string, number>;
  } {
    return {
      checks: this.#checkExtensions.size,
      recorders: this.#recorderExtensions.size,
      repairGenerators: this.#repairGenerators.size,
      programGenerators: this.#programGenerators.size,
      capabilities: this.#capabilities.size,
      migrations: Object.fromEntries(
        Array.from(this.#migrations.entries()).map(([k, v]) => [k, v.length])
      ),
    };
  }
}