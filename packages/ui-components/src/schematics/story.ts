export interface StorySpec {
  componentName: string;
  variants: StoryVariant[];
}

export interface StoryVariant {
  name: string;
  props: Record<string, unknown>;
  description?: string;
}

export function generateStory(spec: StorySpec): string {
  const variants = spec.variants
    .map(
      (v) => `
export const ${v.name}: Story = {
  args: ${JSON.stringify(v.props, null, 2)},
  ${v.description ? `parameters: { docs: { description: { story: '${v.description}' } } },` : ''}
};`
    )
    .join('');

  return `import type { Meta, StoryObj } from '@storybook/web-components';
import { ${spec.componentName}Component } from './${spec.componentName}';
import { html } from '../core/types.js';

const meta: Meta = {
  title: 'Components/${spec.componentName}',
  component: '${spec.componentName}',
  argTypes: {
    // Auto-generated from component spec
  },
  render: (args) => html\`<${spec.componentName} \${Object.entries(args).map(([k, v]) => \`.\${k}=\${JSON.stringify(v)}\`).join(' ')}></${spec.componentName}>\`,
};

export default meta;
type Story = StoryObj;
${variants}
`;
}
