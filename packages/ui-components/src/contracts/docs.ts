import type { ComponentRegistry } from '../core/registry.js';
import type { MDXFiles } from '../core/registry.js';

export function generateDocs(registry: ComponentRegistry): MDXFiles {
  return registry.generateDocs();
}

export function writeDocs(docs: MDXFiles, outputDir: string): void {
  // Implementation would write MDX files
  console.log('Writing docs to', outputDir);
}

export function generateReadme(components: string[]): string {
  return `# @senars/ui-components

Unified UI component library for SeNARS.

## Components

${components.map((c) => `- [${c}](./components/${c}.md)`).join('\n')}

## Capabilities

- interactive
- data-driven
- theming
- internationalizing
- accessibilizing
- ai-enabling
- animating
- rendering
- layouting
- performing
- securing
- erroring
- persisting
- collaborating
- printing
- exporting
- testing
- analyzing
- schema
- context
- signal
- plugin
- preset
- registry

## Presets

- AgentDashboard
- HumanEditor
- AuditViewer
- TrainingMonitor
`;
}