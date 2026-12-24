/**
 * Sandbox — fuel-metered execution environment for DSL and artifacts.
 *
 * The DSL is fuel-metered and has no dangerous words; no effect
 * bypasses admitted operators.
 */

import type { Clock } from '@senars/kernel/env';
import type {
  Fuel,
  SandboxAST,
  SandboxFunction,
  SandboxLimits,
  SandboxResult,
  SandboxTraceEntry,
} from './sandbox-types';
import { SandboxRuntime } from './sandbox-runtime';

export { defaultSandboxLimits } from './sandbox-types';
export type {
  Fuel,
  RuntimeLambda,
  SandboxAST,
  SandboxContext,
  SandboxFunction,
  SandboxLimits,
  SandboxResult,
  SandboxTraceEntry,
} from './sandbox-types';

/** Sandbox — fuel-metered interpreter facade. */
export class Sandbox {
  private runtime: SandboxRuntime;

  constructor(limits: Partial<SandboxLimits> = {}, clock?: Clock) {
    this.runtime = new SandboxRuntime(limits, clock);
  }

  /** Reset sandbox. */
  reset(): void {
    this.runtime.reset();
  }

  /** Set variable. */
  setVariable(name: string, value: unknown): void {
    this.runtime.setVariable(name, value);
  }

  /** Get variable. */
  getVariable(name: string): unknown {
    return this.runtime.getVariable(name);
  }

  /** Register function. */
  registerFunction(fn: SandboxFunction): void {
    this.runtime.registerFunction(fn);
  }

  /** Execute AST. Caller-set variables (the context channel) survive the per-run reset. */
  execute(ast: SandboxAST): SandboxResult {
    return this.runtime.execute(ast);
  }

  /** Get current fuel. */
  getFuel(): Fuel {
    return this.runtime.getFuel();
  }

  /** Get trace. */
  getTrace(): SandboxTraceEntry[] {
    return this.runtime.getTrace();
  }
}

/** Create a sandbox. */
export function createSandbox(limits?: SandboxLimits, clock?: Clock): Sandbox {
  return new Sandbox(limits, clock);
}
