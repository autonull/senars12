export interface UIRecorder {
    start(bundleDir: string, uiUrl?: string): Promise<void>;
    stop(): Promise<void>;
    captureKeyframe(markId: string): Promise<void>;
    getVideoPath(): string;
    getTracePath(): string;
    getPage(): any;
}
export declare function createUIRecorder(bundleDir: string, maxFrames: number, keyframeMarks: string[], onCaptureKeyframe: (markId: string) => Promise<void>): UIRecorder;
//# sourceMappingURL=ui.d.ts.map