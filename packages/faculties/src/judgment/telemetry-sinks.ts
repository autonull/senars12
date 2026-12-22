/**
 * Judgment Telemetry Sinks — Console, File and Memory event sinks.
 */

import { promises as fs } from 'fs';
import { join } from 'path';
import { createLogger } from '@senars/util/logger';
import type { AnyTelemetryEvent, TelemetryEventType } from './telemetry-events';

const logger = createLogger({ scope: 'faculties:judgment:telemetry' });

/** Telemetry sink interface. */
export interface TelemetrySink {
  /** Write an event. */
  write(event: AnyTelemetryEvent): Promise<void>;
  /** Flush pending events. */
  flush(): Promise<void>;
  /** Close the sink. */
  close(): Promise<void>;
}

/** Console telemetry sink. */
export class ConsoleTelemetrySink implements TelemetrySink {
  private buffer: AnyTelemetryEvent[] = [];
  private flushInterval: ReturnType<typeof setInterval> | null = null;

  constructor(private flushMs = 1000) {
    this.flushInterval = setInterval(() => {
      // Tick flushes are unattended: catch here or a rejection (unwritable
      // dir, unserializable event) escapes as an unhandled rejection and
      // crashes the host. Direct flush()/close() still propagate (S77 audit).
      this.flush().catch((error) =>
        logger.error('telemetry flush failed', error instanceof Error ? error : undefined)
      );
    }, flushMs);
  }

  async write(event: AnyTelemetryEvent): Promise<void> {
    this.buffer.push(event);
  }

  async flush(): Promise<void> {
    if (this.buffer.length === 0) return;
    const events = this.buffer.splice(0);
    for (const event of events) {
      console.log(JSON.stringify(event));
    }
  }

  async close(): Promise<void> {
    if (this.flushInterval) {
      clearInterval(this.flushInterval);
      this.flushInterval = null;
    }
    await this.flush();
  }
}

/** File telemetry sink. */
export class FileTelemetrySink implements TelemetrySink {
  private buffer: AnyTelemetryEvent[] = [];
  private flushInterval: ReturnType<typeof setInterval> | null = null;
  private fileHandle: any = null;
  private currentDate = '';

  constructor(
    private dir: string,
    private flushMs = 5000,
    private maxFileSize = 100 * 1024 * 1024 // 100MB
  ) {
    this.flushInterval = setInterval(() => {
      // Tick flushes are unattended: catch here or a rejection (unwritable
      // dir, unserializable event) escapes as an unhandled rejection and
      // crashes the host. Direct flush()/close() still propagate (S77 audit).
      this.flush().catch((error) =>
        logger.error('telemetry flush failed', error instanceof Error ? error : undefined)
      );
    }, flushMs);
  }

  private async ensureFile(): Promise<void> {
    const date = new Date().toISOString().split('T')[0]!;

    if (date !== this.currentDate || !this.fileHandle) {
      if (this.fileHandle) {
        await this.fileHandle.close();
      }
      await fs.mkdir(this.dir, { recursive: true });
      const path = join(this.dir, `telemetry-${date}.jsonl`);
      this.fileHandle = await fs.open(path, 'a');
      this.currentDate = date;
    }
  }

  async write(event: AnyTelemetryEvent): Promise<void> {
    this.buffer.push(event);
  }

  async flush(): Promise<void> {
    if (this.buffer.length === 0) return;

    await this.ensureFile();

    const events = this.buffer.splice(0);
    const lines = events.map((e) => JSON.stringify(e)).join('\n') + '\n';
    await this.fileHandle.write(lines);
  }

  async close(): Promise<void> {
    if (this.flushInterval) {
      clearInterval(this.flushInterval);
      this.flushInterval = null;
    }
    await this.flush();
    if (this.fileHandle) {
      await this.fileHandle.close();
      this.fileHandle = null;
    }
  }
}

/** In-memory telemetry sink (for testing). */
export class MemoryTelemetrySink implements TelemetrySink {
  private events: AnyTelemetryEvent[] = [];
  private maxEvents: number;

  constructor(maxEvents = 10000) {
    this.maxEvents = maxEvents;
  }

  async write(event: AnyTelemetryEvent): Promise<void> {
    this.events.push(event);
    if (this.events.length > this.maxEvents) {
      this.events.shift();
    }
  }

  async flush(): Promise<void> {
    // No-op for memory sink
  }

  async close(): Promise<void> {
    // No-op
  }

  /** Get all events. */
  getEvents(): AnyTelemetryEvent[] {
    return [...this.events];
  }

  /** Get events by type. */
  getEventsByType(type: TelemetryEventType): AnyTelemetryEvent[] {
    return this.events.filter((e) => e.type === type);
  }

  /** Clear events. */
  clear(): void {
    this.events = [];
  }
}

