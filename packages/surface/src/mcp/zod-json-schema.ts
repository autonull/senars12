/**
 * MCP Zod JSON Schema — Zod schema to JSON Schema conversion for MCP tools.
 */

/** Convert Zod schema to JSON Schema. */
export function zodToJSONSchema(zodType: any): {
  type: 'object';
  properties: Record<string, any>;
  required: string[];
} {
  const typeName = zodType._def?.typeName ?? 'unknown';
  if (typeName !== 'ZodObject') {
    return { type: 'object', properties: {}, required: [] };
  }

  const shape = zodType.shape as Record<string, any>;
  const properties: Record<string, any> = {};
  for (const [key, value] of Object.entries(shape)) {
    properties[key] = zodTypeToJSONSchemaProperty(value);
  }
  return {
    type: 'object',
    properties,
    required: Object.entries(shape)
      .filter(([, v]) => v._def?.typeName !== 'ZodOptional')
      .map(([k]) => k),
  };
}

/** Convert Zod type to JSON Schema property. */
export function zodTypeToJSONSchemaProperty(zodType: any): any {
  const typeName = zodType._def?.typeName ?? 'unknown';
  switch (typeName) {
    case 'ZodString':
      return { type: 'string' };
    case 'ZodNumber':
      return { type: 'number' };
    case 'ZodBoolean':
      return { type: 'boolean' };
    case 'ZodArray':
      return { type: 'array', items: zodTypeToJSONSchemaProperty(zodType.element) };
    case 'ZodOptional':
      return zodTypeToJSONSchemaProperty(zodType.unwrap());
    case 'ZodNullable':
      return zodTypeToJSONSchemaProperty(zodType.unwrap());
    case 'ZodDefault':
      return zodTypeToJSONSchemaProperty(zodType._def.innerType);
    case 'ZodObject': {
      const shape = zodType.shape as Record<string, any>;
      const properties: Record<string, any> = {};
      for (const [key, value] of Object.entries(shape)) {
        properties[key] = zodTypeToJSONSchemaProperty(value);
      }
      return {
        type: 'object',
        properties,
        required: Object.entries(shape)
          .filter(([, v]) => v._def?.typeName !== 'ZodOptional')
          .map(([k]) => k),
      };
    }
    case 'ZodUnion': {
      return { type: 'object', properties: {}, required: [] }; // anyOf not supported in JSONSchemaProperty
    }
    case 'ZodEnum': {
      return { type: 'string', enum: zodType._def.values };
    }
    case 'ZodLiteral': {
      return { type: 'string', const: zodType._def.value };
    }
    case 'ZodRecord': {
      return {
        type: 'object',
        additionalProperties: zodTypeToJSONSchemaProperty(zodType._def.valueType),
      };
    }
    default:
      return { type: 'object' };
  }
}
