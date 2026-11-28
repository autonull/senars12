import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import type { Manifest, Verdict, CheckResult } from './schema.js';
import { Paths } from './bundle.js';

export interface WriteBundleOptions {
  bundleDir: string;
  manifest: Manifest;
  verdict: Verdict;
  checks: CheckResult[];
  report?: string;
  scenarioResult?: any;
}

export async function writeBundleFiles(options: WriteBundleOptions): Promise<string> {
  const { bundleDir, manifest, verdict, checks, report } = options;
  const reportPath = join(bundleDir, 'report.md');
  const finalReport = report ?? '';

  await Promise.all([
    fs.writeFile(join(bundleDir, 'manifest.json'), JSON.stringify(manifest, null, 2)),
    fs.writeFile(join(bundleDir, 'checks.json'), JSON.stringify(checks, null, 2)),
    fs.writeFile(join(bundleDir, 'verdict.json'), JSON.stringify(verdict, null, 2)),
    fs.writeFile(reportPath, finalReport),
  ]);

  return reportPath;
}

export async function writeAdHocManifest(bundleDir: string, manifest: Manifest): Promise<void> {
  await fs.writeFile(join(bundleDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
}