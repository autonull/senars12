export interface ComponentSpec {
  name: string;
  version: string;
  description: string;
  props: Record<string, PropSpec>;
  state: Record<string, PropSpec>;
  events: Record<string, EventSpec>;
  capabilities: string[];
  ai: {
    purpose: string;
    variants: string[];
    patterns: string[];
    antiPatterns: string[];
    related: string[];
    complexity: 'simple' | 'medium' | 'complex';
  };
}

export interface PropSpec {
  type: 'string' | 'number' | 'boolean' | 'enum' | 'object' | 'array';
  required?: boolean;
  default?: unknown;
  enum?: string[];
  description?: string;
}

export interface EventSpec {
  payload: string;
  description?: string;
}

export function generateComponent(spec: ComponentSpec): string {
  const propsSchema = generateZodSchema(spec, 'Props');
  const stateSchema = generateZodSchema(spec, 'State');
  const eventsSchema = generateZodSchema(spec, 'Events');
  const capabilities = spec.capabilities.map((c) => `    ${c}: ${c}Capability,`).join('\n');
  const defaults = generateDefaults(spec.props);

  return `import { z } from 'zod';
import { html } from '../core/types.js';
import type { Component, Spec } from '../core/types.js';
import { composeComponent, defineSpec } from '../core/component.js';
${spec.capabilities.map((c) => `import { ${c.charAt(0).toUpperCase() + c.slice(1)}Capability } from '../capabilities/${c}.js';`).join('\n')}

${propsSchema}

${stateSchema}

${eventsSchema}

export const ${spec.name}Spec = defineSpec({
  props: ${spec.name}PropsSchema,
  state: ${spec.name}StateSchema,
  events: ${spec.name}EventsSchema,
  derived: {},
});

export const ${spec.name}Component = composeComponent({
  name: '${spec.name}',
  version: '${spec.version}',
  spec: ${spec.name}Spec,
  capabilities: {
${capabilities}
  },
  defaults: {
${defaults}
  },
  ai: {
    purpose: '${spec.ai.purpose}',
    variants: ${JSON.stringify(spec.ai.variants)},
    patterns: ${JSON.stringify(spec.ai.patterns)},
    antiPatterns: ${JSON.stringify(spec.ai.antiPatterns)},
    related: ${JSON.stringify(spec.ai.related)},
    complexity: '${spec.ai.complexity}',
    performance: { memoize: true, virtualize: false, lazyLoad: false, bundleSize: 'small' },
    accessibility: { roles: [], ariaAttributes: [], keyboardSupport: true, screenReaderSupport: true },
  },
  render: ({ props, state, emit, theme, t, ai }) => html\`\`,
});
`;
}

function generateZodSchema(spec: ComponentSpec, suffix: string): string {
  const fields = Object.entries(
    spec[suffix.toLowerCase() as keyof ComponentSpec] as Record<string, PropSpec | EventSpec>
  )
    .map(([key, value]) => {
      if ('payload' in value) {
        return `  ${key}: z.any(), // ${value.description ?? ''}`;
      }
      const prop = value as PropSpec;
      let zodType: string;
      switch (prop.type) {
        case 'string':
          zodType = 'z.string()';
          break;
        case 'number':
          zodType = 'z.number()';
          break;
        case 'boolean':
          zodType = 'z.boolean()';
          break;
        case 'enum':
          zodType = `z.enum([${prop.enum?.map((e) => `'${e}'`).join(', ')}])`;
          break;
        case 'object':
          zodType = 'z.object({})';
          break;
        case 'array':
          zodType = 'z.array(z.unknown())';
          break;
        default:
          zodType = 'z.unknown()';
      }
      if (!prop.required) zodType += '.optional()';
      if (prop.default !== undefined) zodType += `.default(${JSON.stringify(prop.default)})`;
      return `  ${key}: ${zodType}, // ${prop.description ?? ''}`;
    })
    .join('\n');

  return `export const ${spec.name}${suffix}Schema = z.object({
${fields}
});`;
}

function generateDefaults(props: Record<string, PropSpec>): string {
  return Object.entries(props)
    .filter(([, v]) => v.default !== undefined)
    .map(([k, v]) => `    ${k}: ${JSON.stringify(v.default)},`)
    .join('\n');
}
