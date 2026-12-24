/**
 * Internal sandbox runtime — state, fuel metering, and AST dispatch.
 */

import { SenarsError } from '@senars/errors/senars-error';
import type { Clock } from '@senars/kernel/env';
import { createDefaultClock } from '@senars/kernel/env';
import type {
  Fuel,
  SandboxAST,
  SandboxContext,
  SandboxFunction,
  SandboxLimits,
  SandboxResult,
  SandboxTraceEntry,
} from './sandbox-types';
import { defaultSandboxLimits } from './sandbox-types';
import { evalCall } from './sandbox-calls';
import { evalGet, evalIf, evalLet, evalOperator, evalPrint, evalSet } from './sandbox-operators';

/** Internal host contract for sandbox evaluation helpers. */
export interface SandboxEvalHost {
  readonly limits: SandboxLimits;
  readonly context: SandboxContext;
  evalNode(node: SandboxAST): unknown;
  checkLimits(): void;
  checkFuel(amount: number): void;
  consumeFuel<T>(amount: number, operation: string, value: T): T;
}

/** Internal sandbox runtime. */
export class SandboxRuntime implements SandboxEvalHost {
  limits: SandboxLimits;
  context: SandboxContext;
  private trace: SandboxTraceEntry[] = [];
  private stepCounter = 0;
  private clock: Clock;

  constructor(limits: Partial<SandboxLimits> = {}, clock?: Clock) {
    this.limits = { ...defaultSandboxLimits, ...limits };
    this.clock = clock ?? createDefaultClock();
    this.context = this.createContext();
  }

  /** Create initial context. */
  private createContext(): SandboxContext {
    return {
      variables: new Map(),
      functions: new Map(),
      fuel: { remaining: this.limits.maxFuel, total: this.limits.maxFuel, consumed: 0 },
      limits: this.limits,
      depth: 0,
      startTime: this.clock.now(),
    };
  }

  /** Reset sandbox. */
  reset(): void {
    const oldFunctions = this.context.functions;
    this.context = this.createContext();
    this.context.functions = oldFunctions;
    this.trace = [];
    this.stepCounter = 0;
  }

  /** Set variable. */
  setVariable(name: string, value: unknown): void {
    this.context.variables.set(name, value);
  }

  /** Get variable. */
  getVariable(name: string): unknown {
    return this.context.variables.get(name);
  }

  /** Register function. */
  registerFunction(fn: SandboxFunction): void {
    if (this.limits.forbiddenOperators.includes(fn.name)) {
      throw new SenarsError(`Function ${fn.name} is forbidden`, 'OPERATION_ERROR', {
        function: fn.name,
      });
    }
    this.context.functions.set(fn.name, fn);
  }

  /** Execute AST. Caller-set variables (the context channel) survive the per-run reset. */
  execute(ast: SandboxAST): SandboxResult {
    const variables = this.context.variables;
    this.reset();
    this.context.variables = variables;
    const startTime = this.clock.now();

    try {
      const value = this.evalNode(ast);
      const timeMs = this.clock.now() - startTime;
      return {
        success: true,
        value,
        fuelConsumed: this.context.fuel.consumed,
        timeMs,
        trace: this.trace,
      };
    } catch (error) {
      const timeMs = this.clock.now() - startTime;
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
        fuelConsumed: this.context.fuel.consumed,
        timeMs,
        trace: this.trace,
      };
    }
  }

  /** Evaluate AST node. */
  evalNode(node: SandboxAST): unknown {
    this.checkLimits();

    switch (node.type) {
      case 'literal':
        return this.consumeFuel(1, 'literal', node.value);

      case 'variable':
        return this.consumeFuel(1, 'variable', this.context.variables.get(node.name));

      case 'call':
        return evalCall(this, node);

      case 'operator':
        return evalOperator(this, node);

      case 'if':
        return evalIf(this, node);

      case 'let':
        return evalLet(this, node);

      case 'lambda':
        return this.consumeFuel(5, 'lambda', {
          params: node.params,
          body: node.body,
        });

      case 'list':
        return this.consumeFuel(
          2,
          'list',
          node.elements.map((e) => this.evalNode(e))
        );

      case 'get':
        return evalGet(this, node);

      case 'set':
        return evalSet(this, node);

      case 'print':
        evalPrint(this, node);
        return undefined;

      default:
        throw new SenarsError(`Unknown AST node type: ${(node as any).type}`, 'PARSE_ERROR', {
          nodeType: (node as any).type,
        });
    }
  }

  /** Check fuel and limits. */
  checkLimits(): void {
    const elapsed = this.clock.now() - this.context.startTime;
    if (elapsed > this.limits.maxTimeMs) {
      throw new SenarsError('Execution time limit exceeded', 'TIMEOUT', {
        maxTimeMs: this.limits.maxTimeMs,
      });
    }
    if (this.context.fuel.remaining <= 0) {
      throw new SenarsError('Fuel exhausted', 'BUDGET_EXCEEDED', {
        remaining: this.context.fuel.remaining,
      });
    }
  }

  /** Consume fuel. */
  checkFuel(amount: number): void {
    if (this.context.fuel.remaining < amount) {
      throw new SenarsError('Fuel exhausted', 'BUDGET_EXCEEDED', {
        required: amount,
        remaining: this.context.fuel.remaining,
      });
    }
    this.context.fuel.remaining -= amount;
    this.context.fuel.consumed += amount;
  }

  /** Consume fuel and return value. */
  consumeFuel<T>(amount: number, operation: string, value: T): T {
    const fuelBefore = this.context.fuel.remaining;
    this.checkFuel(amount);
    this.stepCounter++;
    this.trace.push({
      step: this.stepCounter,
      operation,
      fuelBefore,
      fuelAfter: this.context.fuel.remaining,
      depth: this.context.depth,
      timestamp: this.clock.now(),
    });
    return value;
  }

  /** Get current fuel. */
  getFuel(): Fuel {
    return { ...this.context.fuel };
  }

  /** Get trace. */
  getTrace(): SandboxTraceEntry[] {
    return [...this.trace];
  }
}
