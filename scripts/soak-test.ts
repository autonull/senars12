#!/usr/bin/env tsx
/**
 * Automated soak test for Senars server.
 * Runs continuous health/ready/metrics checks for a specified duration.
 * Usage: pnpm soak:test [duration-hours]
 */

import { spawn, ChildProcess } from 'node:child_process';

const DEFAULT_DURATION_HOURS = 24;
const CHECK_INTERVAL_MS = 30000; // 30 seconds
const METRICS_INTERVAL_MS = 60000; // 1 minute

interface CheckResult {
  timestamp: number;
  endpoint: string;
  status: number;
  ok: boolean;
  latencyMs: number;
  error?: string;
}

const results: CheckResult[] = [];
let serverProcess: ChildProcess | null = null;
const BASE_URL = process.env.SOAK_BASE_URL ?? 'http://localhost:3000';

async function checkEndpoint(endpoint: string): Promise<CheckResult> {
  const start = Date.now();
  const url = `${BASE_URL}${endpoint}`;
  
  try {
    const response = await fetch(url, { 
      method: 'GET',
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(10000),
    });
    
    const latency = Date.now() - start;
    return {
      timestamp: Date.now(),
      endpoint,
      status: response.status,
      ok: response.ok,
      latencyMs: latency,
    };
  } catch (error) {
    return {
      timestamp: Date.now(),
      endpoint,
      status: 0,
      ok: false,
      latencyMs: Date.now() - start,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

async function runHealthChecks(): Promise<void> {
  const endpoints = ['/health', '/ready', '/v1/metrics/metrics'];
  
  for (const endpoint of endpoints) {
    const result = await checkEndpoint(endpoint);
    results.push(result);
    
    const status = result.ok ? '✅' : '❌';
    const latency = `${result.latencyMs}ms`;
    const error = result.error ? ` - ${result.error}` : '';
    console.log(`[${new Date(result.timestamp).toISOString()}] ${status} ${endpoint} (${result.status}) ${latency}${error}`);
    
    if (!result.ok) {
      console.error(`  ALERT: ${endpoint} returned ${result.status}${error}`);
    }
  }
  
  // Check metrics content
  try {
    const metricsRes = await fetch(`${BASE_URL}/v1/metrics/metrics`);
    const text = await metricsRes.text();
    const lines = text.split('\n').filter(l => l && !l.startsWith('#'));
    console.log(`  Metrics: ${lines.length} metric lines`);
  } catch (e) {
    console.error('  Metrics parse failed:', e);
  }
}

function printSummary(): void {
  const total = results.length;
  const ok = results.filter(r => r.ok).length;
  const failed = total - ok;
  const avgLatency = results.reduce((sum, r) => sum + r.latencyMs, 0) / total;
  
  console.log('\n=== SOAK TEST SUMMARY ===');
  console.log(`Total checks: ${total}`);
  console.log(`Passed: ${ok}`);
  console.log(`Failed: ${failed}`);
  console.log(`Success rate: ${((ok / total) * 100).toFixed(2)}%`);
  console.log(`Avg latency: ${avgLatency.toFixed(0)}ms`);
  
  // Per-endpoint breakdown
  const byEndpoint = new Map<string, { total: number; ok: number; latencies: number[] }>();
  for (const r of results) {
    const e = byEndpoint.get(r.endpoint) ?? { total: 0, ok: 0, latencies: [] };
    e.total++;
    if (r.ok) e.ok++;
    e.latencies.push(r.latencyMs);
    byEndpoint.set(r.endpoint, e);
  }
  
  console.log('\nPer-endpoint:');
  for (const [endpoint, stats] of byEndpoint) {
    const avgLat = stats.latencies.reduce((a, b) => a + b, 0) / stats.latencies.length;
    console.log(`  ${endpoint}: ${stats.ok}/${stats.total} (${((stats.ok/stats.total)*100).toFixed(1)}%) avg ${avgLat.toFixed(0)}ms`);
  }
}

async function startServerIfNeeded(): Promise<void> {
  // Check if server is already running
  try {
    const res = await fetch(`${BASE_URL}/health`, { signal: AbortSignal.timeout(2000) });
    if (res.ok) {
      console.log('Server already running, using existing instance');
      return;
    }
  } catch {
    // Server not running, start it
  }
  
  console.log('Starting server...');
  serverProcess = spawn('node', ['packages/server/dist/index.mjs'], {
    cwd: process.cwd(),
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: '3000' },
  });
  
  serverProcess.stdout?.on('data', (data) => {
    const msg = data.toString().trim();
    if (msg) console.log(`[server] ${msg}`);
  });
  serverProcess.stderr?.on('data', (data) => {
    const msg = data.toString().trim();
    if (msg) console.error(`[server] ${msg}`);
  });
  
  // Wait for server to be ready
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 1000));
    try {
      const res = await fetch(`${BASE_URL}/health`, { signal: AbortSignal.timeout(2000) });
      if (res.ok) {
        console.log('Server started successfully');
        return;
      }
    } catch {
      // Not ready yet
    }
  }
  throw new Error('Server failed to start within 30 seconds');
}

async function main(): Promise<void> {
  const durationHours = parseFloat(process.argv[2] ?? String(DEFAULT_DURATION_HOURS));
  const durationMs = durationHours * 60 * 60 * 1000;
  const endTime = Date.now() + durationMs;
  
  console.log(`=== SOAK TEST STARTED ===`);
  console.log(`Duration: ${durationHours} hours (${durationMs}ms)`);
  console.log(`Target: ${BASE_URL}`);
  console.log(`Check interval: ${CHECK_INTERVAL_MS}ms`);
  console.log(`End time: ${new Date(endTime).toISOString()}`);
  console.log('');
  
  // Handle graceful shutdown
  const shutdown = async () => {
    console.log('\nShutting down...');
    if (serverProcess) {
      serverProcess.kill('SIGTERM');
      await new Promise(r => setTimeout(r, 2000));
      if (!serverProcess.killed) serverProcess.kill('SIGKILL');
    }
    printSummary();
    process.exit(0);
  };
  
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  
  try {
    await startServerIfNeeded();
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
  
  // Initial check
  await runHealthChecks();
  
  // Main loop
  while (Date.now() < endTime) {
    await new Promise(r => setTimeout(r, CHECK_INTERVAL_MS));
    
    if (Date.now() >= endTime) break;
    
    await runHealthChecks();
    
    // Periodic summary
    if (results.length % 20 === 0) {
      printSummary();
    }
  }
  
  printSummary();
  
  if (serverProcess) {
    console.log('Stopping server...');
    serverProcess.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error('Soak test failed:', err);
  process.exit(1);
});