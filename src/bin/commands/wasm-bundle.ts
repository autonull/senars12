/**
 * `senars wasm-bundle` — Generate WASM bundle (stub).
 */

import type { CommandModule } from '../lib/cli';
import { type HelpSection, runCommandModule, standardSections } from '../lib/cli-utils';
import { createStubModule } from '../lib/command-base';

export const sections: HelpSection[] = [
  standardSections.usage('senars wasm-bundle', 'Generate WASM bundle'),
  {
    title: 'Status',
    lines: ['⚠️  Command not yet implemented'],
  },
];

export const wasmBundleModule: CommandModule = createStubModule(
  'wasm-bundle',
  'https://github.com/senars/senars/issues/XXX'
);

runCommandModule(import.meta.url, wasmBundleModule);
