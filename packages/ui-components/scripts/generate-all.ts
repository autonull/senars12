import { registry } from '../src/core/registry.js';
import { registerBuiltins } from '../src/register.js';

registerBuiltins();

import { mkdirSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';

console.log('Generating all contract artifacts...\n');

const outputDir = join(process.cwd(), 'dist', 'contracts');
mkdirSync(outputDir, { recursive: true });

const exports = registry.generateExports();
writeFileSync(join(outputDir, 'exports.json'), JSON.stringify(exports, null, 2));
console.log('✓ Generated exports');

const storybook = registry.generateStorybook();
writeFileSync(join(outputDir, 'storybook.json'), JSON.stringify(storybook, null, 2));
console.log('✓ Generated storybook config');

const barrels = registry.generateBarrels();
for (const [name, content] of Object.entries(barrels)) {
  writeFileSync(join(outputDir, `${name}.ts`), content);
}
console.log('✓ Generated barrel files');

const docs = registry.generateDocs();
for (const [name, content] of Object.entries(docs)) {
  const docPath = join(outputDir, 'docs', `${name}.md`);
  mkdirSync(dirname(docPath), { recursive: true });
  writeFileSync(docPath, content);
}
console.log('✓ Generated docs');

const codemods = registry.generateCodemods();
for (const [name, content] of Object.entries(codemods)) {
  const codemodPath = join(outputDir, 'codemods', `${name}.ts`);
  mkdirSync(dirname(codemodPath), { recursive: true });
  writeFileSync(codemodPath, content);
}
console.log('✓ Generated codemods');

const schematics = registry.generateSchematics();
for (const [name, content] of Object.entries(schematics)) {
  const schematicPath = join(outputDir, 'schematics', `${name}.ts`);
  mkdirSync(dirname(schematicPath), { recursive: true });
  writeFileSync(schematicPath, content);
}
console.log('✓ Generated schematics');

console.log('\nAll contract artifacts generated successfully!');
