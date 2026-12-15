#!/usr/bin/env tsx
/**
 * Gate audit generator (TODO15 S0.4) — regenerates `docs/GATE_AUDIT.md` from
 * the tree: kernel gate implementations + their recorded gate names, kernel
 * stage ports, and the log-writer surface (files minting/emitting/appending
 * events). Deterministic: everything sorted, no timestamps inside counts.
 *
 * Run: pnpm gate:audit
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ROOT } from './lib/core/root.ts';

const SRC = join(ROOT, 'packages');

function tsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...tsFiles(path));
    else if (entry.name.endsWith('.ts')) out.push(path);
  }
  return out.sort();
}

const rel = (path: string): string => relative(ROOT, path).split('\\').join('/');
const read = (path: string): string => readFileSync(path, 'utf8');

// --- 1. Gate implementations -------------------------------------------------
interface GateRow {
  file: string;
  className: string;
  gateNames: string[];
}

function gateRows(): GateRow[] {
  const gatesDir = join(ROOT, 'packages', 'governance', 'src', 'gates');
  const rows: GateRow[] = [];
  for (const file of tsFiles(gatesDir)) {
    if (!/\/Kernel[A-Z]\w*Gate\.ts$/.test(file)) continue;
    const text = read(file);
    const className =
      /export class (\w*Gate)\b/.exec(text)?.[1] ?? /export class (\w+)/.exec(text)?.[1] ?? '(unknown)';
    const gateNames = [
      ...new Set(
        [...text.matchAll(/decideAndRecord\(\s*['\"](\w+)['\"]/g)].map((m) => m[1]!)
      ),
    ].sort();
    rows.push({ file: rel(file), className, gateNames });
  }
  return rows.sort((a, b) => a.className.localeCompare(b.className));
}

// --- 2. Kernel stage ports ---------------------------------------------------
function kernelPorts(): { file: string; ports: string[] }[] {
  const kernelDir = join(ROOT, 'packages', 'kernel', 'src');
  const rows: { file: string; ports: string[] }[] = [];
  for (const file of tsFiles(kernelDir)) {
    const ports = [
      ...new Set(
        [...read(file).matchAll(/export interface (\w*Port\w*)/g)].map((m) => m[1]!)
      ),
    ].sort();
    if (ports.length > 0) rows.push({ file: rel(file), ports });
  }
  return rows.sort((a, b) => a.file.localeCompare(b.file));
}

// --- 3. Log writers ------------------------------------------------------------
const WRITER_PATTERNS: { label: string; re: RegExp }[] = [
  { label: 'mintCognitiveEvent(', re: /mintCognitiveEvent\(/g },
  { label: 'emitEvent(', re: /emitEvent\(/g },
  { label: 'recordGateDecision(', re: /recordGateDecision\(/g },
  { label: '.record(', re: /\.record\(/g },
  { label: '.append(', re: /\.append\(/g },
];

function logWriters(): { file: string; counts: Record<string, number>; total: number }[] {
  const rows: { file: string; counts: Record<string, number>; total: number }[] = [];
  for (const file of tsFiles(SRC)) {
    if (file.includes('/generated/')) continue;
    const text = read(file);
    const counts: Record<string, number> = {};
    let total = 0;
    for (const { label, re } of WRITER_PATTERNS) {
      const n = [...text.matchAll(re)].length;
      if (n > 0) counts[label] = n;
      total += n;
    }
    if (total > 0) rows.push({ file: rel(file), counts, total });
  }
  return rows.sort((a, b) => b.total - a.total || a.file.localeCompare(b.file));
}

function main(): void {
  const gates = gateRows();
  const ports = kernelPorts();
  const writers = logWriters();
  const writerTotal = writers.reduce((sum, w) => sum + w.total, 0);

  const lines: string[] = [];
  lines.push('# Gate Audit — generated from code (TODO15 S0.4)');
  lines.push('');
  lines.push('**Generated:** from code by `pnpm gate:audit` (`scripts/gate-audit.ts`)');
  lines.push('**Scope:** `src/` — kernel gates, stage ports, log writers');
  lines.push('');
  lines.push('## Executive summary');
  lines.push('');
  lines.push(
    `- **${gates.length} gate implementations** in \`src/governance/gates/\` (L2 registrations behind kernel stage ports).`
  );
  lines.push(
    `- **${ports.reduce((n, r) => n + r.ports.length, 0)} kernel ports** declared in \`packages/kernel/src/\`.`
  );
  lines.push(
    `- **${writers.length} log-writer files** (${writerTotal} mint/emit/record call sites) — the event surface the audit enumerates below.`
  );
  lines.push('- Admission is fail-closed at the proposal judge (§1.2 stages 0–7); gates record decisions, the log is the audit truth.');
  lines.push('');
  lines.push('## 1. Gate implementations');
  lines.push('');
  lines.push('| Gate class | File | Recorded gate names |');
  lines.push('| --- | --- | --- |');
  for (const row of gates) {
    lines.push(`| \`${row.className}\` | \`${row.file}\` | ${row.gateNames.map((g) => `\`${g}\``).join(', ') || '—'} |`);
  }
  lines.push('');
  lines.push('## 2. Kernel stage ports');
  lines.push('');
  lines.push('| File | Ports |');
  lines.push('| --- | --- |');
  for (const row of ports) {
    lines.push(`| \`${row.file}\` | ${row.ports.map((p) => `\`${p}\``).join(', ')} |`);
  }
  lines.push('');
  lines.push('## 3. Log writers (mint / emit / record call sites, descending)');
  lines.push('');
  lines.push('| File | Calls | Breakdown |');
  lines.push('| --- | --- | --- |');
  for (const row of writers) {
    const breakdown = Object.entries(row.counts)
      .map(([label, n]) => `${label} ${n}`)
      .join('; ');
    lines.push(`| \`${row.file}\` | ${row.total} | ${breakdown} |`);
  }
  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push('Regenerate: `pnpm gate:audit`. Hand edits are overwritten.');
  lines.push('');

  const out = join(ROOT, 'docs', 'GATE_AUDIT.md');
  const rendered = lines.join('\n');
  /** `--check` exits 1 on a stale artifact (wired into the check gate group). */
  if (process.argv.includes('--check')) {
    if (!existsSync(out) || readFileSync(out, 'utf8') !== rendered) {
      console.error(
        'gate:audit FAILED — docs/GATE_AUDIT.md is stale; run `pnpm gate:audit`'
      );
      process.exit(1);
    }
    console.log(
      `gate-audit: ${gates.length} gates, ${ports.length} port files, ${writers.length} writer files -> docs/GATE_AUDIT.md fresh`
    );
    return;
  }
  writeFileSync(out, rendered);
  console.log(
    `gate-audit: ${gates.length} gates, ${ports.length} port files, ${writers.length} writer files -> docs/GATE_AUDIT.md`
  );
}

main();
