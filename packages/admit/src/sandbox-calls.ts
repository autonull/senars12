/**
 * Sandbox call, lambda, and loop evaluation.
 */

import { SenarsError } from '@senars/errors/senars-error';
import { evaluateGate, RISK_CLASSES, type RiskClass } from '@senars/governance/risk-verdict';
import type { RuntimeLambda, SandboxAST } from './sandbox-types';
import type { SandboxEvalHost } from './sandbox-runtime';

/** Evaluate function call. */
export function evalCall(
  host: SandboxEvalHost,
  node: { type: 'call'; function: string; args: SandboxAST[] }
): unknown {
  const fn = host.context.functions.get(node.function);
  if (!fn) {
    throw new SenarsError(`Function not found: ${node.function}`, 'OPERATION_ERROR', {
      function: node.function,
    });
  }

  host.checkFuel(fn.fuelCost);
  host.context.depth++;
  if (host.context.depth > host.limits.maxDepth) {
    throw new SenarsError('Max recursion depth exceeded', 'BUDGET_EXCEEDED', {
      maxDepth: host.limits.maxDepth,
    });
  }

  let result: unknown;

  // Special built-in implementations that need unevaluated args
  switch (node.function) {
    case 'internal_range': {
      const n = host.evalNode(node.args[0]!) as number;
      result = Array.from({ length: Math.max(0, Math.floor(n)) }, (_, i) => i);
      break;
    }
    case 'internal_for_impl': {
      const varName = host.evalNode(node.args[0]!) as string;
      const range = host.evalNode(node.args[1]!) as unknown[];
      const body = node.args[2]!; // Pass unevaluated AST
      const maxIterations = host.evalNode(node.args[3]!) as number;
      result = evalForLoop(host, varName, range, body, maxIterations);
      break;
    }
    case 'internal_while_impl': {
      const cond = node.args[0]!; // Pass unevaluated AST
      const body = node.args[1]!; // Pass unevaluated AST
      const maxIterations = host.evalNode(node.args[2]!) as number;
      result = evalWhileLoop(host, cond, body, maxIterations);
      break;
    }
    case 'internal_map': {
      const list = host.evalNode(node.args[0]!) as unknown[];
      const lambda = host.evalNode(node.args[1]!) as RuntimeLambda; // Evaluated lambda object
      result = list.map((item) => applyLambda(host, lambda, [item]));
      break;
    }
    case 'internal_filter': {
      const list = host.evalNode(node.args[0]!) as unknown[];
      const lambda = host.evalNode(node.args[1]!) as RuntimeLambda; // Evaluated lambda object
      result = list.filter((item) => applyLambda(host, lambda, [item]) as boolean);
      break;
    }
    case 'internal_reduce': {
      const list = host.evalNode(node.args[0]!) as unknown[];
      const lambda = host.evalNode(node.args[1]!) as RuntimeLambda; // Evaluated lambda object
      const init = host.evalNode(node.args[2]!);
      let acc = init;
      for (const item of list) {
        acc = applyLambda(host, lambda, [acc, item]);
      }
      result = acc;
      break;
    }
    case 'internal_head': {
      const list = host.evalNode(node.args[0]!) as unknown[];
      result = list[0];
      break;
    }
    case 'internal_tail': {
      const list = host.evalNode(node.args[0]!) as unknown[];
      result = list.slice(1);
      break;
    }
    case 'risk-verdict': {
      // Default-library op (TODO15 §1.4/S2c stage-5, C22): the governance
      // risk×verdict matrix as a comparison the policy context can call.
      // The matrix reads only `status`, so the verdict is built from it.
      const riskClass = host.evalNode(node.args[0]!) as RiskClass;
      const status = host.evalNode(node.args[1]!) as string;
      if (!RISK_CLASSES.includes(riskClass)) {
        throw new SenarsError(`Unknown risk class: ${String(riskClass)}`, 'OPERATION_ERROR', {
          riskClass: String(riskClass),
        });
      }
      if (status !== 'proved' && status !== 'refuted' && status !== 'unknown') {
        throw new SenarsError(`Unknown verdict status: ${status}`, 'OPERATION_ERROR', {
          status,
        });
      }
      result = evaluateGate(riskClass, { status } as Parameters<typeof evaluateGate>[1]).decision;
      break;
    }
    default: {
      // Evaluate args for user-defined functions
      const args = node.args.map((arg) => host.evalNode(arg));
      // Execute user-defined function body with parameter bindings
      const prevVars = new Map<string, unknown>();
      for (let i = 0; i < fn.params.length; i++) {
        const param = fn.params[i]!;
        const prev = host.context.variables.get(param);
        prevVars.set(param, prev);
        host.context.variables.set(param, args[i]);
      }
      result = host.evalNode(fn.body);
      // Restore previous variable values
      for (const [param, prev] of prevVars) {
        if (prev === undefined) {
          host.context.variables.delete(param);
        } else {
          host.context.variables.set(param, prev);
        }
      }
      break;
    }
  }

  host.context.depth--;

  return host.consumeFuel(fn.fuelCost, `call:${node.function}`, result);
}

/** Evaluate for loop. */
export function evalForLoop(
  host: SandboxEvalHost,
  varName: string,
  range: unknown[],
  body: SandboxAST,
  maxIterations: number
): unknown {
  let result: unknown;
  const iterations = Math.min(range.length, maxIterations);

  for (let i = 0; i < iterations; i++) {
    host.checkLimits();
    const prev = host.context.variables.get(varName);
    host.context.variables.set(varName, range[i]!);
    result = host.evalNode(body);
    if (prev === undefined) {
      host.context.variables.delete(varName);
    } else {
      host.context.variables.set(varName, prev);
    }
  }
  return result;
}

/** Type guard for runtime lambda object. */
export function isRuntimeLambda(value: unknown): value is RuntimeLambda {
  return (
    typeof value === 'object' &&
    value !== null &&
    'params' in value &&
    'body' in value &&
    Array.isArray((value as RuntimeLambda).params) &&
    typeof (value as RuntimeLambda).body === 'object'
  );
}

/** Evaluate while loop. */
export function evalWhileLoop(
  host: SandboxEvalHost,
  cond: SandboxAST,
  body: SandboxAST,
  maxIterations: number
): unknown {
  let result: unknown;
  let iterations = 0;

  while (iterations < maxIterations) {
    host.checkLimits();
    const condition = host.evalNode(cond);
    if (!condition) break;
    result = host.evalNode(body);
    iterations++;
  }
  return result;
}

/** Apply a lambda (AST or evaluated lambda object) with arguments. */
export function applyLambda(
  host: SandboxEvalHost,
  lambda: RuntimeLambda | SandboxAST,
  args: unknown[]
): unknown {
  let lambdaObj: { params: string[]; body: SandboxAST };
  if (isRuntimeLambda(lambda)) {
    lambdaObj = lambda;
  } else {
    const ast = lambda as SandboxAST;
    if (ast.type !== 'lambda') {
      throw new SenarsError('Expected lambda AST node', 'PARSE_ERROR');
    }
    lambdaObj = { params: ast.params, body: ast.body };
  }
  const prevVars = new Map<string, unknown>();
  for (let i = 0; i < lambdaObj.params.length; i++) {
    const param = lambdaObj.params[i]!;
    const prev = host.context.variables.get(param);
    prevVars.set(param, prev);
    host.context.variables.set(param, args[i]);
  }
  const result = host.evalNode(lambdaObj.body);
  for (const [param, prev] of prevVars) {
    if (prev === undefined) {
      host.context.variables.delete(param);
    } else {
      host.context.variables.set(param, prev);
    }
  }
  return result;
}
