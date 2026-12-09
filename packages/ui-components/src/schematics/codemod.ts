export interface CodemodSpec {
  from: string;
  to: string;
  type: 'import' | 'component' | 'prop' | 'custom';
  mapping?: Record<string, string>;
}

export function generateCodemod(spec: CodemodSpec): string {
  switch (spec.type) {
    case 'import':
      return `export default function transformer(file, api) {
  const j = api.jscodeshift;
  return j(file.source)
    .find(j.ImportDeclaration, { source: { value: '${spec.from}' } })
    .replaceWith((path) => {
      path.node.source.value = '${spec.to}';
      return path.node;
    })
    .toSource();
}`;

    case 'component':
      return `export default function transformer(file, api) {
  const j = api.jscodeshift;
  return j(file.source)
    .find(j.JSXElement, { openingElement: { name: { name: '${spec.from}' } } })
    .replaceWith((path) => {
      path.node.openingElement.name.name = '${spec.to}';
      if (path.node.closingElement) {
        path.node.closingElement.name.name = '${spec.to}';
      }
      return path.node;
    })
    .toSource();
}`;

    case 'prop': {
      const mappings = spec.mapping ?? {};
      return `export default function transformer(file, api) {
  const j = api.jscodeshift;
  ${Object.entries(mappings)
    .map(
      ([oldProp, newProp]) => `
  const ${oldProp}Replaced = j(file.source)
    .find(j.JSXAttribute, { name: { name: '${oldProp}' } })
    .replaceWith((path) => {
      return j.jsxAttribute(j.jsxIdentifier('${newProp}'), path.node.value);
    });`
    )
    .join('')}
  return ${Object.keys(mappings)[0] ?? 'j(file.source)'}.toSource();
}`;
    }

    case 'custom':
      return `// Custom codemod: ${spec.from} -> ${spec.to}
export default function transformer(file, api) {
  const j = api.jscodeshift;
  // Custom transformation supplied by the caller
  return j(file.source).toSource();
}`;

    default:
      return `// Unknown codemod type
export default function transformer(file, api) {
  return file.source;
}`;
  }
}
