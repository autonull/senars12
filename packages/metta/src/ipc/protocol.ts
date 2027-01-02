import * as v from 'valibot';
import { atomFromJson, atomToJson, type MeTTaAtom } from '../types/ast';
import { MeTTaAtomJsonSchema } from '../types/ast-json';

export type IPCMessage =
  | { type: 'query'; id: string; pattern: MeTTaAtom }
  | { type: 'result'; id: string; results: MeTTaAtom[] }
  | { type: 'error'; id: string; error: string };

const IPCMessageWireSchema = v.union([
  v.object({ type: v.literal('query'), id: v.string(), pattern: MeTTaAtomJsonSchema }),
  v.object({ type: v.literal('result'), id: v.string(), results: v.array(MeTTaAtomJsonSchema) }),
  v.object({ type: v.literal('error'), id: v.string(), error: v.string() }),
]);

export function serialize(msg: IPCMessage): Uint8Array {
  const wire =
    msg.type === 'query'
      ? { ...msg, pattern: atomToJson(msg.pattern) }
      : msg.type === 'result'
        ? { ...msg, results: msg.results.map(atomToJson) }
        : msg;
  return new TextEncoder().encode(JSON.stringify(wire));
}

export function deserialize(bytes: Uint8Array): IPCMessage {
  const parsed = v.parse(IPCMessageWireSchema, JSON.parse(new TextDecoder().decode(bytes)));
  if (parsed.type === 'query') {
    return { type: 'query', id: parsed.id, pattern: atomFromJson(parsed.pattern) };
  }
  if (parsed.type === 'result') {
    return { type: 'result', id: parsed.id, results: parsed.results.map(atomFromJson) };
  }
  return { type: 'error', id: parsed.id, error: parsed.error };
}
