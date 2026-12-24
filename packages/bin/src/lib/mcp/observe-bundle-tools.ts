import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { createMCPResponse, ANNOTATIONS } from './core';
import type { ObserveToolsOptions } from './observe-tools-common';
import { serveBundleDirectory } from './observe-serve';

export function registerObserveBundleTools(server: McpServer, options: ObserveToolsOptions): void {
  const { deps } = options;

  server.registerTool(
    'observe_replay',
    {
      title: 'Observe Replay',
      description: 'Replay a console cast or serve video',
      inputSchema: {
        runId: z.string().describe('Run ID to replay'),
        speed: z.string().optional().describe('Replay speed (1x, 2x, 4x)'),
        serve: z.boolean().optional().describe('Serve as HTTP server'),
        port: z.number().optional().describe('Port for server (default: 8080)'),
      },
      outputSchema: {
        message: z.string(),
      },
      annotations: ANNOTATIONS.run,
    },
    async ({ runId, speed, serve, port }) => {
      try {
        const { findBundle } = await import('@senars/observe/bundle.js');
        const { join } = await import('node:path');
        const bundleDir = findBundle(runId);
        if (!bundleDir) throw new Error(`Bundle not found: ${runId}`);

        if (serve) {
          const servePort = port ?? 8080;
          await serveBundleDirectory(bundleDir, servePort);
          return createMCPResponse(
            `Serving ${runId} at http://localhost:${servePort} (UI video, console cast, report)`,
            { message: `http://localhost:${servePort}` }
          );
        } else {
          const { replayCast } = await import('@senars/observe/replay.js');
          await replayCast(join(bundleDir, 'console.cast'), speed ?? '1x');
          return createMCPResponse(`Replayed ${runId} cast at ${speed ?? '1x'} speed`, {
            message: 'Replay complete',
          });
        }
      } catch (error) {
        return createMCPResponse(
          `Replay failed: ${error instanceof Error ? error.message : String(error)}`,
          {
            message: String(error),
          }
        );
      }
    }
  );

  server.registerTool(
    'observe_run_batch',
    {
      title: 'Observe Run Batch',
      description: 'Run multiple observe programs in batch and return aggregated results',
      inputSchema: {
        programs: z
          .array(z.string())
          .describe('Array of program IDs (e.g., ["contradictory_sensors", "temporal_reasoning"])'),
        live: z.boolean().optional().describe('Use live lane (non-deterministic)'),
        surfaces: z
          .array(z.enum(['console', 'ui']))
          .optional()
          .describe('Surfaces to record'),
      },
      outputSchema: {
        total: z.number(),
        passed: z.number(),
        warned: z.number(),
        failed: z.number(),
        uncertain: z.number(),
        totalFindings: z.number(),
        totalDurationMs: z.number(),
        results: z.array(
          z.object({
            runId: z.string(),
            program: z.string(),
            verdict: z.string(),
            findings: z.number(),
            bundleDir: z.string(),
          })
        ),
      },
      annotations: ANNOTATIONS.run,
    },
    async ({ programs, live, surfaces }) => {
      try {
        const { getObserveProgram, listObservePrograms } = await import(
          '@senars/observe/programs.js'
        );
        const { observeRunBatch } = await import('@senars/observe/run');

        const allPrograms = await listObservePrograms();
        const programMap = new Map(allPrograms.map((p) => [p.name, p]));

        const observePrograms = programs.flatMap((name) => {
          const base = programMap.get(name) ?? allPrograms[0];
          if (!base) return [];
          const p = {
            ...base,
            observe: { ...base.observe, lane: (live ? 'live' : 'hermetic') as 'live' | 'hermetic' },
          };
          if (surfaces) p.observe.surfaces = surfaces;
          return [p];
        });

        const result = await observeRunBatch({ programs: observePrograms, deps, runReview: true });

        return createMCPResponse(
          `Batch run completed: ${result.summary.passed}/${result.summary.total} passed`,
          {
            total: result.summary.total,
            passed: result.summary.passed,
            warned: result.summary.warned,
            failed: result.summary.failed,
            uncertain: result.summary.uncertain,
            totalFindings: result.summary.totalFindings,
            totalDurationMs: result.summary.totalDurationMs,
            results: result.results.map((r) => ({
              runId: r.runId,
              program: r.manifest.program?.name ?? 'unknown',
              verdict: r.verdict.overall,
              findings: r.verdict.findings.length,
              bundleDir: r.bundleDir,
            })),
          }
        );
      } catch (error) {
        return createMCPResponse(
          `Batch run failed: ${error instanceof Error ? error.message : String(error)}`,
          {
            total: 0,
            passed: 0,
            warned: 0,
            failed: 0,
            uncertain: 0,
            totalFindings: 0,
            totalDurationMs: 0,
            results: [],
          }
        );
      }
    }
  );

  server.registerTool(
    'observe_list_programs',
    {
      title: 'Observe List Programs',
      description: 'List all available observe programs with their configurations',
      inputSchema: {},
      outputSchema: {
        programs: z.array(
          z.object({
            name: z.string(),
            description: z.string(),
            durationSteps: z.number(),
            successCriteria: z.record(z.string(), z.unknown()),
            keyframeMarks: z.array(z.string()),
            surfaces: z.array(z.string()),
            maxFrames: z.number(),
            lane: z.string(),
          })
        ),
      },
      annotations: ANNOTATIONS.read,
    },
    async () => {
      try {
        const { listObservePrograms } = await import('@senars/observe/programs.js');
        const programs = await listObservePrograms();

        return createMCPResponse(`Found ${programs.length} observe programs`, {
          programs: programs.map((p) => ({
            name: p.name,
            description: p.description,
            durationSteps: p.duration_steps,
            successCriteria: p.success_criteria,
            keyframeMarks: p.observe.keyframeMarks,
            surfaces: p.observe.surfaces,
            maxFrames: p.observe.maxFrames,
            lane: p.observe.lane,
          })),
        });
      } catch (error) {
        return createMCPResponse(
          `Failed to list programs: ${error instanceof Error ? error.message : String(error)}`,
          {
            programs: [],
          }
        );
      }
    }
  );

  server.registerTool(
    'observe_promote_batch',
    {
      title: 'Observe Promote Batch',
      description: 'Promote multiple runs to regression fixtures',
      inputSchema: {
        runIds: z.array(z.string()).describe('Array of run IDs to promote'),
      },
      outputSchema: {
        total: z.number(),
        succeeded: z.number(),
        failed: z.number(),
        totalHardeningSuggestions: z.number(),
        results: z.array(
          z.object({
            runId: z.string(),
            profileName: z.string(),
            fixturePath: z.string(),
            hasHardeningSuggestion: z.boolean(),
          })
        ),
      },
      annotations: ANNOTATIONS.write,
    },
    async ({ runIds }) => {
      try {
        const { promoteRunBatch } = await import('@senars/observe/promote');

        const result = await promoteRunBatch({ runIds });

        return createMCPResponse(
          `Batch promote completed: ${result.summary.succeeded}/${result.summary.total} succeeded`,
          {
            total: result.summary.total,
            succeeded: result.summary.succeeded,
            failed: result.summary.failed,
            totalHardeningSuggestions: result.summary.totalClearedSignatures,
            results: result.results.map((r, i) => ({
              runId: runIds[i],
              profileName: r.profileName,
              fixturePath: r.fixturePath,
              hasHardeningSuggestion: !!r.hardeningSuggestion,
            })),
          }
        );
      } catch (error) {
        return createMCPResponse(
          `Batch promote failed: ${error instanceof Error ? error.message : String(error)}`,
          {
            total: 0,
            succeeded: 0,
            failed: 0,
            totalHardeningSuggestions: 0,
            results: [],
          }
        );
      }
    }
  );}

