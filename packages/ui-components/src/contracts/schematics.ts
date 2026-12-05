import type { ComponentRegistry } from '../core/registry.js';
import type { SchematicFiles } from '../core/registry.js';

export function generateSchematics(registry: ComponentRegistry): SchematicFiles {
  return registry.generateSchematics();
}

export function writeSchematics(schematics: SchematicFiles, outputDir: string): void {
  // Implementation would write schematic files
  console.log('Writing schematics to', outputDir);
}

export const schematicTemplates = {
  component: `// Component Schematic
import { z } from 'zod';
import { html } from '../core/types.js';
import type { Component, Spec } from '../core/types.js';
import { composeComponent, defineSpec } from '../core/component.js';

export const {{NAME}}PropsSchema = z.object({
  // Define props
});

export const {{NAME}}StateSchema = z.object({
  // Define state
});

export const {{NAME}}EventsSchema = z.object({
  // Define events
});

export const {{NAME}}Spec = defineSpec({
  props: {{NAME}}PropsSchema,
  state: {{NAME}}StateSchema,
  events: {{NAME}}EventsSchema,
  derived: {},
});

export const {{NAME}}Component = composeComponent({
  name: '{{NAME}}',
  version: '1.0.0',
  spec: {{NAME}}Spec,
  capabilities: {},
  defaults: {},
  ai: {
    purpose: '',
    variants: [],
    patterns: [],
    antiPatterns: [],
    related: [],
    complexity: 'simple',
    performance: { memoize: true, virtualize: false, lazyLoad: false, bundleSize: 'small' },
    accessibility: { roles: [], ariaAttributes: [], keyboardSupport: true, screenReaderSupport: true },
  },
  render: ({ props, state, emit, theme, t, ai }) => html\`\`,
});`,
  test: `// Test Schematic
import { describe, it, expect } from 'vitest';
import { {{NAME}}Component } from './{{NAME}}';
import { render } from '@testing-library/dom';

describe('{{NAME}}', () => {
  it('renders correctly', () => {
    const { container } = render({{NAME}}Component.render({ props: {}, state: {}, emit: () => {}, theme: {}, t: {}, ai: {} }));
    expect(container).toBeTruthy();
  });
});`,
  story: `// Story Schematic
import type { Meta, StoryObj } from '@storybook/web-components';
import { {{NAME}}Component } from './{{NAME}}';
import { html } from '../core/types.js';

const meta: Meta = {
  title: 'Components/{{NAME}}',
  component: '{{NAME}}',
  render: (args) => html\`<{{NAME}} \${Object.entries(args).map(([k, v]) => \`.\${k}=\${JSON.stringify(v)}\`).join(' ')}></{{NAME}}>\`,
};

export default meta;
type Story = StoryObj;

export const Default: Story = { args: {} };`,
  codemod: `// Codemod Schematic
export default function transformer(file, api) {
  const j = api.jscodeshift;
  return j(file.source)
    .find(j.ImportDeclaration, { source: { value: '@senars/ui-legacy' } })
    .replaceWith((path) => {
      path.node.source.value = '@senars/ui-components';
      return path.node;
    })
    .toSource();
}`,
  docs: `// Docs Schematic
---
title: {{NAME}}
version: 1.0.0
---

# {{NAME}}

## Purpose

## Variants

## Usage Patterns

## Props Schema

\`\`\`json
{{PROPS_SCHEMA}}
\`\`\`

## State Schema

\`\`\`json
{{STATE_SCHEMA}}
\`\`\`

## Events Schema

\`\`\`json
{{EVENTS_SCHEMA}}
\`\`\`
`,
};