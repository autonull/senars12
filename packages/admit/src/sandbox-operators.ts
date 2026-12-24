/**
 * Sandbox operator and control-form evaluation.
 */

import { SenarsError } from '@senars/errors/senars-error';
import type { SandboxAST } from './sandbox-types';
import type { SandboxEvalHost } from './sandbox-runtime';

/** Evaluate operator. */
export function evalOperator(
  host: SandboxEvalHost,
  node: { type: 'operator'; operator: string; args: SandboxAST[] }
): unknown {
  if (host.limits.forbiddenOperators.includes(node.operator)) {
    throw new SenarsError(`Operator forbidden: ${node.operator}`, 'OPERATION_ERROR', {
      operator: node.operator,
    });
  }
  if (!host.limits.allowedOperators.includes(node.operator)) {
    throw new SenarsError(`Operator not allowed: ${node.operator}`, 'OPERATION_ERROR', {
      operator: node.operator,
    });
  }

  host.checkFuel(2);
  const args = node.args.map((arg) => host.evalNode(arg));

  // Simple operator evaluation
  switch (node.operator) {
    case 'add':
      return host.consumeFuel(2, 'add', (args[0] as number) + (args[1] as number));
    case 'sub':
      return host.consumeFuel(2, 'sub', (args[0] as number) - (args[1] as number));
    case 'mul':
      return host.consumeFuel(2, 'mul', (args[0] as number) * (args[1] as number));
    case 'div':
      return host.consumeFuel(2, 'div', (args[0] as number) / (args[1] as number));
    case 'mod':
      return host.consumeFuel(2, 'mod', (args[0] as number) % (args[1] as number));
    case 'lt':
      return host.consumeFuel(1, 'lt', (args[0] as number) < (args[1] as number));
    case 'gt':
      return host.consumeFuel(1, 'gt', (args[0] as number) > (args[1] as number));
    case 'lte':
      return host.consumeFuel(1, 'lte', (args[0] as number) <= (args[1] as number));
    case 'gte':
      return host.consumeFuel(1, 'gte', (args[0] as number) >= (args[1] as number));
    case 'eq':
      return host.consumeFuel(1, 'eq', args[0] === args[1]);
    case 'neq':
      return host.consumeFuel(1, 'neq', args[0] !== args[1]);
    case 'and':
      return host.consumeFuel(1, 'and', args[0] && args[1]);
    case 'or':
      return host.consumeFuel(1, 'or', args[0] || args[1]);
    case 'not':
      return host.consumeFuel(1, 'not', !args[0]);
    default:
      throw new SenarsError(`Operator not implemented: ${node.operator}`, 'OPERATION_ERROR', {
        operator: node.operator,
      });
  }
}

/** Evaluate if. */
export function evalIf(
  host: SandboxEvalHost,
  node: {
    type: 'if';
    condition: SandboxAST;
    thenBranch: SandboxAST;
    else?: SandboxAST;
  }
): unknown {
  host.checkFuel(1);
  const condition = host.evalNode(node.condition);
  if (condition) {
    return host.evalNode(node.thenBranch);
  } else if (node.else) {
    return host.evalNode(node.else);
  }
  return undefined;
}

/** Evaluate let. */
export function evalLet(
  host: SandboxEvalHost,
  node: {
    type: 'let';
    name: string;
    value: SandboxAST;
    body: SandboxAST;
  }
): unknown {
  host.checkFuel(1);
  const value = host.evalNode(node.value);
  const prev = host.context.variables.get(node.name);
  host.context.variables.set(node.name, value);
  const result = host.evalNode(node.body);
  if (prev === undefined) {
    host.context.variables.delete(node.name);
  } else {
    host.context.variables.set(node.name, prev);
  }
  return result;
}

/** Evaluate get. */
export function evalGet(
  host: SandboxEvalHost,
  node: { type: 'get'; object: SandboxAST; key: SandboxAST }
): unknown {
  host.checkFuel(1);
  const obj = host.evalNode(node.object);
  const key = host.evalNode(node.key);
  if (obj && typeof obj === 'object' && key !== undefined) {
    return host.consumeFuel(1, 'get', (obj as Record<string, unknown>)[String(key)]);
  }
  return undefined;
}

/** Evaluate set. */
export function evalSet(
  host: SandboxEvalHost,
  node: {
    type: 'set';
    object: SandboxAST;
    key: SandboxAST;
    value: SandboxAST;
  }
): unknown {
  host.checkFuel(2);
  const obj = host.evalNode(node.object);
  const key = host.evalNode(node.key);
  const value = host.evalNode(node.value);
  if (obj && typeof obj === 'object' && key !== undefined) {
    (obj as Record<string, unknown>)[String(key)] = value;
  }
  return value;
}

/** Evaluate print. */
export function evalPrint(host: SandboxEvalHost, node: { type: 'print'; value: SandboxAST }): void {
  host.checkFuel(1);
  const value = host.evalNode(node.value);
  console.log('[Sandbox]', value);
}
