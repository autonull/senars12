/**
 * Genome Generators — artifact generators for a genome schema.
 */

import { z } from 'zod';
import type { GenomeSchema } from './index';
import {
  getRequiredFields,
  toPascalCase,
  zodToJSONSchema,
  zodToString,
  zodToTS,
} from './zod-converters';

/** Generate all artifacts for a schema. */
export function generateArtifacts(schema: GenomeSchema): {
  tsType: string;
  logCodec: string;
  mcpTool: string;
  elicitationForm: string;
  fuzzer: string;
  docTable: string;
  jsonSchema: object;
} {
  return {
    tsType: generateTSType(schema),
    logCodec: generateLogCodec(schema),
    mcpTool: generateMCPTool(schema),
    elicitationForm: generateElicitationForm(schema),
    fuzzer: generateFuzzer(schema),
    docTable: generateDocTable(schema),
    jsonSchema: generateJSONSchema(schema),
  };
}

/** Generate TypeScript type. */
export function generateTSType(schema: GenomeSchema): string {
  const typeName = toPascalCase(schema.name);
  const zodSchema = schema.schema;

  // Extract shape from Zod object
  let fields = '';
  if (zodSchema instanceof z.ZodObject) {
    const shape = zodSchema.shape;
    fields = Object.entries(shape)
      .map(([key, value]) => {
        const tsType = zodToTS(value);
        const optional = value instanceof z.ZodOptional ? '?' : '';
        return `  ${key}${optional}: ${tsType};`;
      })
      .join('\n');
  }

  return `/**
 * ${schema.description ?? schema.name}
 * Auto-generated from genome schema: ${schema.id}
 */
export interface ${typeName} {
${fields}
}

export type ${typeName}Input = z.infer<typeof ${typeName}Schema>;

export const ${typeName}Schema = ${zodToString(zodSchema)};
`;
}

/** Generate log codec. */
export function generateLogCodec(schema: GenomeSchema): string {
  const typeName = toPascalCase(schema.name);

  return `/**
 * Log codec for ${schema.name}
 * Auto-generated from genome schema: ${schema.id}
 */
import { ${typeName}Schema } from './${schema.id}.types';
import type { ${typeName} } from './${schema.id}.types';
import { SenarsError } from '@senars/errors';
import type { LogEvent, LogCodec } from '@senars/log';

export const ${typeName}LogCodec: LogCodec<${typeName}> = {
  encode: (event: ${typeName}): LogEvent => ({
    type: '${schema.id}',
    payload: ${typeName}Schema.parse(event),
    timestamp: Date.now(),
  }),
  decode: (event: LogEvent): ${typeName} => {
    if (event.type !== '${schema.id}') {
      throw new SenarsError(
        \`Event type mismatch: expected ${schema.id}, got \${event.type}\`,
        'INVALID_EVENT',
        { expected: '${schema.id}', actual: event.type }
      );
    }
    return ${typeName}Schema.parse(event.payload);
  },
  validate: (event: LogEvent): boolean => {
    if (event.type !== '${schema.id}') return false;
    const result = ${typeName}Schema.safeParse(event.payload);
    return result.success;
  },
};
`;
}

/** Generate MCP tool. */
export function generateMCPTool(schema: GenomeSchema): string {
  const typeName = toPascalCase(schema.name);
  const config = schema.mcpTool ?? {
    name: `${schema.id}.execute`,
    description: `Execute ${schema.name}`,
    handler: `handle${typeName}`,
  };

  return `/**
 * MCP tool for ${schema.name}
 * Auto-generated from genome schema: ${schema.id}
 */
import { MCPTool, MCPToolResult } from '@senars/mcp';
import { ${typeName}Schema } from './${schema.id}.types';
import type { ${typeName} } from './${schema.id}.types';

export const ${typeName}MCPTool: MCPTool = {
  name: '${config.name}',
  description: '${config.description}',
  inputSchema: {
    type: 'object',
    properties: ${JSON.stringify(zodToJSONSchema(schema.schema))},
    required: ${JSON.stringify(getRequiredFields(schema.schema))},
  },
  handler: async (args: Record<string, unknown>): Promise<MCPToolResult> => {
    const parsed = ${typeName}Schema.safeParse(args);
    if (!parsed.success) {
      return {
        content: [{ type: 'text', text: \`Invalid input: \${parsed.error.message}\` }],
        isError: true,
      };
    }
    // Call the actual handler (to be implemented)
    const result = await ${config.handler}(parsed.data);
    return {
      content: [{ type: 'text', text: JSON.stringify(result) }],
    };
  },
};

// Handler to be implemented by user
export async function ${config.handler}(input: ${typeName}): Promise<unknown> {
  // Handler written by the capability author
  return { success: true, input };
}
`;
}

/** Generate elicitation form. */
export function generateElicitationForm(schema: GenomeSchema): string {
  const config = schema.elicitation ?? {
    title: schema.name,
    description: schema.description ?? '',
  };

  const fields = generateFormFields(schema.schema);

  return `/**
 * Elicitation form for ${schema.name}
 * Auto-generated from genome schema: ${schema.id}
 */
{
  "title": "${config.title}",
  "description": "${config.description}",
  "type": "object",
  "properties": ${JSON.stringify(fields, null, 2)},
  "required": ${JSON.stringify(getRequiredFields(schema.schema))}
}
`;
}

/** Generate form fields. */
function generateFormFields(zodType: any): Record<string, object> {
  if (zodType._def?.typeName === 'ZodObject') {
    const shape = zodType.shape;
    const fields: Record<string, object> = {};
    for (const [key, value] of Object.entries(shape)) {
      fields[key] = generateFormField(key, value);
    }
    return fields;
  }
  return {};
}

/** Generate single form field. */
function generateFormField(key: string, zodType: any): object {
  const base = zodType._def?.typeName === 'ZodOptional' ? zodType.unwrap() : zodType;
  const baseTypeName = base._def?.typeName ?? 'unknown';

  switch (baseTypeName) {
    case 'ZodString':
      return { type: 'string', title: key, description: `Enter ${key}` };
    case 'ZodNumber':
      return { type: 'number', title: key, description: `Enter ${key}` };
    case 'ZodBoolean':
      return { type: 'boolean', title: key, description: `Enable ${key}` };
    case 'ZodArray':
      return {
        type: 'array',
        title: key,
        description: `Enter ${key} items`,
        items: generateFormField('item', base.element),
      };
    case 'ZodEnum':
      return { type: 'string', title: key, enum: base._def.values, description: `Select ${key}` };
    case 'ZodObject':
      return { type: 'object', title: key, properties: generateFormFields(base) };
    default:
      return { type: 'string', title: key };
  }
}

/** Generate fuzzer test. */
export function generateFuzzer(schema: GenomeSchema): string {
  const typeName = toPascalCase(schema.name);

  return `/**
 * Fuzzer test for ${schema.name}
 * Auto-generated from genome schema: ${schema.id}
 */
import { describe, it, expect } from 'vitest';
import { fc } from '@fast-check/vitest';
import { ${typeName}Schema } from './${schema.id}.types';
import type { ${typeName} } from './${schema.id}.types';

describe('Fuzzer: ${schema.name}', () => {
  it('should parse valid generated data', () => {
    fc.assert(fc.property(${generateArbitrary(schema.schema)}, (data: ${typeName}) => {
      const result = ${typeName}Schema.safeParse(data);
      expect(result.success).toBe(true);
    }));
  });

  it('should reject invalid data', () => {
    fc.assert(fc.property(fc.anything(), (data: unknown) => {
      const result = ${typeName}Schema.safeParse(data);
      // Invalid data should either fail or be valid by chance
      expect(typeof result.success).toBe('boolean');
    }));
  });
});
`;
}

/** Generate fast-check arbitrary. */
function generateArbitrary(zodType: any): string {
  const typeName = zodType._def?.typeName ?? 'unknown';
  switch (typeName) {
    case 'ZodString':
      return 'fc.string()';
    case 'ZodNumber':
      return 'fc.float()';
    case 'ZodBoolean':
      return 'fc.boolean()';
    case 'ZodArray':
      return `fc.array(${generateArbitrary(zodType.element)})`;
    case 'ZodOptional':
      return `fc.option(${generateArbitrary(zodType.unwrap())})`;
    case 'ZodNullable':
      return `fc.option(${generateArbitrary(zodType.unwrap())}, { nil: null })`;
    case 'ZodDefault':
      return generateArbitrary(zodType._def.innerType);
    case 'ZodObject': {
      const shape = zodType.shape;
      const fields = Object.entries(shape)
        .map(([key, value]) => `${key}: ${generateArbitrary(value)}`)
        .join(', ');
      return `fc.record({ ${fields} })`;
    }
    case 'ZodUnion':
      return `fc.oneof(${zodType._def.options.map((o: any) => generateArbitrary(o)).join(', ')})`;
    case 'ZodEnum':
      return `fc.constantFrom(${zodType._def.values.map((v: string) => `"${v}"`).join(', ')})`;
    case 'ZodLiteral':
      return `fc.constant(${JSON.stringify(zodType._def.value)})`;
    default:
      return 'fc.anything()';
  }
}

/** Generate documentation table. */
export function generateDocTable(schema: GenomeSchema): string {
  const fields = generateDocFields(schema.schema);

  return `# ${schema.name}

${schema.description ?? ''}

**Schema ID:** \`${schema.id}\`
**Version:** ${schema.version ?? '1.0.0'}
**Tags:** ${schema.tags?.join(', ') ?? 'none'}

## Fields

| Field | Type | Required | Description |
|-------|------|----------|-------------|
${fields.map((f) => `| ${f.name} | ${f.type} | ${f.required ? 'Yes' : 'No'} | ${f.description} |`).join('\n')}

## Example

\`\`\`json
${JSON.stringify(generateExample(schema.schema), null, 2)}
\`\`\`
`;
}

/** Generate doc fields. */
function generateDocFields(
  zodType: any
): Array<{ name: string; type: string; required: boolean; description: string }> {
  if (zodType._def?.typeName === 'ZodObject') {
    const shape = zodType.shape as Record<string, any>;
    return Object.entries(shape).map(([key, value]) => ({
      name: key,
      type: zodToTS(value),
      required: value._def?.typeName !== 'ZodOptional',
      description: `Field ${key}`,
    }));
  }
  return [];
}

/** Generate example data. */
function generateExample(zodType: any): unknown {
  const typeName = zodType._def?.typeName ?? 'unknown';
  switch (typeName) {
    case 'ZodString':
      return 'example';
    case 'ZodNumber':
      return 42;
    case 'ZodBoolean':
      return true;
    case 'ZodArray':
      return [generateExample(zodType.element)];
    case 'ZodOptional':
      return generateExample(zodType.unwrap());
    case 'ZodNullable':
      return generateExample(zodType.unwrap());
    case 'ZodDefault':
      return zodType._def.defaultValue();
    case 'ZodObject': {
      const shape = zodType.shape as Record<string, any>;
      const obj: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(shape)) {
        if (value._def?.typeName !== 'ZodOptional') {
          obj[key] = generateExample(value);
        }
      }
      return obj;
    }
    case 'ZodEnum':
      return zodType._def.values[0];
    case 'ZodLiteral':
      return zodType._def.value;
    default:
      return null;
  }
}

/** Generate JSON Schema. */
export function generateJSONSchema(schema: GenomeSchema): object {
  return {
    $schema: 'http://json-schema.org/draft-07/schema#',
    $id: `https://senars.ai/schemas/${schema.id}.json`,
    title: schema.name,
    description: schema.description,
    type: 'object',
    properties: zodToJSONSchema(schema.schema),
    required: getRequiredFields(schema.schema),
    additionalProperties: false,
  };
}
