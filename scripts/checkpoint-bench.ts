#!/usr/bin/env tsx
/**
 * Benchmark: Incremental checkpoint vs full snapshot restore latency.
 * Run with: pnpm bench:checkpoint
 */

import { createLogger } from '@senars/util/logger';
import { PerformanceObserver, performance } from 'node:perf_hooks';

const logger = createLogger({ scope: 'bench:checkpoint', format: 'json' });

interface BenchmarkResult {
  name: string;
  iterations: number;
  totalMs: number;
  avgMs: number;
  minMs: number;
  maxMs: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
}

function percentile(arr: number[], p: number): number {
  const sorted = [...arr].sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  const idx = Math.ceil(p / 100 * sorted.length) - 1;
  return sorted[Math.max(0, idx)] ?? 0;
}

async function benchmark<T>(
  name: string,
  fn: () => Promise<T>,
  iterations: number = 100
): Promise<BenchmarkResult> {
  const times: number[] = [];
  
  // Warmup
  for (let i = 0; i < 10; i++) {
    await fn();
  }
  
  // Actual benchmark
  for (let i = 0; i < iterations; i++) {
    const start = performance.now();
    await fn();
    const end = performance.now();
    times.push(end - start);
  }
  
  const totalMs = times.reduce((a, b) => a + b, 0);
  const avgMs = totalMs / iterations;
  const minMs = Math.min(...times);
  const maxMs = Math.max(...times);
  
  return {
    name,
    iterations,
    totalMs,
    avgMs,
    minMs,
    maxMs,
    p50Ms: percentile(times, 50),
    p95Ms: percentile(times, 95),
    p99Ms: percentile(times, 99),
  };
}

function formatResult(r: BenchmarkResult): string {
  return `
${r.name}:
  Iterations: ${r.iterations}
  Total: ${r.totalMs.toFixed(2)}ms
  Avg: ${r.avgMs.toFixed(2)}ms
  Min: ${r.minMs.toFixed(2)}ms
  Max: ${r.maxMs.toFixed(2)}ms
  P50: ${r.p50Ms.toFixed(2)}ms
  P95: ${r.p95Ms.toFixed(2)}ms
  P99: ${r.p99Ms.toFixed(2)}ms`;
}

// Mock state for benchmarking
function generateMockState(size: 'small' | 'medium' | 'large' = 'medium') {
  const sizes = {
    small: { concepts: 100, episodes: 500, skills: 20 },
    medium: { concepts: 1000, episodes: 5000, skills: 200 },
    large: { concepts: 10000, episodes: 50000, skills: 2000 },
  };
  const s = sizes[size];
  
  return {
    version: Date.now(),
    timestamp: Date.now(),
    tenantId: 'bench-tenant',
    sessionId: 'bench-session',
    subsystems: {
      concepts: Array.from({ length: s.concepts }, (_, i) => ({ id: `concept-${i}`, data: `data-${i}` })),
      episodes: Array.from({ length: s.episodes }, (_, i) => ({ id: `episode-${i}`, data: `data-${i}` })),
      skills: Array.from({ length: s.skills }, (_, i) => ({ id: `skill-${i}`, data: `data-${i}` })),
    },
  };
}

async function runBenchmarks(): Promise<void> {
  console.log('=== Checkpoint Benchmark ===\n');
  
  const mockState = generateMockState('medium');
  const incrementalState = {
    ...mockState,
    version: mockState.version + 1,
    subsystems: {
      concepts: mockState.subsystems.concepts.slice(0, 10).map(c => ({ ...c, data: 'updated' })),
      episodes: mockState.subsystems.episodes.slice(0, 50).map(e => ({ ...e, data: 'updated' })),
      skills: [],
    },
  };
  
  // Benchmark full state serialization
  const fullSerialize = await benchmark('Full State Serialize', async () => {
    return JSON.stringify(mockState);
  }, 1000);
  
  // Benchmark incremental state serialization
  const incSerialize = await benchmark('Incremental State Serialize', async () => {
    return JSON.stringify(incrementalState);
  }, 1000);
  
  const fullJson = JSON.stringify(mockState);
  const incJson = JSON.stringify(incrementalState);
  
  // Benchmark full state deserialization
  const fullDeserialize = await benchmark('Full State Deserialize', () => {
    return JSON.parse(fullJson);
  }, 1000);
  
  // Benchmark incremental state deserialization
  const incDeserialize = await benchmark('Incremental State Deserialize', () => {
    return JSON.parse(incJson);
  }, 1000);
  
  // Benchmark merge (base + incremental)
  const base = JSON.parse(fullJson);
  const incremental = JSON.parse(incJson);
  
  const merge = await benchmark('Merge Incremental', () => {
    const merged = { ...base };
    for (const [key, value] of Object.entries(incremental.subsystems)) {
      const k = key as keyof typeof base.subsystems;
      if (Array.isArray(value) && Array.isArray(merged.subsystems[k])) {
        // Simple merge: replace items with matching IDs, add new ones
        const incMap = new Map((value as any[]).map(v => [v.id, v]));
        const mergedArr = (merged.subsystems[k] as any[]).map(item => 
          incMap.has(item.id) ? incMap.get(item.id)! : item
        );
        // Add new items not in base
        for (const item of value as any[]) {
          if (!mergedArr.find(m => m.id === item.id)) {
            mergedArr.push(item);
          }
        }
        merged.subsystems[k] = mergedArr;
      }
    }
    merged.version = incremental.version;
    merged.timestamp = incremental.timestamp;
    return merged;
  }, 1000);
  
  // Output results
  console.log(formatResult(fullSerialize));
  console.log(formatResult(incSerialize));
  console.log(formatResult(fullDeserialize));
  console.log(formatResult(incDeserialize));
  console.log(formatResult(merge));
  
  // Summary
  console.log('\n=== SUMMARY ===');
  console.log(`Full serialize: ${fullSerialize.avgMs.toFixed(2)}ms avg`);
  console.log(`Incremental serialize: ${incSerialize.avgMs.toFixed(2)}ms avg (${((incSerialize.avgMs / fullSerialize.avgMs) * 100).toFixed(1)}% of full)`);
  console.log(`Full deserialize: ${fullDeserialize.avgMs.toFixed(2)}ms avg`);
  console.log(`Incremental deserialize: ${incDeserialize.avgMs.toFixed(2)}ms avg (${((incDeserialize.avgMs / fullDeserialize.avgMs) * 100).toFixed(1)}% of full)`);
  console.log(`Merge: ${merge.avgMs.toFixed(2)}ms avg`);
  console.log(`\nTotal incremental cycle (serialize + deserialize + merge): ${(incSerialize.avgMs + incDeserialize.avgMs + merge.avgMs).toFixed(2)}ms`);
  console.log(`Total full cycle (serialize + deserialize): ${(fullSerialize.avgMs + fullDeserialize.avgMs).toFixed(2)}ms`);
  console.log(`Speedup: ${((fullSerialize.avgMs + fullDeserialize.avgMs) / (incSerialize.avgMs + incDeserialize.avgMs + merge.avgMs)).toFixed(2)}x`);
}

runBenchmarks().catch((err) => {
  console.error('Benchmark failed:', err);
  process.exit(1);
});