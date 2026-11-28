import type { Manifest, Verdict, CheckResult } from './schema.js';
export interface WriteBundleOptions {
    bundleDir: string;
    manifest: Manifest;
    verdict: Verdict;
    checks: CheckResult[];
    report?: string;
    scenarioResult?: any;
}
export declare function writeBundleFiles(options: WriteBundleOptions): Promise<string>;
export declare function writeAdHocManifest(bundleDir: string, manifest: Manifest): Promise<void>;
//# sourceMappingURL=bundle-writer.d.ts.map