/**
 * MetacognitiveMonitor - Monitoring service for cognitive operations
 *
 * Migrated from: nar/src/self/MetacognitiveMonitor.ts
 */

import { periodic } from '@senars/util/async';
import { pushCapped, takeLast } from '@senars/util/collections';
import { DisposalRegistry } from '@senars/util/disposal';
import { createLogger } from '@senars/util/logger';
import { mean, perSecond, softFalloff, stdDev } from '@senars/util/numeric';
import type { SelfHost } from '@senars/self/host';
import type { ReasoningStep } from '../types';

const logger = createLogger({ scope: 'MetacognitiveMonitor' });

/** Rolling window of per-metric values kept for stability/trend analysis. */
const MONITOR_HISTORY = 50;

interface PerformanceData {
  throughput?: number;
  avgProcessingTime?: number;
  memoryUsage?: number;
  cpuThrottleCount?: number;
  timestamp: number;
}

interface PerformanceMonitor {
  currentValue: number;
  trend: number;
  stability: number;
  history: Array<{ value: number; timestamp: number }>;
  alerts: unknown[];
}

interface PerformanceIssue {
  type: string;
  severity: string;
  value: number;
  threshold: number;
}

export interface MetacognitiveMonitorConfig {
  maxTraceSize?: number;
  maxPerformanceHistory?: number;
  minThroughput?: number;
  maxAvgProcessingTime?: number;
  maxMemoryUsage?: number;
}

/** Shared bounds for the reasoning trace and the performance-history ring. */
export const MONITOR_DEFAULTS = {
  maxTraceSize: 1000,
  maxPerformanceHistory: 100,
} as const;

export class MetacognitiveMonitor {
  private nar: SelfHost | null;
  /** The interval disposer and every subscribed listener, undone by one call. */
  private readonly disposal = new DisposalRegistry();
  private config: Required<MetacognitiveMonitorConfig>;
  private reasoningTrace: ReasoningStep[];
  private performanceHistory: PerformanceData[];
  private performanceMonitors: Map<string, PerformanceMonitor>;

  constructor(nar: SelfHost | null, config: MetacognitiveMonitorConfig = {}) {
    this.nar = nar;
    this.config = {
      ...MONITOR_DEFAULTS,
      ...config,
      minThroughput: config.minThroughput ?? 0.1,
      maxAvgProcessingTime: config.maxAvgProcessingTime ?? 1000,
      maxMemoryUsage: config.maxMemoryUsage ?? 100000000,
    };
    this.reasoningTrace = [];
    this.performanceHistory = [];
    this.performanceMonitors = new Map();
    this.setupMonitoring();
  }

  recordReasoningStep(stepData: unknown): void {
    this.#trace({
      timestamp: Date.now(),
      stepData: stepData as ReasoningStep['stepData'],
      context: this.getCurrentContext(),
    });
  }

  recordError(errorData: unknown): void {
    this.#trace({
      timestamp: Date.now(),
      stepData: { type: 'error', errorData } as ReasoningStep['stepData'],
      context: this.getCurrentContext(),
    });
  }

  /** Bounded trace append — drop-oldest, so error floods cannot grow the buffer. */
  #trace(step: ReasoningStep): void {
    pushCapped(this.reasoningTrace, step, this.config.maxTraceSize);
  }

  analyzePerformance(metrics: Partial<PerformanceData>): PerformanceIssue[] {
    const performanceRecord: PerformanceData = {
      ...metrics,
      timestamp: Date.now(),
    };

    pushCapped(this.performanceHistory, performanceRecord, this.config.maxPerformanceHistory);

    const issues = this.detectPerformanceIssues(performanceRecord);
    this.updatePerformanceMonitors(performanceRecord);

    return issues;
  }

  detectPerformanceIssues(currentMetrics: Partial<PerformanceData>): PerformanceIssue[] {
    const issues: PerformanceIssue[] = [];

    if (
      currentMetrics.throughput != null &&
      currentMetrics.throughput < this.config.minThroughput
    ) {
      issues.push({
        type: 'low_throughput',
        severity: 'medium',
        value: currentMetrics.throughput,
        threshold: this.config.minThroughput,
      });
    }

    if (
      currentMetrics.avgProcessingTime != null &&
      currentMetrics.avgProcessingTime > this.config.maxAvgProcessingTime
    ) {
      issues.push({
        type: 'high_processing_time',
        severity: 'high',
        value: currentMetrics.avgProcessingTime,
        threshold: this.config.maxAvgProcessingTime,
      });
    }

    if (
      currentMetrics.memoryUsage != null &&
      currentMetrics.memoryUsage > this.config.maxMemoryUsage
    ) {
      issues.push({
        type: 'memory_pressure',
        severity: 'high',
        value: currentMetrics.memoryUsage,
        threshold: this.config.maxMemoryUsage,
      });
    }

    return issues;
  }

  getPerformanceTrend(): string {
    if (this.performanceHistory.length < 2) {
      return 'insufficient_data';
    }

    const recent = takeLast(this.performanceHistory, 10);
    const avgThroughput = mean(recent, (m: (typeof recent)[number]) => m.throughput || 0);

    const earlier = this.performanceHistory.slice(
      Math.max(0, this.performanceHistory.length - 20),
      -10
    );
    if (earlier.length === 0) {
      return avgThroughput > 0 ? 'improving' : 'declining';
    }

    const avgEarlierThroughput = mean(earlier, (m) => m.throughput || 0);
    return avgThroughput > avgEarlierThroughput
      ? 'improving'
      : avgThroughput < avgEarlierThroughput
        ? 'declining'
        : 'stable';
  }

  getMonitorState(): {
    reasoningSteps: number;
    performance: string;
    lastUpdate: number;
    monitorsActive: number;
    reasoningTrace: ReasoningStep[];
  } {
    return {
      reasoningSteps: this.reasoningTrace.length,
      performance: this.getPerformanceTrend(),
      lastUpdate: Date.now(),
      monitorsActive: this.performanceMonitors.size,
      reasoningTrace: this.reasoningTrace,
    };
  }

  getReasoningTrace(): ReasoningStep[] {
    return [...this.reasoningTrace];
  }

  shutdown(): void {
    this.reasoningTrace = [];
    this.performanceHistory = [];
    this.performanceMonitors.clear();
    // Disposal failures settle here, logged — never floated: disposeAll
    // surfaces its first failure by design, so a voided async rejection
    // crashed the host as unhandled and a sync teardown throw escaped
    // shutdown() into the caller's own teardown (S82 audit).
    try {
      void this.disposal.disposeAll().catch((error) =>
        logger.error('monitor disposal failed', error instanceof Error ? error : undefined)
      );
    } catch (error) {
      logger.error('monitor disposal failed', error instanceof Error ? error : undefined);
    }
  }

  private setupMonitoring(): void {
    if (!this.nar?.eventBus) return;

    const eventBus = this.nar.eventBus;

    const subscribe = (event: string, handler: (...args: unknown[]) => void): void => {
      eventBus.on(event, handler);
      this.disposal.add(() => eventBus.off(event, handler));
    };

    subscribe('task:processed', (task: unknown) => {
      this.recordReasoningStep({
        type: 'task_processed',
        task,
        timestamp: Date.now(),
      });
    });

    subscribe('task:derived', (task: unknown) => {
      this.recordReasoningStep({
        type: 'task_derived',
        task,
        timestamp: Date.now(),
      });
    });

    subscribe('rule:fired', (data: unknown) => {
      const eventData = data as { ruleId?: string; result?: unknown };
      this.recordReasoningStep({
        type: 'rule_fired',
        ruleId: eventData.ruleId,
        result: eventData.result,
        timestamp: Date.now(),
      });
    });

    subscribe('error', (error: unknown) => {
      this.recordError({
        type: 'error',
        error,
        timestamp: Date.now(),
      });
    });

    let lastThroughput = 0;
    let lastThroughputTime = Date.now();
    let processedCount = 0;

    subscribe('task:processed', () => {
      processedCount++;
      const now = Date.now();
      if (now - lastThroughputTime > 1000) {
        lastThroughput = perSecond(processedCount, now - lastThroughputTime);
        processedCount = 0;
        lastThroughputTime = now;
      }
    });

    this.disposal.add(
      periodic(() => {
        const memoryUsage = process.memoryUsage ? process.memoryUsage().heapUsed : 0;
        this.analyzePerformance({
          throughput: lastThroughput,
          memoryUsage,
          timestamp: Date.now(),
        });
      }, 5000)
    );
  }

  private updatePerformanceMonitors(metrics: Partial<PerformanceData>): void {
    const metricNames = [
      'throughput',
      'avgProcessingTime',
      'memoryUsage',
      'cpuThrottleCount',
    ] as const;

    for (const metricName of metricNames) {
      const value = metrics[metricName];
      if (value !== undefined) {
        const currentMonitor = this.performanceMonitors.get(metricName) || {
          currentValue: 0,
          trend: 0,
          stability: 0,
          history: [] as Array<{ value: number; timestamp: number }>,
          alerts: [] as unknown[],
        };

        pushCapped(currentMonitor.history, { value, timestamp: Date.now() }, MONITOR_HISTORY);

        if (currentMonitor.history.length >= 2) {
          const recent = currentMonitor.history.at(-1)?.value;
          const previous = currentMonitor.history.at(-2)?.value;
          if (recent !== undefined && previous !== undefined)
            currentMonitor.trend = recent - previous;
        }

        if (currentMonitor.history.length > 1) {
          const values = currentMonitor.history.map((h) => h.value);
          currentMonitor.stability = softFalloff(stdDev(values));
        }

        currentMonitor.currentValue = value;
        this.performanceMonitors.set(metricName, currentMonitor);
      }
    }
  }

  private getCurrentContext(): ReasoningStep['context'] {
    return {
      memorySize: this.nar?.memory?.size ?? 0,
      timestamp: Date.now(),
    };
  }
}
