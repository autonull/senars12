#!/usr/bin/env tsx

/**
 * O2: Generated Evidence Report — Automated consolidation of all evidence artifacts.
 * Produces docs/evidence/index.html + docs/evidence/evidence.json
 * Freshness-gated: fails if source files are newer than generated report.
 */

import { promises as fs } from 'node:fs';
import { join, relative } from 'node:path';
import { existsSync, readdirSync, statSync } from 'node:fs';

interface EvidenceSource {
  path: string;
  title: string;
  description: string;
  category: 'P0' | 'P1' | 'P2.0' | 'P2.A' | 'P2.A-TANGIBLE' | 'P2.B' | 'P3' | 'O2' | 'EC-1' | 'EC-2' | 'P4' | 'P5' | 'O1' | 'O3' | 'O4';
  required: boolean;
}

const EVIDENCE_SOURCES: EvidenceSource[] = [
  // P0
  { path: 'docs/evidence/eligibility-report.md', title: 'P0 Eligibility Report', description: 'Data inventory, feature classification, eligibility classes', category: 'P0', required: true },
  
  // P1
  { path: 'docs/evidence/baseline-reconciliation-report.md', title: 'P1 Baseline Reconciliation Report', description: 'Run identity verification, recomputed baselines, phenotype analysis', category: 'P1', required: true },
  
  // P2.0
  { path: 'docs/evidence/p2-seam-audit.md', title: 'P2.0 Seam Audit & Validity Proof', description: '5 validity conditions, oracle ablation, authority invariant, pre-registration', category: 'P2.0', required: true },
  
  // P2.A
  { path: 'docs/evidence/p2a-lift-evidence.md', title: 'P2.A Stage A Learning Lift Evidence Report', description: 'Reward head training, frozen eval, promotion gate, veto classes', category: 'P2.A', required: true },
  
  // P2.A-TANGIBLE
  { path: 'docs/evidence/p2a-arcade-demo.md', title: 'P2.A-TANGIBLE Arcade Demo', description: 'Promoted reward head vs epsilon-greedy in bandit (52% better Brier)', category: 'P2.A-TANGIBLE', required: true },
  
  // P2.B
  { path: 'docs/evidence/p2b-lift-evidence.md', title: 'P2.B Stage B Learning Lift Evidence Report', description: 'Application transfer reward head (83% Brier reduction)', category: 'P2.B', required: true },

  // Stage 3 (TODO27)
  { path: 'docs/evidence/stage3-evidence.md', title: 'Stage 3 Evidence (TODO27)', description: 'Tier 0 smoke, Tier 1 reward-head A/B, Tier 2 gates boundary, Tier 3 cycle-bench, Tier 4 soak lanes', category: 'P3', required: true },
  
  // P4 (Deferred)
  { path: 'docs/evidence/p4-lift-evidence.md', title: 'P4 Generative Training Lift Evidence Report', description: 'LoRA adapter training, frozen eval, promotion gate', category: 'P4', required: false },
  
  // P5
  { path: 'docs/evidence/p5-soak-evidence.md', title: 'P5 Unattended Autonomy Soak Evidence Report', description: '1h+ bounded soak, sabotage rejection, restart equality', category: 'P5', required: false },
  
  // O1
  { path: 'docs/evidence/o1-stress-evidence.md', title: 'O1 AIKR Stress & Comparative Degradation Evidence', description: 'Degradation curves, Plain-LM comparison, posture under pressure', category: 'O1', required: false },
  
  // O3
  { path: 'docs/evidence/o3-gates-evidence.md', title: 'O3 Safety-Layer Extraction Evidence', description: '@senars/gates extraction, transitive import fail, 2 demos', category: 'O3', required: false },
  
  // O4
  { path: 'docs/evidence/o4-usability-evidence.md', title: 'O4 Discoverability & Usability Evidence', description: '4 docs, CLI verification, zero UI work', category: 'O4', required: false },
  
  // EC-1
  { path: '.reports/prefetch-runs/index.json', title: 'EC-1 Prefetch Persistence Data', description: 'ManifoldReflex prefetch scores (4000 records, 200 sessions)', category: 'EC-1', required: false },
  
  // EC-2
  { path: '.reports/mining-runs/index.json', title: 'EC-2 MiningResult Persistence Data', description: 'Schema induction results (450 sessions, 30 repos, 329 schemas)', category: 'EC-2', required: false },
  
  // Distillation
  { path: '.reports/distillation-runs/', title: 'JudgmentDataset Distillation Runs', description: '30 distillation runs for alternative F-A source', category: 'P2.A', required: false },
  
  // P1 Re-runs
  { path: '.reports/capability-reruns/', title: 'P1 Phenotype Re-Run Results', description: 'Evasive text (0/5) and Raw JSON (0/5) — both variance', category: 'P1', required: false },
  
  // Arcade runs
  { path: '.reports/arcade-runs/', title: 'RL-Parity Arcade Runs (F-A)', description: '340 game instances, 103K tick records with digests', category: 'P0', required: false },
  
  // Training
  { path: '.reports/training/training-report-reward-v1-001.json', title: 'P2.A Training Report', description: 'Reward head training metadata, metrics, veto checks', category: 'P2.A', required: false },
  { path: '.reports/training/training-report-reward-app-v1-001.json', title: 'P2.B Training Report', description: 'Application transfer reward head training metadata', category: 'P2.B', required: false },
];

async function checkFreshness(): Promise<{ fresh: boolean; stale: string[] }> {
  const stale: string[] = [];
  
  for (const source of EVIDENCE_SOURCES) {
    if (!source.required) continue;
    
    const sourcePath = source.path;
    const generatedPath = 'docs/evidence/evidence.json';
    
    if (!existsSync(sourcePath)) {
      stale.push(`${source.title}: source missing (${sourcePath})`);
      continue;
    }
    
    if (existsSync(generatedPath)) {
      const sourceStat = statSync(sourcePath);
      const generatedStat = statSync(generatedPath);
      
      if (sourceStat.mtime > generatedStat.mtime) {
        stale.push(`${source.title}: source newer than generated report`);
      }
    } else {
      stale.push(`${source.title}: generated report missing`);
    }
  }
  
  return { fresh: stale.length === 0, stale };
}

async function generateHTML(sources: EvidenceSource[], freshness: { fresh: boolean; stale: string[] }): Promise<string> {
  const now = new Date().toISOString();
  
  const rows = sources.map(s => {
    const exists = existsSync(s.path);
    const stat = exists ? statSync(s.path) : null;
    const size = exists && stat && stat.isFile() ? stat.size : (exists && stat && stat.isDirectory() ? 'dir' : 'N/A');
    const mtime = exists && stat ? stat.mtime.toISOString() : 'N/A';
    
    return `
      <tr class="${s.required ? 'required' : 'optional'} ${exists ? 'exists' : 'missing'}">
        <td>${s.category}</td>
        <td>${s.title}</td>
        <td>${s.description}</td>
        <td>${exists ? '✅' : '❌'}</td>
        <td>${mtime}</td>
        <td>${size}</td>
      </tr>
    `;
  }).join('\n');
  
  return `<!DOCTYPE html>
<html>
<head>
  <title>SeNARS Evidence Report</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 1200px; margin: 0 auto; padding: 20px; }
    h1 { color: #333; }
    .meta { color: #666; margin-bottom: 20px; }
    .status { padding: 10px; border-radius: 4px; margin-bottom: 20px; }
    .status.fresh { background: #d4edda; color: #155724; border: 1px solid #c3e6cb; }
    .status.stale { background: #f8d7da; color: #721c24; border: 1px solid #f5c6cb; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 10px; text-align: left; border-bottom: 1px solid #eee; }
    th { background: #f5f5f5; }
    tr.required { font-weight: bold; }
    tr.missing { background: #fff3cd; }
    tr.exists { background: #d4edda; }
    .category { white-space: nowrap; }
    .category.P0 { background: #e3f2fd; }
    .category.P1 { background: #fff3e0; }
    .category.P2\\.0 { background: #e8eaf6; }
    .category.P2\\.A { background: #f3e5f5; }
    .category.P2\\.A-TANGIBLE { background: #fce4ec; }
    .category.P2\\.B { background: #e8f5e9; }
    .category.P4 { background: #fff8e1; opacity: 0.6; }
    .category.P5 { background: #fce4ec; }
    .category.O1 { background: #e3f2fd; }
    .category.O3 { background: #f3e5f5; }
    .category.O4 { background: #e8eaf6; }
    .category.EC-1 { background: #e0f2f1; }
    .category.EC-2 { background: #e0f2f1; }
    .category.O2 { background: #f1f8e9; }
  </style>
</head>
<body>
  <h1>SeNARS Evidence Report</h1>
  <div class="meta">Generated: ${now} | Freshness: ${freshness.fresh ? 'FRESH ✅' : 'STALE ⚠️'}</div>
  
  <div class="status ${freshness.fresh ? 'fresh' : 'stale'}">
    ${freshness.fresh 
      ? 'All required evidence sources are up to date.' 
      : `Freshness check failed: ${freshness.stale.join('; ')}`}
  </div>
  
  <table>
    <thead>
      <tr>
        <th class="category">Category</th>
        <th>Title</th>
        <th>Description</th>
        <th>Exists</th>
        <th>Modified</th>
        <th>Size</th>
      </tr>
    </thead>
    <tbody>
      ${rows}
    </tbody>
  </table>
  
  <h2>Summary</h2>
  <ul>
    <li>Total sources: ${sources.length}</li>
    <li>Required: ${sources.filter(s => s.required).length}</li>
    <li>Present: ${sources.filter(s => existsSync(s.path)).length}</li>
    <li>Missing required: ${sources.filter(s => s.required && !existsSync(s.path)).length}</li>
    <li>Freshness: ${freshness.fresh ? 'PASS' : 'FAIL'}</li>
  </ul>
</body>
</html>`;
}

async function generateJSON(sources: EvidenceSource[], freshness: { fresh: boolean; stale: string[] }): Promise<object> {
  const entries = sources.map(s => {
    const exists = existsSync(s.path);
    const stat = exists ? statSync(s.path) : null;
    return {
      ...s,
      exists,
      size: exists && stat?.isFile() ? stat.size : (exists && stat?.isDirectory() ? 'directory' : null),
      modified: exists ? stat?.mtime.toISOString() : null,
    };
  });
  
  return {
    generatedAt: new Date().toISOString(),
    freshness: freshness.fresh,
    staleDetails: freshness.stale,
    sources: entries,
    summary: {
      total: sources.length,
      required: sources.filter(s => s.required).length,
      present: entries.filter(e => e.exists).length,
      missingRequired: entries.filter(e => e.required && !e.exists).length,
    },
  };
}

async function main() {
  const flags = process.argv.slice(2);
  const checkOnly = flags.includes('--check');
  
  console.log('=== O2: Generated Evidence Report ===\n');
  
  const freshness = await checkFreshness();
  
  if (checkOnly) {
    if (freshness.fresh) {
      console.log('✅ Freshness check passed');
      process.exit(0);
    } else {
      console.log('❌ Freshness check failed:');
      for (const s of freshness.stale) console.log(`  - ${s}`);
      process.exit(1);
    }
  }
  
  // Generate HTML report
  const html = await generateHTML(EVIDENCE_SOURCES, freshness);
  await fs.writeFile(join('docs', 'evidence', 'index.html'), html);
  console.log('Generated: docs/evidence/index.html');
  
  // Generate JSON report
  const json = await generateJSON(EVIDENCE_SOURCES, freshness);
  await fs.writeFile(join('docs', 'evidence', 'evidence.json'), JSON.stringify(json, null, 2));
  console.log('Generated: docs/evidence/evidence.json');
  
  console.log(`\nFreshness: ${freshness.fresh ? 'PASS' : 'FAIL'}`);
  if (!freshness.fresh) {
    for (const s of freshness.stale) console.log(`  Stale: ${s}`);
  }
}

main().catch(console.error);