/**
 * Observe MCP Tools — Self-Observation & Repair Loop
 * Extracted from tools.ts to reduce file size
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Server } from 'node:http';
import { z } from 'zod';
import { positiveInt } from '@senars/config';
import { createLogger } from '@senars/util/logger';
import { createMCPResponse, ANNOTATIONS } from './core';
import { join } from 'node:path';

const logger = createLogger({ scope: 'bin:mcp:tools' });

export interface ObserveToolsOptions {
  deps: import('@senars/tools/adapters/scenario-execute').ScenarioRunnerDeps;
}

/**
 * Answer a failed bundle-serve request instead of floating the rejection:
 * an async `createServer` handler's throw escapes the HTTP server entirely
 * (unhandled rejection + a response that never ends) (S81 audit).
 */
const failServeRequest = (res: import('node:http').ServerResponse, error: unknown): void => {
  logger.error('bundle serve handler failed', error instanceof Error ? error : undefined);
  if (res.headersSent) {
    res.end();
    return;
  }
  res.writeHead(500).end('Internal Server Error');
};

/** Serve a recorded observe bundle directory over HTTP (the `observe_replay` serve mode). */
export const serveBundleDirectory = async (bundleDir: string, port: number): Promise<Server> => {
  const { createServer } = await import('node:http');
  const { createReadStream, statSync } = await import('node:fs');
  const { join, extname } = await import('node:path');

  const mimeTypes: Record<string, string> = {
    '.webm': 'video/webm',
    '.cast': 'application/octet-stream',
    '.json': 'application/json',
    '.md': 'text/markdown',
    '.jpg': 'image/jpeg',
    '.jsonl': 'application/json',
  };

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', `http://localhost:${port}`);
      let filePath = join(bundleDir, url.pathname.slice(1));
      if (!filePath.startsWith(bundleDir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      try {
        const stat = statSync(filePath);
        if (stat.isDirectory()) filePath = join(filePath, 'index.html');
      } catch {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = extname(filePath);
      const contentType = mimeTypes[ext] || 'application/octet-stream';
      const stream = createReadStream(filePath);
      let opened = false;
      stream.once('error', (error) => {
        if (opened) {
          logger.error('bundle serve stream failed', error);
          res.destroy(error);
          return;
        }
        failServeRequest(res, error);
      });
      stream.once('open', () => {
        opened = true;
        res.writeHead(200, { 'Content-Type': contentType });
        stream.pipe(res);
      });
    } catch (error) {
      failServeRequest(res, error);
    }
  });

  await new Promise<void>((resolve, reject) => {
    const onError = (error: Error): void => reject(error);
    server.once('error', onError);
    server.listen(port, () => {
      server.off('error', onError);
      resolve();
    });
  });
  server.on('error', (error) =>
    logger.error('bundle serve server error', error instanceof Error ? error : undefined)
  );
  return server;
};

export function registerObserveTools(server: McpServer, options: ObserveToolsOptions): void {
  const { deps } = options;

  server.registerTool(
    'observe_run',
    {
      title: 'Observe Run',
      description: 'Run an observe program and return the run bundle',
      inputSchema: {
        program: z.string().describe('Program ID (e.g., contradictory_sensors)'),
        live: z.boolean().optional().describe('Use live lane (non-deterministic)'),
      },
      outputSchema: {
        runId: z.string(),
        verdict: z.string(),
        findings: z.number(),
        bundleDir: z.string(),
        taskPath: z.string().optional(),
      },
      annotations: ANNOTATIONS.run,
    },
    async ({ program, live }) => {
      try {
        const { getObserveProgram } = await import('@senars/observe/programs.js');
        const { observeRun } = await import('@senars/observe/run');

        const observeProgram = await getObserveProgram(program as any, `mcp-${Date.now()}`);
        observeProgram.observe.lane = live ? 'live' : 'hermetic';

        const result = await observeRun({ program: observeProgram, deps, runReview: true });

        return createMCPResponse(
          `Run ${result.runId} completed: ${result.verdict.overall} (${result.verdict.findings.length} findings)`,
          {
            runId: result.runId,
            verdict: result.verdict.overall,
            findings: result.verdict.findings.length,
            bundleDir: result.bundleDir,
            taskPath: result.taskPath,
          }
        );
      } catch (error) {
        return createMCPResponse(
          `Observe run failed: ${error instanceof Error ? error.message : String(error)}`,
          {
            runId: '',
            verdict: 'error',
            findings: 0,
            bundleDir: '',
          }
        );
      }
    }
  );

  server.registerTool(
    'observe_task',
    {
      title: 'Observe Task',
      description: 'Get the repair task for a run bundle',
      inputSchema: {
        runId: z.string().describe('Run ID to get task for'),
      },
      outputSchema: {
        taskId: z.string().optional(),
        taskPath: z.string().optional(),
        findings: z.number(),
        signatures: z.array(z.string()),
      },
      annotations: ANNOTATIONS.read,
    },
    async ({ runId }) => {
      try {
        const { promises: fs } = await import('node:fs');
        const { join } = await import('node:path');

        const bundleDir = join(process.cwd(), '.cache', 'observations', runId);
        const taskPath = join(bundleDir, 'repair-task.json');

        const taskContent = await fs.readFile(taskPath, 'utf-8');
        const task = JSON.parse(taskContent);

        return createMCPResponse(
          `Task ${task.taskId} for run ${runId}: ${task.acceptance.resolve.length} signatures to resolve`,
          {
            taskId: task.taskId,
            taskPath,
            findings: task.findings.length,
            signatures: task.acceptance.resolve,
          }
        );
      } catch (error) {
        return createMCPResponse(
          `No task found for run ${runId}: ${error instanceof Error ? error.message : String(error)}`,
          {
            taskId: undefined,
            taskPath: undefined,
            findings: 0,
            signatures: [],
          }
        );
      }
    }
  );

  server.registerTool(
    'observe_verify',
    {
      title: 'Observe Verify',
      description: 'Verify a repair task in a shadow worktree',
      inputSchema: {
        taskPath: z.string().describe('Path to repair-task.json'),
        worktreePath: z.string().describe('Path to shadow worktree'),
      },
      outputSchema: {
        accepted: z.boolean(),
        runId: z.string(),
        criteria: z.object({
          resolve: z.record(z.string(), z.boolean()),
          noNewFindings: z.boolean(),
          checksPass: z.boolean(),
          durationOk: z.boolean(),
        }),
        details: z.array(z.string()),
      },
      annotations: ANNOTATIONS.run,
    },
    async ({ taskPath, worktreePath }) => {
      try {
        const { verifyTask } = await import('@senars/observe/verify.js');

        const result = await verifyTask(taskPath, worktreePath);

        return createMCPResponse(
          `Verification ${result.accepted ? 'ACCEPTED' : 'REJECTED'}: ${result.runId}`,
          {
            accepted: result.accepted,
            runId: result.runId,
            criteria: result.criteria,
            details: result.details,
          }
        );
      } catch (error) {
        return createMCPResponse(
          `Verification failed: ${error instanceof Error ? error.message : String(error)}`,
          {
            accepted: false,
            runId: '',
            criteria: { resolve: {}, noNewFindings: false, checksPass: false, durationOk: false },
            details: [String(error)],
          }
        );
      }
    }
  );

  server.registerTool(
    'observe_diff',
    {
      title: 'Observe Diff',
      description: 'Compare two observation runs',
      inputSchema: {
        runA: z.string().describe('First run ID'),
        runB: z.string().describe('Second run ID'),
      },
      outputSchema: {
        eventDigestMatch: z.boolean(),
        firstDivergentMark: z.string().optional(),
        verdictDelta: z.object({
          overallA: z.string(),
          overallB: z.string(),
          findingsAdded: z.number(),
          findingsRemoved: z.number(),
          findingsChanged: z.number(),
        }),
        frameHashDeltas: z.number(),
        gateSnapshotDeltas: z.number(),
      },
      annotations: ANNOTATIONS.read,
    },
    async ({ runA, runB }) => {
      try {
        const { diffRuns } = await import('@senars/observe/diff.js');
        const diff = await diffRuns(runA, runB);

        return createMCPResponse(
          `Diff ${runA} vs ${runB}: eventDigestMatch=${diff.eventDigestMatch}, verdict ${diff.verdictDelta.overallA}->${diff.verdictDelta.overallB}`,
          {
            eventDigestMatch: diff.eventDigestMatch,
            firstDivergentMark: diff.firstDivergentMark,
            verdictDelta: {
              overallA: diff.verdictDelta.overallA,
              overallB: diff.verdictDelta.overallB,
              findingsAdded: diff.verdictDelta.findingsAdded.length,
              findingsRemoved: diff.verdictDelta.findingsRemoved.length,
              findingsChanged: diff.verdictDelta.findingsChanged.length,
            },
            frameHashDeltas: diff.frameHashDeltas.length,
            gateSnapshotDeltas: diff.gateSnapshotDeltas,
          }
        );
      } catch (error) {
        return createMCPResponse(
          `Diff failed: ${error instanceof Error ? error.message : String(error)}`,
          {
            eventDigestMatch: false,
            verdictDelta: {
              overallA: '',
              overallB: '',
              findingsAdded: 0,
              findingsRemoved: 0,
              findingsChanged: 0,
            },
            frameHashDeltas: 0,
            gateSnapshotDeltas: -1,
          }
        );
      }
    }
  );

  server.registerTool(
    'observe_promote',
    {
      title: 'Observe Promote',
      description: 'Promote a verified fix to a regression fixture',
      inputSchema: {
        runId: z.string().describe('Verified run ID to promote'),
      },
      outputSchema: {
        fixturePath: z.string(),
        profileName: z.string(),
        hardeningSuggestion: z.string().optional(),
      },
      annotations: ANNOTATIONS.write,
    },
    async ({ runId }) => {
      try {
        const { promoteRun } = await import('@senars/observe/promote');
        const result = await promoteRun(runId);

        return createMCPResponse(`Promoted ${runId} to fixture: ${result.profileName}`, {
          fixturePath: result.fixturePath,
          profileName: result.profileName,
          hardeningSuggestion: result.hardeningSuggestion,
        });
      } catch (error) {
        return createMCPResponse(
          `Promote failed: ${error instanceof Error ? error.message : String(error)}`,
          {
            fixturePath: '',
            profileName: '',
          }
        );
      }
    }
  );

  server.registerTool(
    'observe_drift',
    {
      title: 'Observe Drift',
      description: 'Check for drift against baseline',
      inputSchema: {
        runId: z.string().describe('Run ID to check for drift'),
      },
      outputSchema: {
        passed: z.boolean(),
        baselineRunId: z.string(),
        currentRunId: z.string(),
        eventDigestMatch: z.boolean(),
        frameSimilarity: z.number(),
        gateStateMatch: z.boolean(),
        details: z.array(z.string()),
      },
      annotations: ANNOTATIONS.read,
    },
    async ({ runId }) => {
      try {
        const { runDriftGate } = await import('@senars/observe/drift.js');
        const result = await runDriftGate(runId);

        return createMCPResponse(
          `Drift check for ${runId}: ${result.passed ? 'PASSED' : 'FAILED'} (similarity: ${(result.frameSimilarity * 100).toFixed(1)}%)`,
          {
            passed: result.passed,
            baselineRunId: result.baselineRunId,
            currentRunId: result.currentRunId,
            eventDigestMatch: result.eventDigestMatch,
            frameSimilarity: result.frameSimilarity,
            gateStateMatch: result.gateStateMatch,
            details: result.details,
          }
        );
      } catch (error) {
        return createMCPResponse(
          `Drift check failed: ${error instanceof Error ? error.message : String(error)}`,
          {
            passed: false,
            baselineRunId: '',
            currentRunId: '',
            eventDigestMatch: false,
            frameSimilarity: 0,
            gateStateMatch: false,
            details: [String(error)],
          }
        );
      }
    }
  );

  server.registerTool(
    'observe_tour',
    {
      title: 'Observe Tour',
      description: 'Generate a narrative tour from an observation run',
      inputSchema: {
        runId: z.string().describe('Run ID to generate tour for'),
        format: z
          .enum(['json', 'markdown'])
          .optional()
          .describe('Output format (default: markdown)'),
      },
      outputSchema: {
        runId: z.string(),
        programName: z.string(),
        steps: z.number(),
        summary: z.string(),
        outputPath: z.string().optional(),
      },
      annotations: ANNOTATIONS.read,
    },
    async ({ runId, format }) => {
      try {
        const { generateTour, renderTourMarkdown, saveTour, saveTourMarkdown } = await import(
          '@senars/observe/tour.js'
        );
        const { Paths } = await import('@senars/observe/bundle.js');

        const tour = await generateTour(runId);
        const outputFormat = format ?? 'markdown';
        let outputPath: string | undefined;

        if (outputFormat === 'json') {
          outputPath = await saveTour(tour);
        } else {
          const markdown = await renderTourMarkdown(tour);
          outputPath = await saveTourMarkdown(markdown, tour.runId);
        }

        return createMCPResponse(
          `Tour generated for ${runId}: ${tour.steps.length} steps, ${outputPath}`,
          {
            runId: tour.runId,
            programName: tour.programName,
            steps: tour.steps.length,
            summary: tour.summary,
            outputPath,
          }
        );
      } catch (error) {
        return createMCPResponse(
          `Tour generation failed: ${error instanceof Error ? error.message : String(error)}`,
          {
            runId: '',
            programName: '',
            steps: 0,
            summary: '',
          }
        );
      }
    }
  );

  server.registerTool(
    'observe_export',
    {
      title: 'Observe Export',
      description: 'Export an observation bundle to GIF/webm/cast/report',
      inputSchema: {
        runId: z.string().describe('Run ID to export'),
        format: z.enum(['gif', 'webm', 'cast', 'report']).describe('Export format'),
        output: z.string().optional().describe('Output path (optional)'),
      },
      outputSchema: {
        outputPath: z.string(),
      },
      annotations: ANNOTATIONS.read,
    },
    async ({ runId, format, output }) => {
      try {
        const { promises: fs } = await import('node:fs');
        const { findBundle, Paths } = await import('@senars/observe/bundle.js');

        const bundleDir = findBundle(runId);
        if (!bundleDir) throw new Error(`Bundle not found: ${runId}`);

        const outputPath = output || join(Paths.generatedObservations, `${runId}.${format}`);

        if (format === 'gif') {
          const { createGifFromFrames } = await import('@senars/observe/export.js');
          await createGifFromFrames(bundleDir, outputPath);
        } else if (format === 'webm') {
          await fs.cp(join(bundleDir, 'ui.webm'), outputPath);
        } else if (format === 'cast') {
          await fs.cp(join(bundleDir, 'console.cast'), outputPath);
        } else if (format === 'report') {
          await fs.cp(join(bundleDir, 'report.md'), outputPath);
        }

        return createMCPResponse(`Exported ${runId} as ${format} to ${outputPath}`, { outputPath });
      } catch (error) {
        return createMCPResponse(
          `Export failed: ${error instanceof Error ? error.message : String(error)}`,
          {
            outputPath: '',
          }
        );
      }
    }
  );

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
  );
}