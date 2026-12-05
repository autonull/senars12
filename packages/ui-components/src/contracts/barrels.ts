import type { ComponentRegistry } from '../core/registry.js';
import type { BarrelFiles } from '../core/registry.js';

export function generateBarrelFiles(registry: ComponentRegistry): BarrelFiles {
  return registry.generateBarrels();
}

export function writeBarrelFiles(barrels: BarrelFiles, outputDir: string): void {
  // Implementation would write barrel files
  console.log('Writing barrel files to', outputDir);
}

export const barrelTemplates = {
  index: `{{CORE_EXPORTS}}
{{COMPONENT_EXPORTS}}
{{CAPABILITY_EXPORTS}}
{{PRESET_EXPORTS}}`,
  component: `export * from './{{NAME}}';`,
  capability: `export * from './{{NAME}}';`,
  preset: `export * from './{{NAME}}';`,
};