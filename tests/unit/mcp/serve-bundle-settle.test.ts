/**
 * Bundle-serve HTTP handler settles (S81 audit, Batch 46 class). The
 * `observe_replay` serve mode's handler was a bare async `createServer`
 * callback with an unguarded `createReadStream(...).pipe(res)` and an
 * unawaited `listen`: a file vanishing between `statSync` and the read
 * (or a directory whose `index.html` is missing) emitted an unhandled
 * stream `error` and crashed the host; a port already in use crashed
 * asynchronously *after* the tool had returned a "Serving …" success.
 * The handler now answers 500/destroys on failure, the stream error is
 * handled, and `serveBundleDirectory` awaits listening so a bind failure
 * rejects into the tool's error response (the `startHttp` shape).
 */
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { createServer as createNetServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serveBundleDirectory } from '@senars/bin/lib/mcp/tools';
import { afterEach, describe, expect, it } from 'vitest';

const freePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const probe = createNetServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const port = (probe.address() as { port: number }).port;
      probe.close(() => resolve(port));
    });
  });

const get = (port: number, path: string): Promise<Response> =>
  fetch(`http://127.0.0.1:${port}${path}`, { signal: AbortSignal.timeout(5000) });

describe('bundle serve settles (hermetic)', () => {
  let bundleDir = '';
  let server: Awaited<ReturnType<typeof serveBundleDirectory>> | null = null;

  const setup = async (): Promise<{ port: number }> => {
    bundleDir = await mkdtemp(join(tmpdir(), 'senars-serve-bundle-'));
    await writeFile(join(bundleDir, 'report.md'), 'bundle report');
    await mkdir(join(bundleDir, 'emptydir')); // directory with no index.html
    const port = await freePort();
    server = await serveBundleDirectory(bundleDir, port);
    return { port };
  };

  afterEach(async () => {
    server?.close();
    server = null;
    if (bundleDir) await rm(bundleDir, { recursive: true, force: true });
    bundleDir = '';
  });

  it('serves bundle files', async () => {
    const { port } = await setup();
    const res = await get(port, '/report.md');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('bundle report');
  });

  it('a directory without index.html settles the response instead of crashing on the stream error', async () => {
    const { port } = await setup();
    // statSync sees the directory, then the read stream fails ENOENT on the
    // missing index.html: pre-fix an unhandled stream 'error' crashes the
    // process and the response never ends.
    const res = await get(port, '/emptydir/').catch((error: unknown) => error);
    expect(res).not.toBeInstanceOf(Error); // settled response, not a hang/abort-only
    if (!(res instanceof Error)) await res.text().catch(() => undefined);
    // The server survives and keeps serving.
    const after = await get(port, '/report.md');
    expect(after.status).toBe(200);
  });

  it('rejects at serve time when the port is in use (no floating listen error)', async () => {
    const port = await freePort();
    const blocker = createNetServer();
    await new Promise<void>((resolve, reject) => {
      blocker.once('error', reject);
      blocker.listen(port, '127.0.0.1', resolve);
    });
    try {
      await expect(serveBundleDirectory(bundleDir, port)).rejects.toThrow(/EADDRINUSE|address already in use/i);
    } finally {
      blocker.close();
    }
  });
});
