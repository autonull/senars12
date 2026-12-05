import type { ComponentRegistry } from '../core/registry.js';
import type { PackageExports } from '../core/registry.js';

export function generatePackageExports(registry: ComponentRegistry): PackageExports {
  return registry.generateExports();
}

export function writePackageExports(exports: PackageExports, outputPath: string): void {
  // Implementation would write to package.json
  console.log('Writing package exports to', outputPath);
}

export const exportTemplates = {
  main: `{
  "name": "@senars/ui-components",
  "version": "0.0.0",
  "type": "module",
  "exports": {{IMPORTS}}
}`,
  component: `"{{NAME}}": {
    "types": "./dist/components/{{NAME}}.d.ts",
    "import": "./dist/components/{{NAME}}.js"
  }`,
  capability: `"{{NAME}}": {
    "types": "./dist/capabilities/{{NAME}}.d.ts",
    "import": "./dist/capabilities/{{NAME}}.js"
  }`,
  preset: `"{{NAME}}": {
    "types": "./dist/presets/{{NAME}}.d.ts",
    "import": "./dist/presets/{{NAME}}.js"
  }`,
};