import { createReadStream, promises as fs, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import type { Flags } from '@senars/util/cli';
import { findBundle, Paths } from '../bundle.js';
import { getLogger } from '../logger.js';
import { type ObserveRunResult, observeRun } from '../run/index.js';

const logger = getLogger('CommandHelpers');

export function fail(msg: string): number {
  console.error(msg);
  return 1;
}

export function requireBundle(runId: string, _flags: Flags): string {
  const bundleDir = findBundle(runId);
  if (!bundleDir) throw new Error(`Bundle not found: ${runId}`);
  return bundleDir;
}

export function applySurfaceOptions(program: any, flags: Flags): void {
  program.observe.lane = flags.has('--live') ? 'live' : 'hermetic';
  program.observe.surfaces = (
    flags.str('--surfaces', '') ||
    flags.str('-s', '') ||
    'console'
  ).split(',') as ('console' | 'ui')[];
  if (flags.str('--ui-url', '') || flags.str('-u', ''))
    program.observe.uiUrl = flags.str('--ui-url', '') || flags.str('-u', '');
}

export async function publishRun(result: ObserveRunResult): Promise<void> {
  const generatedDir = join(Paths.generatedObservations, result.runId);
  await fs.mkdir(generatedDir, { recursive: true });
  await fs.cp(result.reportPath, join(generatedDir, 'report.md'));
  await fs.cp(join(result.bundleDir, 'console.cast'), join(generatedDir, 'console.cast'));
  console.log(`Published to: ${generatedDir}`);
}

export async function serveBundle(bundleDir: string, port: number): Promise<number> {
  const mimeTypes: Record<string, string> = {
    '.webm': 'video/webm',
    '.cast': 'application/octet-stream',
    '.json': 'application/json',
    '.md': 'text/markdown',
    '.jpg': 'image/jpeg',
    '.jsonl': 'application/json',
  };
  const server = createServer(async (req: any, res: any) => {
    const url = new URL(req.url ?? '/', `http://localhost:${port}`);
    let filePath = join(bundleDir, url.pathname.slice(1));
    if (!filePath.startsWith(bundleDir)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    try {
      const stat = statSync(filePath);
      if (stat.isDirectory()) filePath = join(filePath, 'index.html');
    } catch {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = extname(filePath);
    const contentType = mimeTypes[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType });
    createReadStream(filePath).pipe(res);
  });
  server.listen(port, () => {
    console.log(`  Server running at http://localhost:${port}`);
    console.log(`  UI video: http://localhost:${port}/ui.webm`);
    console.log(`  Console cast: http://localhost:${port}/console.cast`);
    console.log(`  Report: http://localhost:${port}/report.md`);
    console.log('  Press Ctrl+C to stop');
  });
  await new Promise<void>((resolve) => {
    process.on('SIGINT', () => server.close(() => resolve()));
  });
  return 0;
}
