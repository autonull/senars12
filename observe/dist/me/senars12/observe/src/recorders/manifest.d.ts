import type { Manifest, Mark } from '../schema.js';
export interface ManifestBuilderOptions {
    bundleDir: string;
    lane: 'hermetic' | 'live';
    castFile: string;
    videoPath: string;
    tracePath: string;
}
export declare function buildManifest(options: ManifestBuilderOptions, marks: Mark[], frameHashes: FrameHash[], eventDigest: string, eventSeq: number, runId: string): Promise<Manifest>;
export interface FrameHash {
    hash: string;
    timestamp: number;
    markId: string;
}
//# sourceMappingURL=manifest.d.ts.map