/**
 * Zod Converters — Zod type → TS type / string / JSON Schema conversions.
 */

import { z } from 'zod';

/** Convert a schema name to PascalCase. */
export function toPascalCase(str: string): string {
  return str
    .split(/[-_\s]+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join('');
}

/** Convert Zod type to TypeScript type. */
export function zodToTS(zodType: any): string {
  const typeName = zodType._def?.typeName ?? 'unknown';
  switch (typeName) {
    case 'ZodString':
      return 'string';
    case 'ZodNumber':
      return 'number';
    case 'ZodBoolean':
      return 'boolean';
    case 'ZodArray':
      return `${zodToTS(zodType.element)}[]`;
    case 'ZodOptional':
      return `${zodToTS(zodType.unwrap())} | undefined`;
    case 'ZodNullable':
      return `${zodToTS(zodType.unwrap())} | null`;
    case 'ZodDefault':
      return zodToTS(zodType._def.innerType);
    case 'ZodObject': {
      const shape = zodType.shape as Record<string, any>;
      const fields = Object.entries(shape)
        .map(([key, value]) => {
          const optional = value._def?.typeName === 'ZodOptional' ? '?' : '';
          return `${key}${optional}: ${zodToTS(value)}`;
        })
        .join('; ');
      return `{ ${fields} }`;
    }
    case 'ZodUnion':
      return zodType._def.options.map((o: any) => zodToTS(o)).join(' | ');
    case 'ZodEnum':
      return zodType._def.values.map((v: string) => `"${v}"`).join(' | ');
    case 'ZodLiteral':
      return JSON.stringify(zodType._def.value);
    case 'ZodRecord':
      return `Record<string, ${zodToTS(zodType._def.valueType)}>`;
    case 'ZodMap':
      return `Map<${zodToTS(zodType._def.keyType)}, ${zodToTS(zodType._def.valueType)}>`;
    case 'ZodTuple':
      return `[${zodType._def.items.map((i: any) => zodToTS(i)).join(', ')}]`;
    default:
      return 'unknown';
  }
}

/** Convert Zod schema to string representation. */
export function zodToString(zodType: any): string {
  const typeName = zodType._def?.typeName ?? 'unknown';
  switch (typeName) {
    case 'ZodString':
      return 'z.string()';
    case 'ZodNumber':
      return 'z.number()';
    case 'ZodBoolean':
      return 'z.boolean()';
    case 'ZodArray':
      return `z.array(${zodToString(zodType.element)})`;
    case 'ZodOptional':
      return `${zodToString(zodType.unwrap())}.optional()`;
    case 'ZodNullable':
      return `${zodToString(zodType.unwrap())}.nullable()`;
    case 'ZodDefault':
      return `${zodToString(zodType._def.innerType)}.default(${JSON.stringify(zodType._def.defaultValue())})`;
    case 'ZodObject': {
      const shape = zodType.shape;
      const fields = Object.entries(shape)
        .map(([key, value]) => `    ${key}: ${zodToString(value)}`)
        .join(',\n');
      return `z.object({\n${fields}\n  })`;
    }
    case 'ZodUnion':
      return `z.union([${zodType._def.options.map((o: any) => zodToString(o)).join(', ')}])`;
    case 'ZodEnum':
      return `z.enum([${zodType._def.values.map((v: string) => `"${v}"`).join(', ')}])`;
    case 'ZodLiteral':
      return `z.literal(${JSON.stringify(zodType._def.value)})`;
    case 'ZodRecord':
      return `z.record(${zodToString(zodType._def.valueType)})`;
    case 'ZodMap':
      return `z.map([${zodToString(zodType._def.keyType)}, ${zodToString(zodType._def.valueType)}])`;
    case 'ZodTuple':
      return `z.tuple([${zodType._def.items.map((i: any) => zodToString(i)).join(', ')}])`;
    default:
      return 'z.unknown()';
  }
}

/** Convert Zod schema to JSON Schema properties. */
export function zodToJSONSchema(zodType: any): object {
  const typeName = zodType._def?.typeName ?? 'unknown';
  switch (typeName) {
    case 'ZodString':
      return { type: 'string' };
    case 'ZodNumber':
      return { type: 'number' };
    case 'ZodBoolean':
      return { type: 'boolean' };
    case 'ZodArray':
      return { type: 'array', items: zodToJSONSchema(zodType.element) };
    case 'ZodOptional':
      return zodToJSONSchema(zodType.unwrap());
    case 'ZodNullable':
      return zodToJSONSchema(zodType.unwrap());
    case 'ZodDefault':
      return zodToJSONSchema(zodType._def.innerType);
    case 'ZodObject': {
      const shape = zodType.shape;
      const properties: Record<string, object> = {};
      for (const [key, value] of Object.entries(shape)) {
        properties[key] = zodToJSONSchema(value);
      }
      return { type: 'object', properties };
    }
    case 'ZodUnion':
      return { anyOf: zodType._def.options.map((o: any) => zodToJSONSchema(o)) };
    case 'ZodEnum':
      return { type: 'string', enum: zodType._def.values };
    case 'ZodLiteral':
      return { const: zodType._def.value };
    case 'ZodRecord':
      return {
        type: 'object',
        additionalProperties: zodToJSONSchema(zodType._def.valueType),
      };
    default:
      return { type: 'object' };
  }
}

/** Get required fields from Zod object. */
export function getRequiredFields(zodType: any): string[] {
  if (zodType._def?.typeName === 'ZodObject') {
    const shape = zodType.shape as Record<string, any>;
    return Object.entries(shape)
      .filter(([, value]) => value._def?.typeName !== 'ZodOptional')
      .map(([key]) => key);
  }
  return [];
}
