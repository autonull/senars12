import type { ComponentRegistry } from '../core/registry.js';
import type { CodemodFiles } from '../core/registry.js';

export function generateCodemods(registry: ComponentRegistry): CodemodFiles {
  return registry.generateCodemods();
}

export function writeCodemods(codemods: CodemodFiles, outputDir: string): void {
  // Implementation would write codemod files
  console.log('Writing codemods to', outputDir);
}

export const codemodTemplates = {
  renameImport: `export default function transformer(file, api) {
  const j = api.jscodeshift;
  return j(file.source)
    .find(j.ImportDeclaration, { source: { value: '{{FROM}}' } })
    .replaceWith((path) => {
      path.node.source.value = '{{TO}}';
      return path.node;
    })
    .toSource();
}`,
  renameComponent: `export default function transformer(file, api) {
  const j = api.jscodeshift;
  return j(file.source)
    .find(j.JSXElement, { openingElement: { name: { name: '{{FROM}}' } } })
    .replaceWith((path) => {
      path.node.openingElement.name.name = '{{TO}}';
      if (path.node.closingElement) {
        path.node.closingElement.name.name = '{{TO}}';
      }
      return path.node;
    })
    .toSource();
}`,
  updateProps: `export default function transformer(file, api) {
  const j = api.jscodeshift;
  return j(file.source)
    .find(j.JSXAttribute, { name: { name: '{{OLD_PROP}}' } })
    .replaceWith((path) => {
      return j.jsxAttribute(j.jsxIdentifier('{{NEW_PROP}}'), path.node.value);
    })
    .toSource();
}`,
};