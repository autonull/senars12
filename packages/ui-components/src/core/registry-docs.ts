/**
 * Registry Docs — MDX document generators for components, capabilities and presets.
 */

import type { Capability } from './capability.js';
import type { PresetConfig } from './preset.js';
import type { Component } from './types.js';

  export function generateComponentDoc(component: Component): string {
    return `---
title: ${component.name}
version: ${component.version}
---

# ${component.name}

${component.ai.purpose}

## Variants

${component.ai.variants.map((v) => `- ${v}`).join('\n')}

## Usage Patterns

${component.ai.patterns.map((p) => `- ${p}`).join('\n')}

## Anti-Patterns

${component.ai.antiPatterns.map((a) => `- ${a}`).join('\n')}

## Related Components

${component.ai.related.map((r) => `- ${r}`).join('\n')}

## Capabilities

${Object.entries(component.capabilities)
  .map(([name, cap]) => `- **${name}** v${cap.version}`)
  .join('\n')}

## Props Schema

\`\`\`json
${JSON.stringify(component.spec.props, null, 2)}
\`\`\`

## State Schema

\`\`\`json
${JSON.stringify(component.spec.state, null, 2)}
\`\`\`

## Events Schema

\`\`\`json
${JSON.stringify(component.spec.events, null, 2)}
\`\`\`

## AI Hints

- **Complexity**: ${component.ai.complexity}
- **Performance**: ${JSON.stringify(component.ai.performance)}
- **Accessibility**: ${JSON.stringify(component.ai.accessibility)}
`;
  }

  export function generateCapabilityDoc(capability: Capability): string {
    return `---
title: ${capability.name} Capability
version: ${capability.version}
---

# ${capability.name} Capability

## Configuration Schema

\`\`\`json
${JSON.stringify(capability.configSchema, null, 2)}
\`\`\`

## Default Configuration

\`\`\`json
${JSON.stringify(capability.defaultConfig, null, 2)}
\`\`\`

## API

\`\`\`json
${JSON.stringify(capability.api, null, 2)}
\`\`\`

## Dependencies

${capability.dependencies.map((d) => `- ${d}`).join('\n')}
`;
  }

  export function generatePresetDoc(preset: PresetConfig): string {
    return `---
title: ${preset.name} Preset
version: ${preset.version}
---

# ${preset.name}

${preset.description}

## Capabilities

${Object.entries(preset.capabilities ?? {})
  .map(([name, config]) => `- **${name}**: ${JSON.stringify(config)}`)
  .join('\n')}

## Components

${Object.entries(preset.components)
  .map(
    ([name, config]) =>
      `- **${name}**: ${config.component} ${config.capabilities ? JSON.stringify(config.capabilities) : ''}`
  )
  .join('\n')}

## Plugins

${preset.plugins.map((p) => `- ${p}`).join('\n')}
`;
  }

