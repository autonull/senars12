export * from './core';
export * from './capabilities';
export * from './components';
export * from './presets';

// Contracts - selectively export to avoid conflicts
export {
  ComponentRegistry,
  registry,
  type PackageExports,
  type StorybookConfig,
  type BarrelFiles,
  type MDXFiles,
  type CodemodFiles,
  type SchematicFiles,
  type ValidationReport,
  type ValidationError as CoreValidationError,
  type ValidationWarning,
  type ValidationStats,
} from './core/registry.js';

export {
  generatePackageExports,
  writePackageExports,
} from './contracts/exports.js';

export {
  generateStorybookConfig,
  generateComponentStory,
  generateStoryIndex,
} from './contracts/storybook.js';

export {
  generateBarrelFiles,
  writeBarrelFiles,
} from './contracts/barrels.js';

export {
  generateDocs as generateContractDocs,
  writeDocs,
  generateReadme,
} from './contracts/docs.js';

export {
  generateCodemods,
  writeCodemods,
} from './contracts/codemods.js';

export {
  generateSchematics,
  writeSchematics,
} from './contracts/schematics.js';

// Schematics
export {
  generateComponent,
  type ComponentSpec,
  type PropSpec,
  type EventSpec,
} from './schematics/component.js';

export {
  generateTest,
  type TestSpec,
  type TestCase,
} from './schematics/test.js';

export {
  generateStory,
  type StorySpec,
  type StoryVariant,
} from './schematics/story.js';

export {
  generateCodemod,
  type CodemodSpec,
} from './schematics/codemod.js';

export {
  generateDocs as generateSchematicDocs,
  type DocsSpec,
} from './schematics/docs.js';

export {
  generateAll,
  createComponentSpecFromPrompt,
  type GenerateOptions,
} from './schematics/generate.js';