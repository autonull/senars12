import type { Mark } from '../schema.js';
export interface MarkRecorder {
    start(eventBus: any, keyframeMarks: string[], onKeyframeMark: (markId: string) => void): void;
    stop(): Promise<void>;
    readMarks(): Promise<Mark[]>;
    getMarks(): Mark[];
}
export declare function createMarkRecorder(marksFile: string, castStartTime: number, videoStartTime: number): MarkRecorder;
//# sourceMappingURL=marks.d.ts.map