import { z } from 'zod';
import type { Capability } from './capability.js';
import { createCapability } from './capability.js';
import type { Component, AIHints, AISystem, AIConfig, AIApi } from './types.js';
import { registerComponentForAI, getRegisteredComponents } from './ai-registry.js';

export const AIEnablingCapability = createCapability<AIConfig, AIApi>({
  name: 'ai-enabling',
  version: '1.0.0',
  configSchema: z.object({
    copilot: z.boolean().default(false),
    hints: z.boolean().default(true),
    explain: z.boolean().default(true),
  }),
  defaultConfig: { copilot: false, hints: true, explain: true },
  api: {} as AIApi,
  defaultImpl: (config, emit) => ({
    toPrompt: (ctx) => serializeComponent(ctx.component, ctx),
    explain: (detail) => generateExplanation(ctx.component, detail),
    generateExample: (variant) => generateExample(ctx.component, variant),
    generateCodemod: (from, to) => generateCodemod(from, to),
    suggest: (task, context) => suggestComponents(task, context),
  }),
  dependencies: ['data-driven'],
});

let componentRegistry: Component[] = [];

export function registerComponentForAI(component: Component): void {
  componentRegistry.push(component);
}

export function getRegisteredComponents(): Component[] {
  return [...componentRegistry];
}

function serializeComponent(component: Component, context?: unknown): string {
  const parts = [
    `Component: ${component.name} v${component.version}`,
    `Purpose: ${component.ai.purpose}`,
    `Variants: ${component.ai.variants.join(', ')}`,
    `Patterns: ${component.ai.patterns.join(', ')}`,
    `Anti-patterns: ${component.ai.antiPatterns.join(', ')}`,
    `Complexity: ${component.ai.complexity}`,
    `Performance: memoize=${component.ai.performance.memoize}, virtualize=${component.ai.performance.virtualize}, lazyLoad=${component.ai.performance.lazyLoad}`,
    `Accessibility: roles=${component.ai.accessibility.roles.join(', ')}, keyboard=${component.ai.accessibility.keyboardSupport}`,
    `Capabilities: ${Object.keys(component.capabilities).join(', ')}`,
    `Props Schema: ${JSON.stringify(component.spec.props)}`,
    `State Schema: ${JSON.stringify(component.spec.state)}`,
    `Events Schema: ${JSON.stringify(component.spec.events)}`,
  ];

  if (context) {
    parts.push(`Context: ${JSON.stringify(context)}`);
  }

  return parts.join('\n');
}

function generateExplanation(component: Component, detail: 'brief' | 'full' = 'brief'): string {
  if (detail === 'brief') {
    return `${component.name}: ${component.ai.purpose}. Variants: ${component.ai.variants.join(', ')}.`;
  }

  return [
    `# ${component.name} v${component.version}`,
    '',
    `## Purpose`,
    component.ai.purpose,
    '',
    `## Variants`,
    component.ai.variants.map((v) => `- ${v}`).join('\n'),
    '',
    `## Usage Patterns`,
    component.ai.patterns.map((p) => `- ${p}`).join('\n'),
    '',
    `## Anti-Patterns`,
    component.ai.antiPatterns.map((a) => `- ${a}`).join('\n'),
    '',
    `## Related Components`,
    component.ai.related.map((r) => `- ${r}`).join('\n'),
    '',
    `## Capabilities`,
    Object.entries(component.capabilities).map(([name, cap]) => `- ${name} v${cap.version}`).join('\n'),
    '',
    `## AI Hints`,
    `- Complexity: ${component.ai.complexity}`,
    `- Performance: ${JSON.stringify(component.ai.performance)}`,
    `- Accessibility: ${JSON.stringify(component.ai.accessibility)}`,
  ].join('\n');
}

function generateExample(component: Component, variant?: string): string {
  const variantStr = variant ? ` variant="${variant}"` : '';
  const props = Object.keys(component.spec.props.shape ?? {}).map((k) => `${k}="..."`).join(' ');
  return `<${component.name}${variantStr} ${props}></${component.name}>`;
}

function generateCodemod(from: Component, to: Component): string {
  return `// Codemod: ${from.name} -> ${to.name}
// TODO: Implement automated codemod generation
export default function transformer(file, api) {
  const j = api.jscodeshift;
  return j(file.source)
    .find(j.JSXElement, { openingElement: { name: { name: '${from.name}' } } })
    .replaceWith((path) => {
      path.node.openingElement.name.name = '${to.name}';
      return path.node;
    })
    .toSource();
}`;
}

function suggestComponents(task: string, context?: unknown): Component[] {
  const keywords = task.toLowerCase().split(/\s+/);
  return componentRegistry
    .filter((comp) => {
      const searchText = `${comp.name} ${comp.ai.purpose} ${comp.ai.patterns.join(' ')}`.toLowerCase();
      return keywords.some((kw) => searchText.includes(kw));
    })
    .slice(0, 5);
}

export function createAISystem(components: Component[]): AISystem {
  componentRegistry = components;
  return {
    toPrompt: (component, context) => serializeComponent(component, context),
    explain: (component, detail) => generateExplanation(component, detail),
    generateExample: (component, variant) => generateExample(component, variant),
    generateCodemod: (from, to) => generateCodemod(from, to),
    suggest: (task, context) => suggestComponents(task, context),
  };
}