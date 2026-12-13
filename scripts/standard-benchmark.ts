#!/usr/bin/env tsx
/**
 * Standard-benchmark probe (TODO20): raw-model scores on public HuggingFace
 * suites (GSM8K test, ARC-Easy test), first-N deterministic subsets, greedy
 * decoding, exact-match scoring. One model per invocation:
 *
 *   pnpm standard:benchmark --model .models/<gguf> [--suite gsm8k,arc]
 *                           [--limit 50] [--out benchmarks/standard-<label>.json]
 *
 * This measures the bare model (chat prompt only — no agent, gates, or
 * tools), complementing the in-repo frozen items in `model-benchmark.ts`,
 * which measure the whole grounded system. Scores are comparable between
 * models run through this same runner; they are not comparable to published
 * numbers (different prompts, quantisation, sampling).
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { ROOT } from './lib/core/root.ts';

const arg = (flag: string): string | undefined => {
  const at = process.argv.indexOf(flag);
  return at >= 0 ? process.argv[at + 1] : undefined;
};

const modelArg = arg('--model');
if (!modelArg) {
  console.error('standard-benchmark: pass --model <gguf>');
  process.exit(2);
}
const modelPath = resolve(ROOT, modelArg);
if (!existsSync(modelPath)) {
  console.error(`standard-benchmark: model not found: ${modelPath}`);
  process.exit(2);
}
const limit = Number(arg('--limit') ?? 50);
const suites = (arg('--suite') ?? 'gsm8k,arc').split(',').map((s) => s.trim()).filter(Boolean);
const label = modelPath.split('/').pop()?.replace(/\.gguf$/, '') ?? 'model';
const out = arg('--out') ?? join(ROOT, `benchmarks/standard-${label}.json`);

// Env before first provider resolution; service imported lazily below.
process.env.LM_PROVIDER = 'llamacpp-embedded';
process.env.LM_LLAMACPP_MODEL = modelPath;

const { createLMService } = await import('@senars/lm');

interface SuiteResult {
  limit: number;
  passes: number;
  wallsMs: number;
  failures: Array<{ index: number; expected: string; got: string }>;
}

const fetchRows = async (dataset: string, config: string, split: string, count: number) => {
  const rows: Array<Record<string, unknown>> = [];
  while (rows.length < count) {
    const length = Math.min(100, count - rows.length);
    const url =
      `https://datasets-server.huggingface.co/rows?dataset=${dataset}` +
      `&config=${config}&split=${split}&offset=${rows.length}&length=${length}`;
    // Bounded like every other shipped fetch: a hung datasets-server must
    // fail the evidence run, not hang it (S66 audit).
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`datasets-server ${res.status} for ${dataset}`);
    const body = (await res.json()) as { rows: Array<{ row: Record<string, unknown> }> };
    if (!body.rows.length) break;
    rows.push(...body.rows.map((r) => r.row));
  }
  return rows;
};

const lastNumber = (text: string): number | null => {
  const matches = [...text.matchAll(/####\s*(-?[\d,]+(?:\.\d+)?)/g)];
  const pool = matches.length ? matches.map((m) => m[1]!) : [...text.matchAll(/-?[\d,]+(?:\.\d+)?/g)].map((m) => m[0]);
  const last = pool[pool.length - 1];
  if (last === undefined) return null;
  const value = Number(last.replace(/,/g, ''));
  return Number.isFinite(value) ? value : null;
};

interface Item {
  prompt: string;
  expected: string;
  extract: (text: string) => string | null;
}

const runSuite = async (items: Item[], maxTokens: number): Promise<SuiteResult> => {
  const service = createLMService();
  const result: SuiteResult = { limit: items.length, passes: 0, wallsMs: 0, failures: [] };
  for (let index = 0; index < items.length; index++) {
    const item = items[index]!;
    const started = Date.now();
    let text = '';
    try {
      text = await service.generateText(item.prompt, { temperature: 0, maxOutputTokens: maxTokens });
    } catch {
      text = '';
    }
    result.wallsMs += Date.now() - started;
    const got = item.extract(text);
    if (got !== null && got === item.expected) result.passes += 1;
    else if (result.failures.length < 5) {
      result.failures.push({ index, expected: item.expected, got: text.slice(0, 80).replace(/\s+/g, ' ') });
    }
  }
  return result;
};

const report: Record<string, unknown> = { model: modelArg, limit, suites: {} };

if (suites.includes('gsm8k')) {
  const rows = await fetchRows('openai/gsm8k', 'main', 'test', limit);
  const items: Item[] = rows.map((row) => ({
    prompt:
      `Solve the math problem briefly step by step, then give the final answer as '#### <number>'.\n\n` +
      `Problem: ${String(row.question)}\nSolution:`,
    expected: String(Number(String(row.answer).split('####')[1]!.replace(/,/g, '').trim())),
    extract: (text) => {
      const value = lastNumber(text);
      return value === null ? null : String(value);
    },
  }));
  const result = await runSuite(items, 1024);
  (report.suites as Record<string, unknown>).gsm8k = result;
  console.log(`gsm8k: ${result.passes}/${result.limit} passed (walls ${result.wallsMs}ms)`);
}

if (suites.includes('arc')) {
  const rows = await fetchRows('allenai/ai2_arc', 'ARC-Easy', 'test', limit);
  const letters = 'ABCD';
  const items: Item[] = rows.map((row) => {
    const choices = row.choices as { text: string[]; label: string[] };
    const goldIndex = choices.label.indexOf(String(row.answerKey));
    return {
      prompt:
        `Question: ${String(row.question)}\nChoices:\n` +
        choices.text.map((choice, i) => `${letters[i]}. ${choice}`).join('\n') +
        `\nBriefly explain, then finish with a line: Answer: <letter>`,
      expected: letters[goldIndex] ?? '',
      extract: (text) => {
        const labelled = [...text.toUpperCase().matchAll(/ANSWER:\s*\(?([A-D])\b/g)];
        if (labelled.length) return labelled[labelled.length - 1]![1]!;
        const standalone = [...text.toUpperCase().matchAll(/\b([A-D])\b/g)];
        return standalone[standalone.length - 1]?.[1] ?? null;
      },
    };
  });
  const result = await runSuite(items, 320);
  (report.suites as Record<string, unknown>).arc = result;
  console.log(`arc-easy: ${result.passes}/${result.limit} passed (walls ${result.wallsMs}ms)`);
}

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
console.log(`standard-benchmark: report -> ${out}`);
