export interface ConsoleRecorder {
    start(): Promise<void>;
    stop(): Promise<void>;
    writeCast(time: number, type: 'o' | 'i', data: string): void;
}
export declare function createConsoleRecorder(castFile: string, castStartTime: number): ConsoleRecorder;
export declare function attachConsoleWriter(recorder: ConsoleRecorder, writeFn: (time: number, type: 'o' | 'i', data: string) => void): void;
//# sourceMappingURL=console.d.ts.map