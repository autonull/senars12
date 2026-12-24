/**
 * Sandbox types, execution shapes, and default limits.
 */

/** Sandbox fuel. */
export interface Fuel {
  /** Remaining fuel. */
  remaining: number;
  /** Total allocated. */
  total: number;
  /** Consumed. */
  consumed: number;
}

/** Sandbox limits. */
export interface SandboxLimits {
  /** Max fuel per execution. */
  maxFuel: number;
  /** Max recursion depth. */
  maxDepth: number;
  /** Max memory (bytes). */
  maxMemory: number;
  /** Max execution time (ms). */
  maxTimeMs: number;
  /** Allowed operators. */
  allowedOperators: string[];
  /** Forbidden operators. */
  forbiddenOperators: string[];
}

/** Default sandbox limits. */
export const defaultSandboxLimits: SandboxLimits = {
  maxFuel: 10000,
  maxDepth: 100,
  maxMemory: 1024 * 1024, // 1MB
  maxTimeMs: 5000,
  allowedOperators: [
    'add',
    'sub',
    'mul',
    'div',
    'mod',
    'lt',
    'gt',
    'lte',
    'gte',
    'eq',
    'neq',
    'and',
    'or',
    'not',
    'if',
    'let',
    'lambda',
    'apply',
    'list',
    'head',
    'tail',
    'map',
    'filter',
    'reduce',
    'get',
    'set',
    'has',
    'keys',
    'values',
    'print',
    'assert',
  ],
  forbiddenOperators: [
    'eval',
    'exec',
    'import',
    'require',
    'fetch',
    'readFile',
    'writeFile',
    'spawn',
    'exit',
    'setTimeout',
    'setInterval',
    'process',
    'global',
  ],
};

/** Sandbox execution context. */
export interface SandboxContext {
  /** Variables. */
  variables: Map<string, unknown>;
  /** Functions. */
  functions: Map<string, SandboxFunction>;
  /** Fuel. */
  fuel: Fuel;
  /** Limits. */
  limits: SandboxLimits;
  /** Call stack depth. */
  depth: number;
  /** Start time. */
  startTime: number;
}

/** Runtime lambda object (evaluated from a lambda AST). */
export interface RuntimeLambda {
  params: string[];
  body: SandboxAST;
}

/** Sandbox function. */
export interface SandboxFunction {
  /** Function name. */
  name: string;
  /** Parameters. */
  params: string[];
  /** Body (AST). */
  body: SandboxAST;
  /** Fuel cost. */
  fuelCost: number;
}

/** Sandbox AST node. */
export type SandboxAST =
  | { type: 'literal'; value: unknown }
  | { type: 'variable'; name: string }
  | { type: 'call'; function: string; args: SandboxAST[] }
  | { type: 'operator'; operator: string; args: SandboxAST[] }
  | { type: 'if'; condition: SandboxAST; thenBranch: SandboxAST; else?: SandboxAST }
  | { type: 'let'; name: string; value: SandboxAST; body: SandboxAST }
  | { type: 'lambda'; params: string[]; body: SandboxAST }
  | { type: 'list'; elements: SandboxAST[] }
  | { type: 'get'; object: SandboxAST; key: SandboxAST }
  | { type: 'set'; object: SandboxAST; key: SandboxAST; value: SandboxAST }
  | { type: 'print'; value: SandboxAST };

/** Sandbox execution result. */
export interface SandboxResult {
  /** Success. */
  success: boolean;
  /** Return value. */
  value?: unknown;
  /** Error message. */
  error?: string;
  /** Fuel consumed. */
  fuelConsumed: number;
  /** Time taken (ms). */
  timeMs: number;
  /** Execution trace. */
  trace: SandboxTraceEntry[];
}

/** Sandbox trace entry. */
export interface SandboxTraceEntry {
  /** Step number. */
  step: number;
  /** Operation. */
  operation: string;
  /** Fuel before. */
  fuelBefore: number;
  /** Fuel after. */
  fuelAfter: number;
  /** Stack depth. */
  depth: number;
  /** Timestamp. */
  timestamp: number;
}
