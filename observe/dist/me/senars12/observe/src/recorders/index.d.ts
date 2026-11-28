import { EventBus } from '@senars/events/event-bus';
import type { Manifest } from '../schema.js';
export interface RecorderOptions {
    bundleDir: string;
    surfaces: ('console' | 'ui')[];
    keyframeMarks: string[];
    maxFrames: number;
    lane: 'hermetic' | 'live';
    eventBus: EventBus;
    uiUrl?: string;
}
export declare class Recorder {
    #private;
    constructor(options: RecorderOptions);
    start(): Promise<void>;
    stop(): Promise<{
        manifest: Manifest;
        eventDigest: string;
    }>;
    getEventSeq(): number;
}
export declare function createRecorder(options: RecorderOptions): Promise<Recorder>;
//# sourceMappingURL=index.d.ts.map