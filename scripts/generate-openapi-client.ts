#!/usr/bin/env tsx
/**
 * Generate OpenAPI TypeScript client from server's OpenAPI spec.
 * Run after server is built: `pnpm openapi:generate`
 */

import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const OUTPUT_PATH = resolve(ROOT, 'packages/client/src/api.d.ts');
const SERVER_URL = process.env.OPENAPI_SERVER_URL ?? 'http://localhost:3000/v1/openapi/openapi.json';

async function generateClient(): Promise<void> {
  console.log(`Generating OpenAPI client from ${SERVER_URL}...`);
  console.log(`Output: ${OUTPUT_PATH}`);

  // Ensure output directory exists
  const outputDir = dirname(OUTPUT_PATH);
  if (!existsSync(outputDir)) {
    mkdirSync(outputDir, { recursive: true });
  }

  // Try to fetch from running server first, fallback to local file
  let specUrl = SERVER_URL;
  
  // Check if server is running
  try {
    const response = await fetch(specUrl, { method: 'HEAD' });
    if (!response.ok) throw new Error('Server not responding');
    console.log('Using running server OpenAPI spec');
  } catch {
    // Try local OpenAPI file from built server
    const localSpecPath = resolve(ROOT, 'packages/server/dist/openapi.json');
    if (existsSync(localSpecPath)) {
      specUrl = localSpecPath;
      console.log('Using local OpenAPI spec file');
    } else {
      console.warn('No running server or local spec found. Start server or build first.');
      console.warn('Run: pnpm exec senars-server & then pnpm openapi:generate');
      process.exit(1);
    }
  }

  // Run openapi-typescript
  const result = spawnSync('pnpm', ['exec', 'openapi-typescript', specUrl, '-o', OUTPUT_PATH], {
    cwd: ROOT,
    stdio: 'inherit',
    shell: true,
  });

  if (result.status !== 0) {
    console.error('OpenAPI client generation failed');
    process.exit(result.status ?? 1);
  }

  console.log('OpenAPI client generated successfully!');

  // Verify output
  if (existsSync(OUTPUT_PATH)) {
    const { readFileSync } = await import('node:fs');
    const content = readFileSync(OUTPUT_PATH, 'utf-8');
    const lines = content.split('\n').length;
    console.log(`Generated ${lines} lines in ${OUTPUT_PATH}`);
  }
}

generateClient().catch((err) => {
  console.error('Generation failed:', err);
  process.exit(1);
});