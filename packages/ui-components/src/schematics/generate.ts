import { generateComponent } from './component.js';
import { generateTest } from './test.js';
import { generateStory } from './story.js';
import { generateCodemod } from './codemod.js';
import { generateDocs } from './docs.js';
import type { ComponentSpec } from './component.js';
import type { TestSpec } from './test.js';
import type { StorySpec } from './story.js';
import type { CodemodSpec } from './codemod.js';
import type { DocsSpec } from './docs.js';

export interface GenerateOptions {
  component?: ComponentSpec;
  test?: TestSpec;
  story?: StorySpec;
  codemod?: CodemodSpec;
  docs?: DocsSpec;
  outputDir: string;
}

export async function generateAll(options: GenerateOptions): Promise<void> {
  const fs = await import('node:fs/promises');
  const path = await import('node:path');

  await fs.mkdir(options.outputDir, { recursive: true });

  if (options.component) {
    const componentCode = generateComponent(options.component);
    await fs.writeFile(
      path.join(options.outputDir, `${options.component.name}.ts`),
      componentCode
    );
  }

  if (options.test) {
    const testCode = generateTest(options.test);
    await fs.writeFile(
      path.join(options.outputDir, `${options.test.componentName}.test.ts`),
      testCode
    );
  }

  if (options.story) {
    const storyCode = generateStory(options.story);
    await fs.writeFile(
      path.join(options.outputDir, `${options.story.componentName}.stories.ts`),
      storyCode
    );
  }

  if (options.codemod) {
    const codemodCode = generateCodemod(options.codemod);
    await fs.writeFile(
      path.join(options.outputDir, `codemod-${options.codemod.from}-to-${options.codemod.to}.ts`),
      codemodCode
    );
  }

  if (options.docs) {
    const docsCode = generateDocs(options.docs);
    await fs.writeFile(
      path.join(options.outputDir, `${options.docs.componentName}.md`),
      docsCode
    );
  }
}

export function createComponentSpecFromPrompt(prompt: string): ComponentSpec {
  return {
    name: 'GeneratedComponent',
    version: '1.0.0',
    description: prompt,
    props: {},
    state: {},
    events: {},
    capabilities: ['interactive', 'theming', 'accessibilizing'],
    ai: {
      purpose: prompt,
      variants: [],
      patterns: [],
      antiPatterns: [],
      related: [],
      complexity: 'simple',
    },
  };
}