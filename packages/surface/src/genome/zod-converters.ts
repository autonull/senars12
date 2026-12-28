/**
 * Zod Converters — Zod type → TS type / string / JSON Schema conversions.
 *
 * Every Zod kind is registered once in {@link ZOD_KIND}, so adding a kind is
 * one edit instead of three switch edits.
 */

/** Convert a schema name to PascalCase. */
export function toPascalCase(str: string): string {
  return str
    .split(/[-_\s]+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join('');
}

/** Converters for one Zod kind: TS type, Zod string, JSON Schema. */
type Conv = {
  ts: (t: any) => string;
  str: (t: any) => string;
  json: (t: any) => object;
};

/** One source of truth for every Zod kind the converters support. */
const ZOD_KIND: ReadonlyMap<string, Conv> = new Map<string, Conv>([
  ['ZodString', { ts: () => 'string', str: () => 'z.string()', json: () => ({ type: 'string' }) }],
  ['ZodNumber', { ts: () => 'number', str: () => 'z.number()', json: () => ({ type: 'number' }) }],
  ['ZodBoolean', { ts: () => 'boolean', str: () => 'z.boolean()', json: () => ({ type: 'boolean' }) }],
  ['ZodArray', { ts: (t) => `${zodToTS(t.element)}[]`, str: (t) => `z.array(${zodToString(t.element)})`, json: (t) => ({ type: 'array', items: zodToJSONSchema(t.element) }) }],
  ['ZodOptional', { ts: (t) => `${zodToTS(t.unwrap())} | undefined`, str: (t) => `${zodToString(t.unwrap())}.optional()`, json: zodToJSONSchema }],
  ['ZodNullable', { ts: (t) => `${zodToTS(t.unwrap())} | null`, str: (t) => `${zodToString(t.unwrap())}.nullable()`, json: zodToJSONSchema }],
  ['ZodDefault', { ts: (t) => zodToTS(t._def.innerType), str: (t) => `${zodToString(t._def.innerType)}.default(${JSON.stringify(t._def.defaultValue())})`, json: (t) => zodToJSONSchema(t._def.innerType) }],
  ['ZodObject', {
    ts: (t) => `{ ${Object.entries(t.shape as Record<string, any>).map(([k, v]) => `${k}${v._def?.typeName === 'ZodOptional' ? '?' : ''}: ${zodToTS(v)}`).join('; ')} }`,
    str: (t) => `z.object({\n${Object.entries(t.shape).map(([k, v]) => `    ${k}: ${zodToString(v)}`).join(',\n')}\n  })`,
    json: (t) => { const p: Record<string, object> = {}; for (const [k, v] of Object.entries(t.shape)) p[k] = zodToJSONSchema(v); return { type: 'object', properties: p }; },
  }],
  ['ZodUnion', { ts: (t) => t._def.options.map((o: any) => zodToTS(o)).join(' | '), str: (t) => `z.union([${t._def.options.map((o: any) => zodToString(o)).join(', ')}])`, json: (t) => ({ anyOf: t._def.options.map((o: any) => zodToJSONSchema(o)) }) }],
  ['ZodEnum', { ts: (t) => t._def.values.map((v: string) => `"${v}"`).join(' | '), str: (t) => `z.enum([${t._def.values.map((v: string) => `"${v}"`).join(', ')}])`, json: (t) => ({ type: 'string', enum: t._def.values }) }],
  ['ZodLiteral', { ts: (t) => JSON.stringify(t._def.value), str: (t) => `z.literal(${JSON.stringify(t._def.value)})`, json: (t) => ({ const: t._def.value }) }],
  ['ZodRecord', { ts: (t) => `Record<string, ${zodToTS(t._def.valueType)}>`, str: (t) => `z.record(${zodToString(t._def.valueType)})`, json: (t) => ({ type: 'object', additionalProperties: zodToJSONSchema(t._def.valueType) }) }],
  ['ZodMap', { ts: (t) => `Map<${zodToTS(t._def.keyType)}, ${zodToTS(t._def.valueType)}>`, str: (t) => `z.map([${zodToString(t._def.keyType)}, ${zodToString(t._def.valueType)}])`, json: () => ({ type: 'object' }) }],
  ['ZodTuple', { ts: (t) => `[${t._def.items.map((i: any) => zodToTS(i)).join(', ')}]`, str: (t) => `z.tuple([${t._def.items.map((i: any) => zodToString(i)).join(', ')}])`, json: () => ({ type: 'object' }) }],
]);

/** Convert Zod type to TypeScript type. */
export function zodToTS(zodType: any): string {
  return ZOD_KIND.get(zodType._def?.typeName ?? 'unknown')?.ts(zodType) ?? 'unknown';
}

/** Convert Zod schema to string representation. */
export function zodToString(zodType: any): string {
  const c = ZOD_KIND.get(zodType._def?.typeName ?? 'unknown');
  return c ? c.str(zodType) : 'z.unknown()';
}

/** Convert Zod schema to JSON Schema properties. */
export function zodToJSONSchema(zodType: any): object {
  const c = ZOD_KIND.get(zodType._def?.typeName ?? 'unknown');
  return c ? c.json(zodType) : { type: 'object' };
}

/** Get required fields from Zod object. */
export function getRequiredFields(zodType: any): string[] {
  if (zodType._def?.typeName === 'ZodObject') {
    return Object.entries(zodType.shape as Record<string, any>)
      .filter(([, v]) => v._def?.typeName !== 'ZodOptional')
      .map(([k]) => k);
  }
  return [];
}
