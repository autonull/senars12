/**
 * Edge Worker Web UI — minimal HTTP server for edge worker status.
 * Zero dependencies beyond Node.js stdlib.
 */

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createLogger } from '@senars/util/logger';

const logger = createLogger({ scope: 'edge:web-ui' });

export interface EdgeWebUIConfig {
  port: number;
  host?: string;
  agent?: unknown;
  /** Declared profile surface (run.ts passes the real profile it booted). */
  profile?: string;
  faculties?: string[];
  oracles?: string[];
}

/** Structural probe of the attached agent's NAR — every field optional. */
interface EdgeNarProbe {
  getState?: () => string;
  getCycleCount?: () => number;
  getConfig?: () => Record<string, unknown>;
  run?: (cycles: number) => Promise<unknown>;
  memory?: { listConcepts?: () => Array<{ term: { toString(): string } }> };
}

const narOf = (agent: unknown): EdgeNarProbe | undefined => {
  if (!agent || typeof agent !== 'object') return undefined;
  const a = agent as { getNAR?: () => unknown };
  const nar = typeof a.getNAR === 'function' ? a.getNAR() : agent;
  return nar && typeof nar === 'object' ? (nar as EdgeNarProbe) : undefined;
};

const CONFIG_KEYS = ['maxConcepts', 'fuelBudget', 'maxDepth', 'enableTemporal'] as const;

const configOf = (nar: EdgeNarProbe | undefined): Record<string, unknown> | null => {
  const cfg = nar?.getConfig?.();
  if (!cfg) return null;
  return Object.fromEntries(
    CONFIG_KEYS.filter((k) => cfg[k] !== undefined).map((k) => [k, cfg[k]])
  );
};

const HTML_TEMPLATE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>SeNARS Edge Worker</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: system-ui, -apple-system, sans-serif; background: #0d1117; color: #c9d1d9; line-height: 1.6; padding: 2rem; }
    .container { max-width: 800px; margin: 0 auto; }
    h1 { color: #58a6ff; margin-bottom: 0.5rem; }
    .subtitle { color: #8b949e; margin-bottom: 2rem; }
    .card { background: #161b22; border: 1px solid #30363d; border-radius: 6px; padding: 1.5rem; margin-bottom: 1rem; }
    .card h2 { color: #58a6ff; margin-bottom: 1rem; font-size: 1.1rem; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1rem; }
    .item { background: #0d1117; border: 1px solid #21262d; border-radius: 4px; padding: 1rem; }
    .item-label { color: #8b949e; font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 0.25rem; }
    .item-value { color: #c9d1d9; font-family: 'SF Mono', monospace; font-size: 0.9rem; }
    .status { display: inline-flex; align-items: center; gap: 0.5rem; }
    .status-dot { width: 8px; height: 8px; border-radius: 50%; background: #3fb950; }
    .status-dot.warning { background: #d29922; }
    .status-dot.error { background: #f85149; }
    pre { background: #0d1117; border: 1px solid #21262d; border-radius: 4px; padding: 1rem; overflow: auto; font-size: 0.85rem; }
    .endpoint { color: #58a6ff; text-decoration: none; }
    .endpoint:hover { text-decoration: underline; }
    .refresh-btn { background: #238636; border: none; color: white; padding: 0.5rem 1rem; border-radius: 4px; cursor: pointer; font-size: 0.9rem; }
    .refresh-btn:hover { background: #2ea043; }
  </style>
</head>
<body>
  <div class="container">
    <h1>🔧 SeNARS Edge Worker</h1>
    <p class="subtitle">Zero-LM, WASM-compatible reasoning engine</p>
    
    <div class="card">
      <h2>Status</h2>
      <div class="grid" id="status-grid">
        <div class="item">
          <div class="item-label">Worker Status</div>
          <div class="item-value status"><span class="status-dot" id="status-dot"></span><span id="status-text">Loading...</span></div>
        </div>
        <div class="item">
          <div class="item-label">Profile</div>
          <div class="item-value" id="profile-name">-</div>
        </div>
        <div class="item">
          <div class="item-label">Uptime</div>
          <div class="item-value" id="uptime">-</div>
        </div>
        <div class="item">
          <div class="item-label">Cycles Completed</div>
          <div class="item-value" id="cycles">-</div>
        </div>
      </div>
    </div>

    <div class="card">
      <h2>Configuration</h2>
      <div class="grid" id="config-grid"></div>
    </div>

    <div class="card">
      <h2>Faculties & Oracles</h2>
      <div class="grid">
        <div class="item">
          <div class="item-label">Faculties</div>
          <div class="item-value" id="faculties">-</div>
        </div>
        <div class="item">
          <div class="item-label">Oracles</div>
          <div class="item-value" id="oracles">-</div>
        </div>
      </div>
    </div>

    <div class="card">
      <h2>API Endpoints</h2>
      <ul style="list-style: none; display: grid; gap: 0.5rem;">
        <li><a class="endpoint" href="/api/status">GET /api/status</a> — Worker status JSON</li>
        <li><a class="endpoint" href="/api/config">GET /api/config</a> — Configuration JSON</li>
        <li><a class="endpoint" href="/api/concepts">GET /api/concepts</a> — Concept memory snapshot</li>
        <li><a class="endpoint" href="/api/cycle">POST /api/cycle</a> — Trigger reasoning cycle</li>
      </ul>
    </div>

    <div class="card">
      <button class="refresh-btn" onclick="loadStatus()">Refresh Status</button>
    </div>
  </div>

  <script>
    const startTime = Date.now();
    
    async function loadStatus() {
      try {
        const res = await fetch('/api/status');
        const data = await res.json();
        updateUI(data);
      } catch (err) {
        console.error('Failed to load status:', err);
        document.getElementById('status-text').textContent = 'Error loading status';
        document.getElementById('status-dot').className = 'status-dot error';
      }
    }

    function updateUI(data) {
      const statusDot = document.getElementById('status-dot');
      const statusText = document.getElementById('status-text');
      
      if (data.running) {
        statusDot.className = 'status-dot';
        statusText.textContent = 'Running';
      } else {
        statusDot.className = 'status-dot warning';
        statusText.textContent = 'Stopped';
      }

      document.getElementById('profile-name').textContent = data.profile || '-';
      document.getElementById('uptime').textContent = formatUptime(data.uptimeMs || (Date.now() - startTime));
      document.getElementById('cycles').textContent = data.cyclesCompleted?.toString() || '-';
      document.getElementById('faculties').textContent = data.faculties?.join(', ') || '-';
      document.getElementById('oracles').textContent = data.oracles?.join(', ') || '-';

      const configGrid = document.getElementById('config-grid');
      if (data.config) {
        configGrid.innerHTML = Object.entries(data.config).map(([k, v]) => \`
          <div class="item">
            <div class="item-label">\${k}</div>
            <div class="item-value">\${JSON.stringify(v)}</div>
          </div>
        \`).join('');
      }
    }

    function formatUptime(ms) {
      const secs = Math.floor(ms / 1000);
      const mins = Math.floor(secs / 60);
      const hours = Math.floor(mins / 60);
      if (hours > 0) return \`\${hours}h \${mins % 60}m \${secs % 60}s\`;
      if (mins > 0) return \`\${mins}m \${secs % 60}s\`;
      return \`\${secs}s\`;
    }

    // Initial load and periodic refresh
    loadStatus();
    setInterval(loadStatus, 5000);
  </script>
</body>
</html>`;

export async function startEdgeWebUI(config: EdgeWebUIConfig): Promise<() => Promise<void>> {
  const { port, host = '0.0.0.0', agent } = config;
  const startTime = Date.now();

  return new Promise((resolve, reject) => {
    const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
      const url = new URL(req.url || '/', `http://${host}:${port}`);
      const path = url.pathname;

      // CORS headers
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      try {
        if (path === '/' || path === '/index.html') {
          res.writeHead(200, { 'Content-Type': 'text/html' });
          res.end(HTML_TEMPLATE);
        } else if (path === '/api/status') {
          const uptimeMs = Date.now() - startTime;
          const nar = narOf(agent);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              running: nar?.getState?.() === 'running' || nar?.getState?.() === 'started',
              uptimeMs,
              cyclesCompleted: nar?.getCycleCount?.() ?? null,
              profile: config.profile ?? null,
              faculties: config.faculties ?? null,
              oracles: config.oracles ?? null,
              config: configOf(nar),
              timestamp: new Date().toISOString(),
            })
          );
        } else if (path === '/api/config') {
          const cfg = configOf(narOf(agent));
          if (!cfg) {
            res.writeHead(503, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'agent not attached' }));
          } else {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(cfg));
          }
        } else if (path === '/api/concepts') {
          const concepts = narOf(agent)?.memory?.listConcepts?.();
          if (!concepts) {
            res.writeHead(503, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'agent not attached' }));
          } else {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(
              JSON.stringify({
                concepts: concepts.map((c) => c.term.toString()),
                count: concepts.length,
              })
            );
          }
        } else if (path === '/api/cycle' && req.method === 'POST') {
          const nar = narOf(agent);
          if (!nar?.run) {
            res.writeHead(503, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'agent not attached' }));
          } else {
            await nar.run(1);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(
              JSON.stringify({ triggered: true, cyclesCompleted: nar.getCycleCount?.() ?? null })
            );
          }
        } else {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Not found' }));
        }
      } catch (err) {
        logger.error('Request handler error', err as Error);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Internal server error' }));
      }
    });

    server.on('error', (err) => {
      if ((err as NodeJS.ErrnoException).code === 'EADDRINUSE') {
        logger.error(`Port ${port} already in use`);
      } else {
        logger.error('Server error', err);
      }
      reject(err);
    });

    server.listen(port, host, () => {
      logger.info(`Edge Web UI at http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`);
      resolve(async () => {
        await new Promise<void>((res) => server.close(() => res()));
      });
    });
  });
}
