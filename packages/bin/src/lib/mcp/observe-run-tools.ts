import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { join } from 'node:path';
import { z } from 'zod';
import { createMCPResponse, ANNOTATIONS } from './core';
import type { ObserveToolsOptions } from './observe-tools-common';

export function registerObserveRunTools(server: McpServer, options: ObserveToolsOptions): void {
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

}

