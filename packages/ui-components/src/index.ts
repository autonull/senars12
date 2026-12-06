export * from './capabilities';
export * from './components';
export {
  generateBarrelFiles,
  writeBarrelFiles,
} from './contracts/barrels.js';
export {
  generateCodemods,
  writeCodemods,
} from './contracts/codemods.js';
export {
  generateDocs as generateContractDocs,
  generateReadme,
  writeDocs,
} from './contracts/docs.js';
export {
  generatePackageExports,
  writePackageExports,
} from './contracts/exports.js';
export {
  generateSchematics,
  writeSchematics,
} from './contracts/schematics.js';

export {
  generateComponentStory,
  generateStorybookConfig,
  generateStoryIndex,
} from './contracts/storybook.js';
export * from './core';
// Contracts - selectively export to avoid conflicts
export {
  type BarrelFiles,
  type CodemodFiles,
  ComponentRegistry,
  type MDXFiles,
  type PackageExports,
  registry,
  type SchematicFiles,
  type StorybookConfig,
  type ValidationError as CoreValidationError,
  type ValidationReport,
  type ValidationStats,
  type ValidationWarning,
} from './core/registry.js';
export * from './presets';
export { registerBuiltins } from './register.js';
export {
  type CodemodSpec,
  generateCodemod,
} from './schematics/codemod.js';
// Schematics
export {
  type ComponentSpec,
  type EventSpec,
  generateComponent,
  type PropSpec,
} from './schematics/component.js';
export {
  type DocsSpec,
  generateDocs as generateSchematicDocs,
} from './schematics/docs.js';
export {
  createComponentSpecFromPrompt,
  type GenerateOptions,
  generateAll,
} from './schematics/generate.js';
export {
  generateStory,
  type StorySpec,
  type StoryVariant,
} from './schematics/story.js';
export {
  generateTest,
  type TestCase,
  type TestSpec,
} from './schematics/test.js';
