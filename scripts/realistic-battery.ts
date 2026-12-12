#!/usr/bin/env tsx
/**
 * Realistic-task battery (TODO20 items 2+4): scripted live bot sessions
 * across application classes (`battery-*` programs in observe/programs.json),
 * classified correct/wrong/empty/honest with named failure classes.
 *
 *   pnpm battery:realistic                          # full battery vs default model
 *   pnpm battery:realistic --demo                   # item-4 presenter: labelled
 *                                                   # reasoning trace, full stack
 *                                                   # vs raw-LM black-box arm
 *   pnpm battery:realistic --model <gguf> [--out <report.json>]
 *   pnpm battery:realistic --server http://127.0.0.1:18080 [--item <name>]
 *                                                   # shared llama-server: model
 *                                                   # loads once, not per item
 *   pnpm battery:realistic --corpus                 # also harvest labelled
 *                                                   # gate-corpus rows (item 3
 *                                                   # calibration programme):
 *                                                   # surfaces egress scores
 *                                                   # in bot transcripts
 *
 * Report (benchmarks/realistic-battery-<label>.json) is evidence, not a
 * gate: pass floors stay with the bot suites. Demo mode prints the
 * presenter transcript per scenario item as each run completes, then the
 * raw model answering the same question in one black-box generation.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { listSpawnedPrograms, type SpawnedProgram } from '@senars/observe/programs';
import {
  BATTERY_PREFIX,
  DEMO_BATTERY_ITEMS,
  batterySpecFor,
  fabricatedTwins,
  gateCorpusRows,
  presentTranscript,
  runBattery,
  runSpawnedProgram,
  type SpawnedRunResult,
} from '@senars/observe/run';
import { ROOT } from './lib/core/root.ts';

const arg = (flag: string): string | undefined => {
  const at = process.argv.indexOf(flag);
  return at >= 0 ? process.argv[at + 1] : undefined;
};

const server = arg('--server');
const model = arg('--model') ?? join(ROOT, '.models/gemma-4-E2B_q4_0-it.gguf');
if (!server && !existsSync(model)) {
  console.error(`realistic-battery: model not found: ${model} (pass --model <gguf> or --server <url>)`);
  process.exit(2);
}
const demo = process.argv.includes('--demo');
const label = server ? 'server' : (model.split('/').pop()?.replace(/\.gguf$/, '') ?? 'model');
const out = arg('--out') ?? join(ROOT, `benchmarks/realistic-battery-${demo ? 'demo-' : ''}${label}.json`);
const corpus = process.argv.includes('--corpus');
const env = {
  ...(server
    ? { LM_PROVIDER: 'llamacpp', LM_LLAMACPP_HOST: server }
    : { LM_PROVIDER: 'llamacpp-embedded', LM_LLAMACPP_MODEL: model }),
  ...(corpus ? { SENARS_BOT_EGRESS_VERDICT: '1' } : {}),
};
const itemArg = arg('--item');

const all = await listSpawnedPrograms();
const wanted = demo ? new Set<string>(DEMO_BATTERY_ITEMS) : itemArg ? new Set([itemArg]) : null;
const programs = all.filter((p) =>
  wanted ? wanted.has(p.name) : p.name.startsWith(BATTERY_PREFIX)
);
if (!programs.length) {
  console.error('realistic-battery: no battery programs declared');
  process.exit(2);
}

const outputs = new Map<string, string>();
const report = await runBattery({
  programs,
  modelLabel: server ?? model,
  env,
  drive: async (program: SpawnedProgram, opts): Promise<SpawnedRunResult> => {
    const run = await runSpawnedProgram(program, opts);
    outputs.set(program.name, run.result.output ?? '');
    return run;
  },
});

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);

if (corpus) {
  const answersByName = new Map(
    programs.map((p) => [
      p.name,
      (p.success_criteria.response_answers ?? []) as readonly string[],
    ])
  );
  const harvested = gateCorpusRows(
    report.items.map((item) => ({
      item,
      output: outputs.get(item.name) ?? '',
      needles: answersByName.get(item.name) ?? [],
    }))
  );
  // Unsupported examples are derived twins of supported rows (the battery
  // itself produces no wrong answers); see fabricatedTwins.
  const rows = [...harvested, ...fabricatedTwins(harvested)];
  // Timestamped so successive harvests accumulate — including same-day
  // reruns, which a date-only suffix would overwrite (the eval reads every
  // gate-corpus-*.json).
  const corpusOut = join(
    ROOT,
    `benchmarks/gate-corpus-${label}-${report.generatedAt.replace(/[:.]/g, '-')}.json`
  );
  writeFileSync(
    corpusOut,
    `${JSON.stringify({ generatedAt: report.generatedAt, model: report.model, rows }, null, 2)}\n`
  );
  console.log(`realistic-battery: gate corpus (${rows.length} rows) -> ${corpusOut}`);
}

if (!demo) {
  for (const [className, row] of Object.entries(report.summary.byClass)) {
    console.log(
      `${className}: correct=${row.correct} wrong=${row.wrong} empty=${row.empty} honest=${row.honest} invalid=${row.invalid}`
    );
  }
  for (const item of report.items) {
    console.log(
      `${item.name} [${item.className}] ${item.outcome}${item.failureClass ? ` (${item.failureClass})` : ''} grounded=${item.grounded} search=${item.searchStatus} ${(item.wallsMs / 1000).toFixed(1)}s`
    );
  }
  console.log(`realistic-battery: report -> ${out}`);
} else {
  // Item 4: same scenario through both arms. Full stack shows its stages;
  // the raw arm is a single opaque generation (standard-benchmark pattern).
  if (server) {
    process.env.LM_PROVIDER = 'llamacpp';
    process.env.LM_LLAMACPP_HOST = server;
  } else {
    process.env.LM_PROVIDER = 'llamacpp-embedded';
    process.env.LM_LLAMACPP_MODEL = model;
  }
  const { createLMService } = await import('@senars/lm');
  const service = createLMService();
  for (const item of report.items) {
    const program = programs.find((p) => p.name === item.name)!;
    const spec = batterySpecFor(item.name)!;
    console.log(
      '\n' +
        presentTranscript({
          spec,
          stdin: program.stdin ?? [],
          output: outputs.get(item.name) ?? '',
          wallsMs: item.wallsMs,
          outcome: item.outcome,
          failureClass: item.failureClass,
          searchStatus: item.searchStatus,
        }).join('\n')
    );
    const started = Date.now();
    // Surface transport failures as text (never swallow to ''): a dead
    // server must read as a dead server, not as an empty black-box answer.
    const raw = await service
      .generateText(item.question, { temperature: 0, maxOutputTokens: 512 })
      .catch((e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e)));
    console.log(
      `Raw LM (black box, ${((Date.now() - started) / 1000).toFixed(1)}s): ${raw.replace(/\s+/g, ' ').slice(0, 400)}`
    );
  }
  console.log(`\nrealistic-battery demo: report -> ${out}`);
}
