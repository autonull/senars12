export interface FrameHash {
    hash: string;
    timestamp: number;
    markId: string;
}
export interface FrameRecorder {
    capture(markId: string, page: any): Promise<void>;
    getFrames(): FrameHash[];
}
export declare function createFrameRecorder(framesDir: string, maxFrames: number): FrameRecorder;
//# sourceMappingURL=frames.d.ts.map