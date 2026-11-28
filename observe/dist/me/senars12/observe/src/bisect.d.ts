export interface BisectResult {
    badCommit: string;
    testedCommits: Array<{
        sha: string;
        eventDigest: string;
        match: boolean;
    }>;
}
export declare function bisect(programId: string, goodSha: string, badSha: string): Promise<BisectResult>;
//# sourceMappingURL=bisect.d.ts.map