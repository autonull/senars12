export interface TestSpec {
  componentName: string;
  props?: Record<string, unknown>;
  testCases: TestCase[];
}

export interface TestCase {
  name: string;
  props?: Record<string, unknown>;
  expect?: string;
  snapshot?: boolean;
  a11y?: boolean;
  visual?: boolean;
}

export function generateTest(spec: TestSpec): string {
  const testCases = spec.testCases
    .map(
      (tc) => `
  it('${tc.name}', () => {
    const { container } = render(${spec.componentName}Component.render({
      props: ${JSON.stringify({ ...spec.props, ...tc.props })},
      state: {},
      emit: () => {},
      theme: {},
      t: {},
      ai: {},
    }));
    ${tc.snapshot ? `expect(container).toMatchSnapshot();` : ''}
    ${tc.a11y ? `expect(container).toHaveNoViolations();` : ''}
    ${tc.expect ? tc.expect : ''}
  });`
    )
    .join('');

  return `import { describe, it, expect } from 'vitest';
import { ${spec.componentName}Component } from './${spec.componentName}';
import { render } from '@testing-library/dom';
${spec.testCases.some((tc) => tc.a11y) ? "import '@testing-library/jest-dom';" : ''}

describe('${spec.componentName}', () => {
${testCases}
});
`;
}
