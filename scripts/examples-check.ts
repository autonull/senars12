#!/usr/bin/env tsx
/**
 * Examples check (TODO16 §P1/B5 disposition) — every `examples/*.ts` is a
 * golden fixture: it must execute green hermetically (injected doubles only). An example
 * that cannot run is deleted-with-mapping, never left orphaned.
 *
 * Examples run through a bounded-concurrency pool (TODO21 area-D residual,
 * S106): each is an isolated hermetic process with no shared state, so the
 * old sequential runner spent most of the tier waiting on one model-loading
 * example while the rest sat idle. Output is buffered per example and
 * replayed in declaration order, so logs stay deterministic.
 */
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/core/root.ts';

const examples = readdirSync(join(ROOT, 'examples'))
  .filter((f) => f.endsWith('.ts'))
  .sort();

const TIMEOUT_MS = 120_000;
const CONCURRENCY = 4;

interface ExampleResult {
  readonly output: string;
  readonly ok: boolean;
}

const runOne = (file: string): Promise<ExampleResult> =>
  new Promise((resolve) => {
    const child = spawn('pnpm', ['exec', 'tsx', '--tsconfig', 'tsconfig.root.json', join('examples', file)], {
      cwd: ROOT,
      env: { ...process.env },
    });
    let output = '';
    let settled = false;
    const settle = (ok: boolean): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ output, ok });
    };
    const timer = setTimeout(() => {
      output += `\n[examples:check ${file} timed out after ${TIMEOUT_MS}ms]\n`;
      child.kill('SIGKILL');
      settle(false);
    }, TIMEOUT_MS);
    child.stdout?.setEncoding('utf8');
    child.stderr?.setEncoding('utf8');
    child.stdout?.on('data', (chunk: string) => (output += chunk));
    child.stderr?.on('data', (chunk: string) => (output += chunk));
    child.on('error', () => settle(false));
    child.on('close', (code) => settle(code === 0));
  });

const results = new Map<string, ExampleResult>();
let next = 0;
const worker = async (): Promise<void> => {
  while (next < examples.length) {
    const file = examples[next++]!;
    results.set(file, await runOne(file));
  }
};
await Promise.all(Array.from({ length: Math.min(CONCURRENCY, examples.length) }, worker));

const failures: string[] = [];
for (const file of examples) {
  const result = results.get(file)!;
  process.stdout.write(result.output);
  console.log(`examples:check ${file} ${result.ok ? 'ok' : 'FAILED'}`);
  if (!result.ok) failures.push(file);
}

if (failures.length > 0) {
  console.error(`examples:check FAILED — ${failures.join(', ')}`);
  process.exit(1);
}
console.log(`examples:check ok — ${examples.length} example(s) green`);
