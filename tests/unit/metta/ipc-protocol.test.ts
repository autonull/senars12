import {
  AtomKind,
  atomFromJson,
  atomToJson,
  deserialize,
  expr,
  type IPCMessage,
  MeTTaAtomJsonSchema,
  num,
  serialize,
  str,
  sym,
  varr,
  type MeTTaAtom,
} from '@senars/metta';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';

const atoms: MeTTaAtom[] = [
  sym('bird'),
  varr('x'),
  num(42),
  str('hello'),
  expr(sym('+'), num(2), num(3)),
  { kind: AtomKind.Grounded, op: 'add', args: [num(1), num(2)] },
];

describe('MeTTa IPC protocol', () => {
  it('validates and round-trips every atom kind through the shared JSON schema', () => {
    for (const atom of atoms) {
      const json = atomToJson(atom);
      expect(v.parse(MeTTaAtomJsonSchema, json)).toEqual(json);
      expect(atomFromJson(json)).toEqual(atom);
    }
  });

  it('serializes IPC payloads with the shared atom JSON shape and round-trips messages', () => {
    const pattern = expr(sym('='), expr(sym('add'), varr('x'), num(0)), varr('x'));
    const messages: IPCMessage[] = [
      { type: 'query', id: 'q1', pattern },
      { type: 'result', id: 'q1', results: atoms },
      { type: 'error', id: 'q1', error: 'failed' },
    ];
    for (const message of messages) {
      expect(deserialize(serialize(message))).toEqual(message);
    }
    const wire = JSON.parse(new TextDecoder().decode(serialize(messages[0]!))) as {
      pattern: unknown;
    };
    expect(wire.pattern).toEqual(atomToJson(pattern));
  });

  it('rejects malformed or legacy numeric IPC payloads', () => {
    const legacy = JSON.stringify({
      type: 'query',
      id: 'q1',
      pattern: { kind: AtomKind.Symbol, value: 'bird' },
    });
    expect(() => deserialize(new TextEncoder().encode(legacy))).toThrow();
  });
});
