export {
  ALLOWED_CAPABILITIES,
  type ComponentDescriptor,
  type ComponentRole,
  type ComponentValidation,
  COMPONENT_LIMITS,
  COMPONENT_ROLES,
  compileComponent,
  inspectComponent,
  isComponentName,
  isToolSchema,
  validateComponent,
} from './component';
export {
  type BoundedExecutorOptions,
  type CapabilityBridge,
  DEFAULT_EXECUTION_MEMORY_MIB,
  DEFAULT_EXECUTION_TIMEOUT_MS,
  DEFAULT_MAX_OUTPUT_CHARS,
  ExecutionCapabilityError,
  ExecutionError,
  ExecutionMemoryError,
  ExecutionTimeoutError,
  type ExecutionResult,
  runBoundedCode,
} from './executor';
export {
  CapabilityOntology,
  type AdaptationIdResolver,
  type CapabilityOntologyEntry,
  type CapabilitySchema,
  type CapabilityType,
  createCapabilityOntology,
} from './ontology';
export type {
  AstDiff,
  CapabilityApproval,
  CapabilityDef,
  CapabilityPolicy,
  CapabilityRecord,
  CapabilityResult,
  CapabilityRisk,
  CapabilitySpaceOptions,
} from './space';
export { CapabilitySpace } from './space';
export type { WasiSandboxOptions, WasmModuleOptions } from './wasi-sandbox';
export {
  assertWasmPathContained,
  containsPath,
  createNodeVMSandbox,
  createWasiSandbox,
  createWasmModuleSandbox,
  DEFAULT_SANDBOX_TIMEOUT_MS,
  SandboxTimeoutError,
  sanitizePreopens,
  withSandboxTimeout,
} from './wasi-sandbox';
