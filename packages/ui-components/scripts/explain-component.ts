import { createAISystem } from '../src/core/ai.js';
import { registry } from '../src/core/registry.js';

const componentName = process.argv[2];
const detail = (process.argv[3] as 'brief' | 'full') ?? 'brief';

if (!componentName) {
  console.error('Usage: pnpm ai:explain <component-name> [brief|full]');
  process.exit(1);
}

const component = registry.getComponent(componentName);

if (!component) {
  console.error(`Component not found: ${componentName}`);
  console.error(
    `Available: ${registry
      .getAllComponents()
      .map((c) => c.name)
      .join(', ')}`
  );
  process.exit(1);
}

const ai = createAISystem(registry.getAllComponents());

console.log(`=== ${component.name} v${component.version} ===\n`);

if (detail === 'brief') {
  console.log(ai.explain(component, 'brief'));
} else {
  console.log(ai.explain(component, 'full'));
  console.log('\n--- Prompt ---\n');
  console.log(ai.toPrompt(component));
  console.log('\n--- Example ---\n');
  console.log(ai.generateExample(component));
}
