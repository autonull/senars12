/**
 * The MeTTa engine as a `MettaPort` — the whole of the MeTTa surface `nar`
 * consumes, behind the interface that lets `nar` sit below `metta` in the
 * layering. One runtime, one parser, three methods.
 */
import type { MettaPort } from '@senars/agent';
import { Effect } from 'effect';
import { parseMeTTa } from '../parser/runtime';
import { createMeTTa, type MeTTaRuntime } from '../runtime/builder';
import { AtomKind, type MeTTaAtom } from '../types/ast';
import { MettaCommandParser } from './MettaCommandParser';

export function formatMeTTaAtom(atom: MeTTaAtom): string {
  switch (atom.kind) {
    case AtomKind.Symbol:
      return atom.value;
    case AtomKind.Variable:
      return `$${atom.name}`;
    case AtomKind.Number:
      return String(atom.value);
    case AtomKind.String:
      return `"${atom.value}"`;
    case AtomKind.Expression:
      return `(${formatMeTTaAtom(atom.operator)} ${atom.args.map(formatMeTTaAtom).join(' ')})`;
    case AtomKind.Grounded:
      return `{${atom.op}}`;
  }
}

export async function evaluateMeTTaExpression(
  expression: string,
  runtime: MeTTaRuntime = createMeTTa()
): Promise<MeTTaAtom> {
  return Effect.runPromise(runtime.evaluate(parseMeTTa(expression)));
}

export function createMettaPort(runtime: MeTTaRuntime = createMeTTa()): MettaPort {
  const commandParser = new MettaCommandParser();

  return {
    parseCommands: (text) => commandParser.parse(text),

    query: async (expression) => {
      try {
        const result = await Effect.runPromise(runtime.evaluate(parseMeTTa(expression)));
        return [result];
      } catch {
        return [];
      }
    },

    loadProgram: async (program) => {
      await Effect.runPromise(runtime.evaluate(parseMeTTa(program)));
      return program;
    },
  };
}
