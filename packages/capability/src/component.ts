import { runBoundedCode } from './executor';
import type { ToolSchema } from '@senars/types/tools';
import { transform } from 'esbuild';

export type ComponentRole = 'tools' | 'channels' | 'transformations';
export const COMPONENT_ROLES: readonly ComponentRole[] = ['tools', 'channels', 'transformations'];

export const COMPONENT_LIMITS = {
  maxTools: 30,
  maxDescriptionChars: 500,
  maxTransformations: 30,
  metadataTimeoutMs: 500,
  metadataMemoryMiB: 32,
} as const;

export interface ComponentDescriptor {
  readonly name?: unknown;
  readonly description?: unknown;
  readonly parameters?: unknown;
  readonly capabilities?: unknown;
  readonly order?: unknown;
}

export const ALLOWED_CAPABILITIES = new Set([
  'callTool', 'now', 'readFile', 'writeFile', 'send', 'exec',
]);

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Compile TS component source to CJS JS using the one explicit transpiler. */
export async function compileComponent(source: string): Promise<string> {
  const result = await transform(source, {
    loader: 'ts',
    format: 'cjs',
    target: 'es2022',
    sourcemap: false,
  });
  return result.code;
}

/** Inspect compiled declarations in a zero-capability metadata sandbox. */
export async function inspectComponent(js: string): Promise<ComponentDescriptor> {
  const result = await runBoundedCode(js, {}, {
    mode: 'metadata',
    bridge: {},
    timeoutMs: COMPONENT_LIMITS.metadataTimeoutMs,
    memoryMiB: COMPONENT_LIMITS.metadataMemoryMiB,
  });
  const exports = (result.value ?? {}) as { component?: ComponentDescriptor } & ComponentDescriptor;
  return exports.component ?? exports;
}

export const isToolSchema = (value: unknown): value is ToolSchema =>
  !!value && typeof value === 'object' && (value as ToolSchema).type === 'object' &&
  typeof (value as ToolSchema).properties === 'object' &&
  (value as { additionalProperties?: unknown }).additionalProperties !== true;

export const isComponentName = (name: string): boolean => IDENTIFIER.test(name);

export interface ComponentValidation {
  readonly js: string;
  readonly descriptor: ComponentDescriptor;
  readonly error?: string;
}

/** Compile and statically validate a component contract; broken components never throw. */
export async function validateComponent(
  role: ComponentRole,
  name: string,
  source: string,
  maxDescriptionChars: number = COMPONENT_LIMITS.maxDescriptionChars
): Promise<ComponentValidation> {
  if (!IDENTIFIER.test(name)) return { js: '', descriptor: {}, error: `Invalid component name '${name}'` };
  if (/\b(?:import\s+[\w{*]|require\s*\(|process\.|globalThis\.)/.test(source)) {
    return { js: '', descriptor: {}, error: 'Imports and host globals are not allowed in components' };
  }
  let js: string;
  try {
    js = await compileComponent(source);
  } catch (error) {
    return { js: '', descriptor: {}, error: `Compile error: ${(error as Error).message}` };
  }
  let descriptor: ComponentDescriptor;
  try {
    descriptor = await inspectComponent(js);
  } catch (error) {
    return { js, descriptor: {}, error: `Metadata error: ${(error as Error).message}` };
  }
  if (role === 'tools') {
    if (typeof descriptor.description !== 'string' || !descriptor.description.trim()) {
      return { js, descriptor, error: 'component.description must be a non-empty string' };
    }
    if (Array.from(descriptor.description).length > maxDescriptionChars) {
      return { js, descriptor, error: `description exceeds ${maxDescriptionChars} characters` };
    }
    if (!isToolSchema(descriptor.parameters)) {
      return { js, descriptor, error: 'tool parameters must be a strict object JSON Schema' };
    }
  }
  if (descriptor.capabilities !== undefined) {
    if (!Array.isArray(descriptor.capabilities) || descriptor.capabilities.some((c) => !ALLOWED_CAPABILITIES.has(String(c)))) {
      return { js, descriptor, error: 'component.capabilities contains an unknown capability' };
    }
  }
  return { js, descriptor };
}
