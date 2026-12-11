import type { CognitiveStimulus, Context, Derivation, EngineId, ToolResult } from '@senars/engine';
import { BaseEngine } from '@senars/engine';
import { extractExpression, type ArithmeticNode } from '@senars/util/text';
import { Effect } from 'effect';
import { parseMeTTa } from '../parser/runtime';
import { createMeTTa, type MeTTaRuntime } from '../runtime/builder';
import type { MeTTaAtom } from '../types/ast';
import { AtomKind, type ExpressionAtom } from '../types/ast';

function atomToString(atom: MeTTaAtom): string {
  switch (atom.kind) {
    case AtomKind.Symbol:
      return (atom as { readonly value: string }).value;
    case AtomKind.Variable:
      return `$${(atom as { readonly name: string }).name}`;
    case AtomKind.Number:
      return String((atom as { readonly value: number }).value);
    case AtomKind.String:
      return `"${(atom as { readonly value: string }).value}"`;
    case AtomKind.Expression: {
      const expr = atom as ExpressionAtom;
      const args = expr.args.map((a: MeTTaAtom) => atomToString(a)).join(' ');
      return `(${atomToString(expr.operator)} ${args})`;
    }
    case AtomKind.Grounded:
      return `{${(atom as { readonly op: string }).op}}`;
    default:
      return String(atom);
  }
}

/**
 * Bounded computable-stimulus extraction (N13-S3, word forms S27): one binary
 * arithmetic operation in prose (`What is 2+2?`, `seventeen plus
 * twenty-five`) becomes a MeTTa program, from the shared normalised operands
 * in `@senars/util/text` — numeric literals only, so the constructed program
 * cannot inject syntax.
 */
/**
 * Evaluate a bounded arithmetic expression stepwise: the runtime evaluates
 * flat operations over literals exactly, but does not evaluate nested
 * expression arguments, so each folded node is evaluated as it is built
 * (conventional precedence) and the full nested form is shown as the program.
 */
const evaluateArithmetic = async (
  runtime: MeTTaRuntime,
  text: string
): Promise<string | null> => {
  const expression = extractExpression(text);
  if (!expression) return null;
  const evaluateBinary = async (operator: string, lhs: string, rhs: string): Promise<string> =>
    atomToString(
      await Effect.runPromise(runtime.evaluate(parseMeTTa(`(${operator} ${lhs} ${rhs})`)))
    );
  const evaluateNode = async (
    node: ArithmeticNode
  ): Promise<{ program: string; value: string }> => {
    if ('value' in node) return { program: node.value, value: node.value };
    const lhs = await evaluateNode(node.lhs);
    const rhs = await evaluateNode(node.rhs);
    return {
      program: `(${node.operator} ${lhs.program} ${rhs.program})`,
      value: await evaluateBinary(node.operator, lhs.value, rhs.value),
    };
  };
  const { program, value } = await evaluateNode(expression);
  return `${program} = ${value}`;
};

export class MettaEngine extends BaseEngine {
  readonly id: EngineId = 'metta';
  readonly provides = new Set([
    'pattern-match',
    'rewrite',
    'query',
    'multi-space',
    'skill-execution',
  ]);

  #runtime: MeTTaRuntime | null = null;

  constructor(runtime?: MeTTaRuntime) {
    super();
    this.#runtime = runtime ?? null;
  }

  get runtime(): MeTTaRuntime | null {
    return this.#runtime;
  }

  async reason(stimulus: CognitiveStimulus, _context: Context): Promise<Derivation[]> {
    if (!this.#runtime) return [];
    const text = stimulus.text;

    // Two stimulus shapes: explicit `metta:` programs, and bounded
    // arithmetic-shaped prose (N13-S3). Anything else — and any evaluation
    // error — yields no derivations, never a surfaced failure.
    try {
      if (text.startsWith('metta:')) {
        const parsed = parseMeTTa(text.slice(6));
        const result = await Effect.runPromise(this.#runtime.evaluate(parsed));
        return [{ term: atomToString(result), timestamp: Date.now() }];
      }
      const term = await evaluateArithmetic(this.#runtime, text);
      return term ? [{ term, timestamp: Date.now() }] : [];
    } catch {
      return [];
    }
  }

  async query(pattern: string): Promise<unknown[]> {
    if (!this.#runtime) return [];
    try {
      const program = parseMeTTa(pattern);
      const result = await Effect.runPromise(this.#runtime.evaluate(program));
      return [result];
    } catch {
      return [];
    }
  }

  async persist(): Promise<void> {
    // Persistence handled by Effect runtime if needed
  }

  async load(): Promise<void> {
    // Loading handled by Effect runtime if needed
  }

  protected async doInitialize(): Promise<void> {
    if (!this.#runtime) {
      this.#runtime = createMeTTa();
    }
  }

  protected async doShutdown(): Promise<void> {
    // Effect runtimes don't need explicit shutdown
  }

  protected override doAbsorb(_result: ToolResult): void {
    // MeTTa can learn from tool results in future
  }
}
