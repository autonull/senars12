#!/usr/bin/env tsx
/**
 * Generate demo gallery HTML from recorded tours.
 *
 * Creates a static HTML page with embedded asciinema-player for CLI recordings
 * and video elements for UI recordings.
 */

import { parseFlags } from '@senars/util/cli';
import { getScriptRoot, generateGallery } from './lib/demo-utils';
import { join } from 'node:path';

const ROOT = getScriptRoot(import.meta.url);

async function main(): Promise<void> {
  const { has, str, list } = parseFlags();

  const outputDir = str('--output', join(ROOT, 'docs', 'demos'));
  const runsDir = join(ROOT, '.reports', 'demo-runs');
  const baselinesDir = join(ROOT, '.reports', 'demo-baselines');

  console.log('Generating demo gallery...');
  console.log(`Runs dir: ${runsDir}`);
  console.log(`Baselines dir: ${baselinesDir}`);
  console.log(`Output dir: ${outputDir}`);

  await generateGallery(runsDir, baselinesDir, outputDir);

  console.log('\nDone! Open the generated index.html in a browser to view the gallery.');
}

main().catch(console.error);