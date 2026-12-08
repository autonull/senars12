import { promises as fs, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { governanceArtifactRegistry } from '../governance-registry.js';
import type { Flags } from '@senars/util/cli';
import { findBundle, Paths, readBundle } from '../bundle.js';
import { loadLedger } from '../parameter-ledger.js';
import { fail, requireBundle } from './helpers.js';

async function cmdView(flags: Flags): Promise<number> {
  const runId = flags.positional.shift();
  const port = flags.num('--port', 0);
  const openBrowser = flags.bool('--open');

  if (!runId) return fail('Error: runId required');

  try {
    const bundleDir = requireBundle(runId, flags);
    const bundle = await readBundle(bundleDir);

    if (!bundle.manifest) return fail('Error: manifest not found');
    if (!bundle.verdict) return fail('Error: verdict not found');

    if (port > 0) {
      return await serveDashboard(bundle, bundleDir, port, openBrowser);
    } else {
      return await generateStaticDashboard(bundle, bundleDir);
    }
  } catch (error) {
    return fail(`Error: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function serveDashboard(
  bundle: any,
  bundleDir: string,
  port: number,
  openBrowser: boolean
): Promise<number> {
  const { createServer } = await import('node:http');
  const { promises: fs } = await import('node:fs');

  const html = generateDashboardHTML(bundle, bundleDir);

  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
    });

    server.listen(port, () => {
      const url = `http://localhost:${port}`;
      console.log(`Dashboard running at ${url}`);
      if (openBrowser) {
        import('node:child_process').then(({ exec }) => exec(`open "${url}"`)).catch(() => {});
      }
      console.log('Press Ctrl+C to stop');
    });

    server.on('close', () => resolve(0));
    process.on('SIGINT', () => server.close());
  });
}

async function generateStaticDashboard(bundle: any, bundleDir: string): Promise<number> {
  const html = generateDashboardHTML(bundle, bundleDir);
  const outputPath = join(bundleDir, 'dashboard.html');
  await fs.writeFile(outputPath, html);
  console.log(`Static dashboard generated: ${outputPath}`);
  console.log(`Open with: open ${outputPath}`);
  return 0;
}

function generateDashboardHTML(bundle: any, bundleDir: string): string {
  const { manifest, verdict, checks, marks, events, frames, program } = bundle;

  const checksHtml = (checks || [])
    .map(
      (c: any) => `
    <tr>
      <td>${c.checkId || 'unknown'}</td>
      <td>${c.kind || 'unknown'}</td>
      <td>${c.passed ? '✅ Pass' : '❌ Fail'}</td>
      <td>${c.score?.toFixed(2) || 'N/A'}</td>
      <td>${c.details || ''}</td>
    </tr>
  `
    )
    .join('');

  const findingsHtml = (verdict.findings || [])
    .map(
      (f: any) => `
    <div class="finding ${f.severity}">
      <strong>${f.signature}</strong> (${f.severity})
      <p>${f.claim}</p>
      ${f.repairHint ? `<p class="hint">💡 ${f.repairHint}</p>` : ''}
    </div>
  `
    )
    .join('');

  const eventTypesHtml = Object.entries(groupEventsByType(events || []))
    .map(
      ([type, evs]) => `
    <div class="event-type">
      <strong>${type}</strong>: ${(evs as any[]).length} events
    </div>
  `
    )
    .join('');

  const programName = program?.name || manifest.program?.name || 'unknown';
  const runId = manifest.runId || bundleDir.split('/').pop() || 'unknown';

  // Load RLFP ledger data
  const ledger = loadLedgerSync();
  const recentEntries = ledger.entries.slice(-20).reverse();
  const ledgerHtml = recentEntries
    .map(
      (e: any) => `
    <tr>
      <td>${new Date(e.timestamp).toLocaleTimeString()}</td>
      <td>${e.parameterPath}</td>
      <td>${JSON.stringify(e.oldValue)}</td>
      <td>${JSON.stringify(e.newValue)}</td>
      <td>${e.qualityDelta?.toFixed(3) ?? 'N/A'}</td>
      <td>${e.verdictBefore ?? 'N/A'} → ${e.verdictAfter ?? 'N/A'}</td>
      <td>${e.promoted ? '✅' : '⏳'}</td>
    </tr>
  `
    )
    .join('');

  // Get governance artifacts for self-improvement tasks
  const taskArtifacts = governanceArtifactRegistry.getByKind('self-improvement-task' as any);
  const governanceHtml = taskArtifacts
    .map((a: any) => {
      const task = a.content;
      return `
      <div class="governance-item">
        <div class="gov-header">
          <strong>${task.taskId?.slice(0, 20) || 'unknown'}</strong>
          <span class="badge ${task.status || 'open'}">${task.status || 'open'}</span>
        </div>
        <div class="gov-meta">
          <span>Program: ${task.program?.name || 'unknown'}</span>
          <span>Risk: ${task.riskTier || 'unknown'}</span>
          <span>Findings: ${task.findings?.length || 0}</span>
          <span>Patches: ${task.suggestedPatches?.length || 0}</span>
        </div>
        <div class="gov-timeline">
          ${task.baselineRunId ? `<span>Baseline: ${task.baselineRunId.slice(0, 16)}</span>` : ''}
          ${task.status === 'promoted' ? '<span class="promoted-badge">✅ PROMOTED</span>' : ''}
        </div>
      </div>
    `;
    })
    .join('');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Observe Dashboard — ${runId}</title>
  <style>
    body { font-family: system-ui, sans-serif; margin: 0; padding: 20px; background: #1a1a2e; color: #eee; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #333; padding-bottom: 16px; margin-bottom: 24px; }
    .header h1 { margin: 0; font-size: 1.5rem; }
    .badge { padding: 4px 12px; border-radius: 12px; font-size: 0.875rem; font-weight: 600; }
    .badge.pass { background: #1a5c2e; color: #4ade80; }
    .badge.warn { background: #5c4e1a; color: #facc15; }
    .badge.fail { background: #5c1a1a; color: #f87171; }
    .badge.uncertain { background: #3d3d5c; color: #a5b4fc; }
    .badge.open { background: #3d3d5c; color: #a5b4fc; }
    .badge.verified { background: #1a5c2e; color: #4ade80; }
    .badge.promoted { background: #5c4e1a; color: #facc15; }
    .badge.rejected { background: #5c1a1a; color: #f87171; }
    .promoted-badge { background: #1a5c2e; color: #4ade80; padding: 2px 8px; border-radius: 4px; font-size: 0.75rem; }

    .tabs { display: flex; gap: 8px; margin-bottom: 24px; border-bottom: 1px solid #333; padding-bottom: 8px; }
    .tab { padding: 8px 16px; background: #16213e; border: 1px solid #2d3a5c; border-bottom: none; border-radius: 6px 6px 0 0; cursor: pointer; color: #9ca3af; }
    .tab.active { background: #1f2937; color: #fff; border-color: #3b82f6; }
    .tab:hover { color: #fff; }
    .tab-panel { display: none; }
    .tab-panel.active { display: block; }

    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(400px, 1fr)); gap: 24px; }
    .card { background: #16213e; border: 1px solid #2d3a5c; border-radius: 8px; padding: 20px; }
    .card h2 { margin: 0 0 16px; font-size: 1.1rem; color: #93c5fd; }
    table { width: 100%; border-collapse: collapse; font-size: 0.875rem; }
    th, td { padding: 8px 12px; text-align: left; border-bottom: 1px solid #2d3a5c; }
    th { color: #93c5fd; font-weight: 600; }
    td { font-family: monospace; font-size: 0.8rem; }
    .finding { padding: 12px; margin: 8px 0; border-radius: 6px; background: #1f2937; border-left: 4px solid #6b7280; }
    .finding.warn { border-color: #f59e0b; }
    .finding.fail { border-color: #ef4444; }
    .finding .hint { color: #60a5fa; font-size: 0.875rem; margin-top: 8px; }
    .event-type { padding: 8px 12px; background: #1f2937; margin: 4px 0; border-radius: 4px; }
    .meta { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px; }
    .meta-item { background: #1f2937; padding: 12px; border-radius: 6px; }
    .meta-label { color: #9ca3af; font-size: 0.75rem; text-transform: uppercase; }
    .meta-value { font-family: monospace; font-size: 0.875rem; }

    .gov-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
    .gov-meta { display: flex; gap: 16px; font-size: 0.875rem; color: #9ca3af; margin-bottom: 8px; }
    .gov-timeline { display: flex; gap: 16px; font-size: 0.75rem; color: #6b7280; }
    .governance-item { background: #1f2937; padding: 16px; border-radius: 6px; margin: 8px 0; border-left: 4px solid #3b82f6; }
  </style>
</head>
<body>
  <div class="header">
    <h1>Observe Dashboard</h1>
    <span class="badge ${verdict.overall}">${verdict.overall.toUpperCase()}</span>
  </div>

  <div class="meta">
    <div class="meta-item"><div class="meta-label">Run ID</div><div class="meta-value">${runId}</div></div>
    <div class="meta-item"><div class="meta-label">Program</div><div class="meta-value">${programName}</div></div>
    <div class="meta-item"><div class="meta-label">Lane</div><div class="meta-value">${manifest.lane || 'hermetic'}</div></div>
    <div class="meta-item"><div class="meta-label">Git SHA</div><div class="meta-value">${manifest.gitSha?.slice(0, 8) || 'unknown'}</div></div>
    <div class="meta-item"><div class="meta-label">Events</div><div class="meta-value">${events?.length || 0}</div></div>
    <div class="meta-item"><div class="meta-label">Findings</div><div class="meta-value">${verdict.findings?.length || 0}</div></div>
  </div>

  <div class="tabs">
    <button class="tab active" data-tab="overview">Overview</button>
    <button class="tab" data-tab="rlfp">RLFP Metrics</button>
    <button class="tab" data-tab="governance">Governance</button>
  </div>

  <div class="tab-panel active" id="panel-overview">
    <div class="grid">
      <div class="card">
        <h2>Checks (${checks?.filter((c: any) => c.passed).length || 0}/${checks?.length || 0} passed)</h2>
        <table>
          <thead><tr><th>Check ID</th><th>Kind</th><th>Result</th><th>Score</th><th>Details</th></tr></thead>
          <tbody>${checksHtml}</tbody>
        </table>
      </div>

      <div class="card">
        <h2>Findings (${verdict.findings?.length || 0})</h2>
        <div>${findingsHtml || '<p style="color:#666">No findings</p>'}</div>
      </div>

      <div class="card">
        <h2>Event Types</h2>
        <div>${eventTypesHtml || '<p style="color:#666">No events</p>'}</div>
      </div>

      <div class="card">
        <h2>Keyframes (${marks?.length || 0})</h2>
        <table>
          <thead><tr><th>Mark ID</th><th>Label</th><th>Time (s)</th></tr></thead>
          <tbody>
            ${(marks || []).map((m: any) => `<tr><td>${m.id}</td><td>${m.label}</td><td>${m.castT?.toFixed(2) || 'N/A'}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>
  </div>

  <div class="tab-panel" id="panel-rlfp">
    <div class="grid">
      <div class="card">
        <h2>Parameter Ledger (Recent Changes)</h2>
        ${
          ledger.entries.length > 0
            ? `
        <table>
          <thead><tr><th>Time</th><th>Parameter</th><th>Old</th><th>New</th><th>Quality Δ</th><th>Verdict</th><th>Promoted</th></tr></thead>
          <tbody>${ledgerHtml || '<tr><td colspan="7" style="text-align:center;color:#666">No entries</td></tr>'}</tbody>
        </table>
        `
            : '<p style="color:#666">No parameter changes recorded yet</p>'
        }
      </div>

      <div class="card">
        <h2>RLFP Statistics</h2>
        <div class="meta">
          <div class="meta-item"><div class="meta-label">Total Entries</div><div class="meta-value">${ledger.entries.length}</div></div>
          <div class="meta-item"><div class="meta-label">Promoted</div><div class="meta-value">${ledger.entries.filter((e: any) => e.promoted).length}</div></div>
          <div class="meta-item"><div class="meta-label">Avg Quality Δ</div><div class="meta-value">${(ledger.entries.filter((e: any) => e.qualityDelta !== undefined).reduce((s: number, e: any) => s + e.qualityDelta, 0) / Math.max(1, ledger.entries.filter((e: any) => e.qualityDelta !== undefined).length)).toFixed(3)}</div></div>
          <div class="meta-item"><div class="meta-label">Unique Parameters</div><div class="meta-value">${new Set(ledger.entries.map((e: any) => e.parameterPath)).size}</div></div>
        </div>
      </div>
    </div>
  </div>

  <div class="tab-panel" id="panel-governance">
    <div class="grid">
      <div class="card">
        <h2>Self-Improvement Tasks (Governance)</h2>
        <div>${governanceHtml || '<p style="color:#666">No self-improvement tasks found</p>'}</div>
      </div>

      <div class="card">
        <h2>Pipeline Status</h2>
        <div class="meta">
          <div class="meta-item"><div class="meta-label">Total Tasks</div><div class="meta-value">${taskArtifacts.length}</div></div>
          <div class="meta-item"><div class="meta-label">Open</div><div class="meta-value">${taskArtifacts.filter((a: any) => a.content.status === 'open').length}</div></div>
          <div class="meta-item"><div class="meta-label">Verified</div><div class="meta-value">${taskArtifacts.filter((a: any) => a.content.status === 'verified').length}</div></div>
          <div class="meta-item"><div class="meta-label">Promoted</div><div class="meta-value">${taskArtifacts.filter((a: any) => a.content.status === 'promoted').length}</div></div>
          <div class="meta-item"><div class="meta-label">Rejected</div><div class="meta-value">${taskArtifacts.filter((a: any) => a.content.status === 'rejected').length}</div></div>
        </div>
      </div>
    </div>
  </div>

  <script>
    // Tab switching
    document.querySelectorAll('.tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
        tab.classList.add('active');
        document.getElementById('panel-' + tab.dataset.tab).classList.add('active');
      });
    });

    // Auto-refresh every 5 seconds if served
    if (window.location.protocol === 'http:') {
      setInterval(() => window.location.reload(), 5000);
    }
  </script>
</body>
</html>`;
}

function groupEventsByType(
  events: Array<{ seq: number; ts: number; event: any }>
): Record<string, any[]> {
  const groups: Record<string, any[]> = {};
  for (const e of events) {
    const type = e.event?.type || 'unknown';
    if (!groups[type]) groups[type] = [];
    groups[type].push(e);
  }
  return groups;
}

function loadLedgerSync(): { entries: any[]; version: number } {
  try {
    const LEDGER_PATH = join(process.cwd(), '.cache', 'observe', 'parameter-ledger.json');
    const content = readFileSync(LEDGER_PATH, 'utf-8');
    return JSON.parse(content);
  } catch {
    return { entries: [], version: 1 };
  }
}

export const viewCommand = {
  name: 'view',
  description: 'Interactive dashboard for a run bundle',
  usage: 'senars observe view <runId> [--port <n>] [--open]',
  execute: cmdView,
};
