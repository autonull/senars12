export interface DocsSpec {
  componentName: string;
  version: string;
  description: string;
  props: Record<string, unknown>;
  state: Record<string, unknown>;
  events: Record<string, unknown>;
  ai: {
    purpose: string;
    variants: string[];
    patterns: string[];
    antiPatterns: string[];
    related: string[];
    complexity: string;
    performance: Record<string, unknown>;
    accessibility: Record<string, unknown>;
  };
}

export function generateDocs(spec: DocsSpec): string {
  return `---
title: ${spec.componentName}
version: ${spec.version}
---

# ${spec.componentName}

${spec.description}

## Purpose

${spec.ai.purpose}

## Variants

${spec.ai.variants.map((v) => `- ${v}`).join('\n')}

## Usage Patterns

${spec.ai.patterns.map((p) => `- ${p}`).join('\n')}

## Anti-Patterns

${spec.ai.antiPatterns.map((a) => `- ${a}`).join('\n')}

## Related Components

${spec.ai.related.map((r) => `- ${r}`).join('\n')}

## Props Schema

\`\`\`json
${JSON.stringify(spec.props, null, 2)}
\`\`\`

## State Schema

\`\`\`json
${JSON.stringify(spec.state, null, 2)}
\`\`\`

## Events Schema

\`\`\`json
${JSON.stringify(spec.events, null, 2)}
\`\`\`

## AI Hints

- **Complexity**: ${spec.ai.complexity}
- **Performance**: ${JSON.stringify(spec.ai.performance)}
- **Accessibility**: ${JSON.stringify(spec.ai.accessibility)}
`;
}
