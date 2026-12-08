import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';
import type { Flags } from '@senars/util/cli';
import { findBundle, readBundle } from '../bundle.js';
import { fail, requireBundle } from './helpers.js';

async function cmdRepl(flags: Flags): Promise<number> {
  const runId = flags.positional.shift();

  if (!runId) return fail('Error: runId required');

  try {
    const bundleDir = requireBundle(runId, flags);
    const bundle = await readBundle(bundleDir);

    if (!bundle.manifest) return fail('Error: manifest not found');
    if (!bundle.verdict) return fail('Error: verdict not found');

    console.log(`\n📦 Observe REPL — Run: ${runId}`);
    console.log(
      `   Program: ${bundle.program?.name || bundle.manifest.program?.name || 'unknown'}`
    );
    console.log(`   Verdict: ${bundle.verdict.overall}`);
    console.log(
      `   Events: ${bundle.events?.length || 0} | Findings: ${bundle.verdict.findings?.length || 0} | Checks: ${bundle.checks?.length || 0}`
    );
    console.log('\nType .help for commands, .exit to quit\n');

    const rl = createInterface({ input: stdin, output: stdout, prompt: 'observe> ' });
    rl.prompt();

    for await (const line of rl) {
      const input = line.trim();
      if (!input) {
        rl.prompt();
        continue;
      }

      if (input.startsWith('.')) {
        await handleDotCommand(input.slice(1), bundle, rl);
      } else {
        await handleQuery(input, bundle, rl);
      }
      rl.prompt();
    }

    return 0;
  } catch (error) {
    return fail(`Error: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function handleDotCommand(cmd: string, bundle: any, rl: any): Promise<void> {
  const [name, ...args] = cmd.split(' ');

  switch (name) {
    case 'help':
    case 'h':
      console.log(`
Commands:
  .help, .h              Show this help
  .exit, .quit, .q       Exit REPL
  .verdict               Show verdict summary
  .findings              List all findings
  .checks                List all checks
  .events [type]         List events (filter by type)
  .marks                 List keyframe marks
  .frames                List frame hashes
  .manifest              Show manifest
  .program               Show program config
  .search <text>         Search events for text
  .filter <type> <field> <value>  Filter events
      `);
      break;

    case 'exit':
    case 'quit':
    case 'q':
      rl.close();
      break;

    case 'verdict':
    case 'v':
      printVerdict(bundle.verdict);
      break;

    case 'findings':
    case 'f':
      printFindings(bundle.verdict);
      break;

    case 'checks':
    case 'c':
      printChecks(bundle.checks);
      break;

    case 'events':
    case 'e': {
      const type = args[0];
      printEvents(bundle.events, type);
      break;
    }

    case 'marks':
    case 'm':
      printMarks(bundle.marks);
      break;

    case 'frames':
      printFrames(bundle.frames);
      break;

    case 'manifest':
      console.log(JSON.stringify(bundle.manifest, null, 2));
      break;

    case 'program':
      console.log(JSON.stringify(bundle.program, null, 2));
      break;

    case 'search':
    case 's': {
      const text = args.join(' ');
      if (!text) {
        console.log('Usage: .search <text>');
        break;
      }
      searchEvents(bundle.events, text);
      break;
    }

    case 'filter':
      if (args.length < 3) {
        console.log('Usage: .filter <type> <field> <value>');
        break;
      }
      filterEvents(bundle.events, args[0]!, args[1]!, args.slice(2).join(' '));
      break;

    default:
      console.log(`Unknown command: .${name}. Type .help for help.`);
  }
}

async function handleQuery(query: string, bundle: any, rl: any): Promise<void> {
  // Simple query language: type:field=value
  if (query.includes(':')) {
    const [type, rest] = query.split(':');
    const [field, value] = (rest ?? '').split('=');
    if (type && field && value) {
      filterEvents(bundle.events, type, field, value);
      return;
    }
  }

  // Full-text search
  searchEvents(bundle.events, query);
}

function printVerdict(verdict: any): void {
  console.log(`\n  Verdict: ${verdict.overall}`);
  console.log(`  Perception: ${verdict.perception}`);
  console.log(`  Findings: ${verdict.findings?.length || 0}`);
  if (verdict.findings?.length) {
    for (const f of verdict.findings) {
      console.log(`    ${f.severity.toUpperCase()}: ${f.signature} — ${f.claim}`);
    }
  }
}

function printFindings(verdict: any): void {
  if (!verdict.findings?.length) {
    console.log('  No findings');
    return;
  }
  for (const f of verdict.findings) {
    console.log(`\n  [${f.severity.toUpperCase()}] ${f.signature}`);
    console.log(`    ${f.claim}`);
    if (f.repairHint) console.log(`    💡 ${f.repairHint}`);
    if (f.evidence?.length)
      console.log(`    Evidence: ${f.evidence.map((e: any) => e.id).join(', ')}`);
  }
}

function printChecks(checks: any[]): void {
  if (!checks?.length) {
    console.log('  No checks');
    return;
  }
  for (const c of checks) {
    const status = c.passed ? '✅' : '❌';
    console.log(`  ${status} ${c.checkId} (${c.kind}) — score: ${c.score?.toFixed(2) || 'N/A'}`);
    console.log(`      ${c.details}`);
  }
}

function printEvents(events: any[], typeFilter?: string): void {
  const filtered = typeFilter ? events.filter((e) => e.event?.type === typeFilter) : events;
  console.log(
    `\n  Showing ${filtered.length} of ${events.length} events${typeFilter ? ` (type: ${typeFilter})` : ''}`
  );
  for (const e of filtered.slice(0, 50)) {
    const eventType = e.event?.type || 'unknown';
    const preview = JSON.stringify(e.event).slice(0, 120);
    console.log(`  [${e.seq}] ${eventType}: ${preview}...`);
  }
  if (filtered.length > 50) console.log(`  ... and ${filtered.length - 50} more`);
}

function printMarks(marks: any[]): void {
  if (!marks?.length) {
    console.log('  No marks');
    return;
  }
  for (const m of marks) {
    console.log(`  ${m.id}: ${m.label} @ ${m.castT?.toFixed(2) || m.t}ms`);
  }
}

function printFrames(frames: any[]): void {
  if (!frames?.length) {
    console.log('  No frames');
    return;
  }
  for (const f of frames) {
    console.log(`  ${f.hash.slice(0, 16)} @ ${f.timestamp}ms (mark: ${f.markId})`);
  }
}

function searchEvents(events: any[], text: string): void {
  const lower = text.toLowerCase();
  const matches = events.filter((e) => JSON.stringify(e.event).toLowerCase().includes(lower));
  console.log(`\n  Found ${matches.length} matches for "${text}"`);
  for (const e of matches.slice(0, 20)) {
    console.log(`  [${e.seq}] ${e.event?.type}: ${JSON.stringify(e.event).slice(0, 150)}...`);
  }
  if (matches.length > 20) console.log(`  ... and ${matches.length - 20} more`);
}

function filterEvents(events: any[], type: string, field: string, value: string): void {
  const matches = events.filter((e) => {
    if (e.event?.type !== type) return false;
    const parts = field.split('.');
    let val: any = e.event;
    for (const p of parts) {
      if (val === undefined) return false;
      val = val[p];
    }
    return String(val).toLowerCase().includes(value.toLowerCase());
  });
  console.log(`\n  Found ${matches.length} matches for ${type}.${field}="${value}"`);
  for (const e of matches.slice(0, 30)) {
    console.log(`  [${e.seq}] ${JSON.stringify(e.event).slice(0, 150)}...`);
  }
}

export const replCommand = {
  name: 'repl',
  description: 'REPL for bundle inspection',
  usage: 'senars observe repl <runId>',
  execute: cmdRepl,
};
