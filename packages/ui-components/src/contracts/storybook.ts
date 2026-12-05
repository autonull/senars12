import type { ComponentRegistry } from '../core/registry.js';
import type { StorybookConfig } from '../core/registry.js';

export function generateStorybookConfig(registry: ComponentRegistry): StorybookConfig {
  return registry.generateStorybook();
}

export function generateComponentStory(componentName: string): string {
  return `import type { Meta, StoryObj } from '@storybook/web-components';
import { ${componentName}Component } from '@senars/ui-components/components/${componentName}';
import { html } from '@senars/ui-components';

const meta: Meta = {
  title: 'Components/${componentName}',
  component: '${componentName}',
  argTypes: {
    // Auto-generated from component spec
  },
  render: (args) => html\`<${componentName} \${Object.entries(args).map(([k, v]) => \`.\${k}=\${JSON.stringify(v)}\`).join(' ')}></${componentName}>\`,
};

export default meta;
type Story = StoryObj;

export const Default: Story = {
  args: {
    // Default props from component spec
  },
};

export const Variants: Story = {
  args: {
    // Variant examples
  },
};
`;
}

export function generateStoryIndex(components: string[]): string {
  return components.map((c) => `export * from './${c}.stories';`).join('\n');
}