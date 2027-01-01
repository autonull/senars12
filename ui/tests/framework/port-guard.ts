import { execFileSync } from 'node:child_process';

/**
 * Fail fast when a stale agent server already owns the Playwright port.
 * `SO_REUSEPORT` lets a second server bind the same port, so surviving
 * processes can serve stale transforms into captures or tests.
 */
export function assertPortFree(port: number): void {
  let pids: string[] = [];
  try {
    pids = execFileSync('lsof', ['-ti', `:${port}`], { encoding: 'utf8' })
      .trim()
      .split(/\s+/)
      .filter(Boolean);
  } catch {
    return;
  }
  if (pids.length === 0) return;
  throw new Error(
    `Port ${port} is already owned by pid ${pids.join(', ')}. ` +
      `Kill the stale server before running Playwright: lsof -ti:${port} | xargs -r kill -9`
  );
}
