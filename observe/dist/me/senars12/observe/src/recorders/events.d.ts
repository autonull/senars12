export interface EventRecorder {
    start(eventBus: any): void;
    stop(): Promise<void>;
    getEventSeq(): number;
    readEvents(): Promise<{
        events: Array<{
            seq: number;
            ts: number;
            event: any;
        }>;
        eventDigest: string;
    }>;
}
export declare function createEventRecorder(eventsFile: string): EventRecorder;
//# sourceMappingURL=events.d.ts.map