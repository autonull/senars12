import { Hono } from 'hono';
import type { CapabilityRoutes, HealthStatus } from '../index';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

/** Default location of the ui build (`pnpm --filter @senars/ui build` output). */
export const DEFAULT_STUDIO_DIST = join(__dirname, '..', '..', '..', '..', 'ui', 'dist', 'client');

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.map': 'application/json',
};

const STUDIO_ENTRY = join('apps', 'studio', 'index.html');

/**
 * Serves the built ui Studio (Lit app in `ui/`) from @senars/server.
 *
 * The build emits absolute asset URLs (`/assets/js/...`, base '/'), so the
 * dist root is served at both `/` (assets/apps) and under the `/studio`
 * prefix (stripped). `/studio` redirects to the Studio entry page.
 * Extensionless app routes fall back to the Studio index (SPA).
 */
export function createStudioRoutes(distDir: string = DEFAULT_STUDIO_DIST): CapabilityRoutes {
  const root = resolve(distDir);
  const entryFile = join(root, STUDIO_ENTRY);

  const serveFile = (relativePath: string): { body: Buffer; type: string } | null => {
    const filePath = resolve(join(root, relativePath));
    if (!filePath.startsWith(root + '/') && filePath !== root) return null;
    if (!existsSync(filePath) || !statSync(filePath).isFile()) return null;
    const type = CONTENT_TYPES[extname(filePath)] ?? 'application/octet-stream';
    return { body: readFileSync(filePath), type };
  };

  return {
    mount(app: Hono) {
      const studio = new Hono();

      studio.get('/', (c) => c.redirect('/apps/studio/', 302));

      studio.get('/*', (c) => {
        const path = c.req.path.replace(/^\/studio\//, '/').replace(/^\/studio$/, '/');
        const relative = path.replace(/^\//, '');

        if (relative === '' ) {
          const entry = serveFile(STUDIO_ENTRY);
          return entry ? c.body(new Uint8Array(entry.body), 200, { 'Content-Type': entry.type }) : c.text('Studio build not found', 404);
        }

        const file = serveFile(relative);
        if (file) {
          return c.body(new Uint8Array(file.body), 200, { 'Content-Type': file.type });
        }

        // SPA fallback: extensionless routes under /apps/ serve the Studio entry.
        if ((relative.startsWith('apps/') || path.startsWith('/apps/')) && !extname(relative)) {
          const entry = serveFile(STUDIO_ENTRY);
          if (entry) return c.body(new Uint8Array(entry.body), 200, { 'Content-Type': entry.type });
        }

        return c.text('Not found', 404);
      });

      app.route('/studio', studio);

      // Dist-root paths referenced absolutely by the build (/assets/*, /apps/*).
      const serveDistRoot = (c: any) => {
        const relative = c.req.path.replace(/^\//, '');
        const file = serveFile(relative);
        if (file) return c.body(new Uint8Array(file.body), 200, { 'Content-Type': file.type });
        if (!extname(relative)) {
          const entry = serveFile(STUDIO_ENTRY);
          if (entry) return c.body(new Uint8Array(entry.body), 200, { 'Content-Type': entry.type });
        }
        return c.text('Not found', 404);
      };
      app.get('/assets/*', serveDistRoot);
      app.get('/apps/*', serveDistRoot);
    },

    async healthCheck(): Promise<HealthStatus> {
      const built = existsSync(entryFile);
      return {
        healthy: built,
        name: 'studio',
        message: built ? 'Studio build present' : 'Studio build missing (run pnpm --filter @senars/ui build)',
        details: { distDir: root, entry: STUDIO_ENTRY },
        timestamp: Date.now(),
      };
    },
  };
}
