import type { ZodSchema } from 'zod';
import { generateCapabilityDoc, generateComponentDoc, generatePresetDoc } from './registry-docs';
import type {
  BarrelFiles,
  CodemodFiles,
  MDXFiles,
  PackageExports,
  SchematicFiles,
  StorybookConfig,
  ValidationError,
  ValidationReport,
  ValidationWarning,
} from './registry-types';
import type { Capability } from './capability.js';
import type { Plugin } from './plugin.js';
import type { PresetConfig } from './preset.js';
import type { AIHints, CapabilitySet, Component, Spec } from './types.js';

export class ComponentRegistry {
  public readonly components = new Map<string, Component>();
  public readonly capabilities = new Map<string, Capability>();
  public readonly presets = new Map<string, PresetConfig>();
  public readonly plugins = new Map<string, Plugin>();

  registerComponent(component: Component): void {
    if (this.components.has(component.name)) {
      throw new Error(`Component '${component.name}' already registered`);
    }
    this.components.set(component.name, component);
  }

  unregisterComponent(name: string): boolean {
    return this.components.delete(name);
  }

  getComponent(name: string): Component | undefined {
    return this.components.get(name);
  }

  getAllComponents(): Component[] {
    return Array.from(this.components.values());
  }

  registerCapability(capability: Capability): void {
    if (this.capabilities.has(capability.name)) {
      throw new Error(`Capability '${capability.name}' already registered`);
    }
    this.capabilities.set(capability.name, capability);
  }

  getCapability(name: string): Capability | undefined {
    return this.capabilities.get(name);
  }

  getAllCapabilities(): Capability[] {
    return Array.from(this.capabilities.values());
  }

  registerPreset(preset: PresetConfig): void {
    if (this.presets.has(preset.name)) {
      throw new Error(`Preset '${preset.name}' already registered`);
    }
    this.presets.set(preset.name, preset);
  }

  getPreset(name: string): PresetConfig | undefined {
    return this.presets.get(name);
  }

  getAllPresets(): PresetConfig[] {
    return Array.from(this.presets.values());
  }

  registerPlugin(plugin: Plugin): void {
    if (this.plugins.has(plugin.id)) {
      throw new Error(`Plugin '${plugin.id}' already registered`);
    }
    this.plugins.set(plugin.id, plugin);
  }

  getPlugin(id: string): Plugin | undefined {
    return this.plugins.get(id);
  }

  getAllPlugins(): Plugin[] {
    return Array.from(this.plugins.values());
  }

  generateExports(): PackageExports {
    const imports: Record<string, string> = {
      '.': './src/index.ts',
    };

    for (const component of this.getAllComponents()) {
      imports[`./components/${component.name}`] = `./src/components/${component.name}.ts`;
    }

    for (const capability of this.getAllCapabilities()) {
      imports[`./capabilities/${capability.name}`] = `./src/capabilities/${capability.name}.ts`;
    }

    for (const preset of this.getAllPresets()) {
      imports[`./presets/${preset.name.toLowerCase()}`] =
        `./src/presets/${preset.name.toLowerCase()}.ts`;
    }

    return {
      main: './dist/index.js',
      types: './dist/index.d.ts',
      imports,
      require: {},
    };
  }

  generateStorybook(): StorybookConfig {
    const stories: string[] = [];
    for (const component of this.getAllComponents()) {
      stories.push(`../src/components/${component.name}.stories.ts`);
    }
    return {
      stories,
      addons: [
        '@storybook/addon-essentials',
        '@storybook/addon-interactions',
        '@storybook/addon-a11y',
        'storybook-addon-paddings',
      ],
      framework: '@storybook/web-components-vite',
      globals: {
        theme: {
          defaultValue: 'dark',
          toolbar: { icon: 'circlehollow', items: ['light', 'dark', 'high-contrast'] },
        },
      },
    };
  }

  generateBarrels(): BarrelFiles {
    const componentExports = this.getAllComponents()
      .map((c) => `export * from './${c.name}';`)
      .join('\n');

    const capabilityExports = this.getAllCapabilities()
      .map((c) => `export * from './${c.name}';`)
      .join('\n');

    const presetExports = this.getAllPresets()
      .map((p) => `export * from './${p.name.toLowerCase()}';`)
      .join('\n');

    const coreExports = [
      "export * from './component';",
      "export * from './capability';",
      "export * from './plugin';",
      "export * from './context';",
      "export * from './signal';",
      "export * from './schema';",
      "export * from './renderer';",
      "export * from './preset';",
      "export * from './ai';",
      "export * from './registry';",
      "export * from './types';",
    ].join('\n');

    return {
      index: `export * from './core';${componentExports ? `\nexport * from './components';` : ''}${capabilityExports ? `\nexport * from './capabilities';` : ''}${presetExports ? `\nexport * from './presets';` : ''}`,
      components: componentExports,
      capabilities: capabilityExports,
      presets: presetExports,
      core: coreExports,
    };
  }

  generateDocs(): MDXFiles {
    const files: MDXFiles = {};

    for (const component of this.getAllComponents()) {
      files[component.name] = generateComponentDoc(component);
    }

    for (const capability of this.getAllCapabilities()) {
      files[`capabilities/${capability.name}`] = generateCapabilityDoc(capability);
    }

    for (const preset of this.getAllPresets()) {
      files[`presets/${preset.name.toLowerCase()}`] = generatePresetDoc(preset);
    }

    return files;
  }

  generateCodemods(): CodemodFiles {
    const files: CodemodFiles = {};

    for (const component of this.getAllComponents()) {
      files[`legacy-to-${component.name}`] = `// Codemod: Legacy -> ${component.name}
export default function transformer(file, api) {
  const j = api.jscodeshift;
  return j(file.source)
    .find(j.ImportDeclaration, { source: { value: '@senars/ui-legacy' } })
    .replaceWith((path) => {
      const specifiers = path.node.specifiers.map((s) => {
        if (s.type === 'ImportSpecifier' && s.imported.name === 'Button') {
          return j.importSpecifier(j.identifier('${component.name}'), j.identifier('${component.name}'));
        }
        return s;
      });
      path.node.source.value = '@senars/ui-components';
      path.node.specifiers = specifiers;
      return path.node;
    })
    .toSource();
}`;
    }

    return files;
  }

  generateSchematics(): SchematicFiles {
    const component = this.getAllComponents()[0];
    const name = component?.name ?? 'MyComponent';
    const tag = name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
    return {
      component: `import { LitElement, html } from 'lit';
import { customElement } from 'lit/decorators.js';

@customElement('${tag}')
export class ${name}Element extends LitElement {
  override render() {
    return html\`<slot></slot>\`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    '${tag}': ${name}Element;
  }
}
`,
      test: `import { describe, expect, it } from 'vitest';

describe('${name}', () => {
  it('renders its slot content', async () => {
    const el = document.createElement('${tag}');
    el.textContent = 'hello';
    document.body.append(el);
    await el.updateComplete;
    expect(el.shadowRoot?.textContent).toContain('hello');
  });
});
`,
      story: `import type { Meta, StoryObj } from '@storybook/web-components';

export default { title: 'Components/${name}', tags: ['${tag}'] } as Meta;

export const Default: StoryObj = {
  render: () => '<${tag}>${name}</${tag}>',
};
`,
      codemod: `// Codemod: rename legacy ${name} usages to ${tag}
export default function transformer(file, api) {
  const j = api.jscodeshift;
  return j(file.source)
    .find(j.JSXElement, { openingElement: { name: { name: '${name}' } } })
    .replaceWith((path) => {
      path.node.openingElement.name.name = '${tag}';
      return path.node;
    })
    .toSource();
}
`,
      docs: `# ${name}

\`${tag}\` — generated from the component registry (\`generateSchematics\`).

## Usage

\`\`\`html
<${tag}>${name}</${tag}>
\`\`\`
`,
    };
  }

  validate(): ValidationReport {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    for (const component of this.getAllComponents()) {
      if (!component.ai || !component.ai.purpose) {
        errors.push({
          code: 'MISSING_AI_PURPOSE',
          message: `Component '${component.name}' missing AI purpose`,
          path: `components/${component.name}`,
          severity: 'error',
        });
      }

      if (!component.spec || !component.spec.props) {
        errors.push({
          code: 'MISSING_PROPS_SCHEMA',
          message: `Component '${component.name}' missing props schema`,
          path: `components/${component.name}`,
          severity: 'error',
        });
      }

      for (const capName of Object.keys(component.capabilities)) {
        if (!this.capabilities.has(capName)) {
          errors.push({
            code: 'MISSING_CAPABILITY',
            message: `Component '${component.name}' references unknown capability '${capName}'`,
            path: `components/${component.name}`,
            severity: 'error',
          });
        }
      }
    }

    for (const preset of this.getAllPresets()) {
      for (const [compName, compConfig] of Object.entries(preset.components)) {
        if (!this.components.has(compConfig.component)) {
          warnings.push({
            code: 'PRESET_UNKNOWN_COMPONENT',
            message: `Preset '${preset.name}' references unknown component '${compConfig.component}'`,
            path: `presets/${preset.name}`,
          });
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      stats: {
        components: this.components.size,
        capabilities: this.capabilities.size,
        presets: this.presets.size,
        plugins: this.plugins.size,
        exports:
          this.getAllComponents().length +
          this.getAllCapabilities().length +
          this.getAllPresets().length,
        stories: this.getAllComponents().length,
        docs:
          this.getAllComponents().length +
          this.getAllCapabilities().length +
          this.getAllPresets().length,
      },
    };
  }
}

export const registry = new ComponentRegistry();

export type {
  BarrelFiles,
  CodemodFiles,
  MDXFiles,
  PackageExports,
  SchematicFiles,
  StorybookConfig,
  ValidationError,
  ValidationReport,
  ValidationWarning,
  ValidationStats,
} from './registry-types';
