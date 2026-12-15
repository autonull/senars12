/**
 * MCP Tools — All Tool Registrations
 * Consolidated from mcp-tools.ts + mcp-dialogue-tools.ts
 */

import { join } from 'node:path';
import type { Server } from 'node:http';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { positiveInt } from '@senars/config';
import type { NAR } from '@senars/nar';
import type { EpisodicMemory } from '@senars/memory/episodic';
import type { ReadOnlyLookup } from '@senars/util/collections';
import { takeLast, unique } from '@senars/util/collections';
import { evaluateExpression } from '@senars/util/eval';
import { parseJsonOr } from '@senars/util/fs';
import { createLogger } from '@senars/util/logger';
import { filterFolded } from '@senars/util/text';
import { z } from 'zod';
import type { ExtendedAgent as Agent, ChatStreamEvent } from '@senars/agent/index';
import type { DialogueCapture as DialogueCaptureType } from '@senars/dialogue/index';
import { retrospect, selectProbes } from '@senars/dialogue/index';
import { SenarsError } from '@senars/errors/senars-error';
import { Truth } from '@senars/kernel/truth';
import { resetDemotions } from '@senars/lm/index';
import {
  ANNOTATIONS,
  createMCPResponse,
  formatBeliefsForMCP,
  registerNARRegistryTools,
  stringifyMCP,
} from './core';
import type { JobManager } from './jobs';

/* ============================================================================
 * NAR Tools (from mcp-tools.ts)
 * ==========================================================================*/

export interface NARToolsOptions {
  jobs?: JobManager;
  /** Require approval for mutating tools (write_file). */
  approval?: boolean;
}

/**
 * Drives the agent chat generator to completion, returning the final text.
 * `onDelta` receives intermediate events so the streaming variant can forward
 * progress notifications instead of blocking until the answer is complete.
 */
const chatToCompletion = async (
  agent: Agent,
  input: string,
  onDelta?: (event: ChatStreamEvent) => void
): Promise<string> => {
  let result = '';
  for await (const event of agent.chat(input)) {
    if (event.kind === 'finish' || event.kind === 'aborted' || event.kind === 'error') {
      result = event.text ?? '';
    } else {
      onDelta?.(event);
    }
  }
  return result;
};

/** Registers an agent chat tool; `stream` mirrors deltas as progress notifications. */
const registerChatTool = (
  server: McpServer,
  agent: Agent,
  spec: { name: string; title: string; description: string; stream: boolean }
): void => {
  const { name, title, description, stream } = spec;
  server.registerTool(
    name,
    {
      title,
      description,
      inputSchema: { input: z.string(), historyLimit: z.number().optional() },
      outputSchema: { response: z.string() },
      annotations: ANNOTATIONS.open,
    },
    async ({ input }, extra) => {
      const result = await chatToCompletion(agent, input, (event) => {
        if (stream) {
          extra?.sendNotification?.({
            method: 'notifications/message',
            params: { level: 'info', logger: 'senars', data: event },
          });
        }
      });
      return createMCPResponse(result, { response: result });
    }
  );
};

export function registerNARTools(
  server: McpServer,
  nar: NAR,
  agent: Agent,
  options?: NARToolsOptions
): void {
  server.registerTool(
    'calculate',
    {
      title: 'Calculator',
      description: 'Evaluate arithmetic/math expressions',
      inputSchema: { expression: z.string() },
      outputSchema: { result: z.number() },
      annotations: ANNOTATIONS.read,
    },
    async ({ expression }) => {
      // No character stripping: `evaluateExpression` rejects what it cannot parse,
      // where sanitizing first would silently answer a different question.
      const result = evaluateExpression(expression);
      return createMCPResponse(String(result), { result });
    }
  );

  // read_file and write_file are registered via registerNARRegistryTools from nar's tool registry
  // This avoids duplicate registration conflicts

  server.registerTool(
    'search_memory',
    {
      title: 'Search Memory',
      description: 'Search NAR memory for beliefs',
      inputSchema: { query: z.string() },
      outputSchema: { results: z.array(z.object({ term: z.string(), truth: z.any() })) },
      annotations: ANNOTATIONS.read,
    },
    async ({ query }) => {
      const beliefs = nar.getBeliefs();
      const results = filterFolded(beliefs, query, (b) => b.term.toString());
      const structuredResults = formatBeliefsForMCP(results);
      return createMCPResponse(stringifyMCP(structuredResults), { results: structuredResults });
    }
  );

  server.registerTool(
    'run_reasoning',
    {
      title: 'Run Reasoning',
      description: 'Run NAL inference steps',
      inputSchema: { steps: z.number() },
      outputSchema: {
        derived: z.number(),
        beliefs: z.array(z.object({ term: z.string(), truth: z.any() })),
      },
      annotations: ANNOTATIONS.run,
    },
    async ({ steps }) => {
      const derived = await nar.run(steps);
      const recentBeliefs = formatBeliefsForMCP(takeLast(nar.getBeliefs(), 10));
      return createMCPResponse(stringifyMCP({ derived, beliefs: recentBeliefs }), {
        derived,
        beliefs: recentBeliefs,
      });
    }
  );

  server.registerTool(
    'learn_belief',
    {
      title: 'Learn Belief',
      description: 'Add a belief to memory',
      inputSchema: { belief: z.string() },
      outputSchema: { added: z.string() },
      annotations: ANNOTATIONS.apply,
    },
    async ({ belief }) => {
      await nar.believe(belief);
      return createMCPResponse(`Added belief: ${belief}`, { added: belief });
    }
  );

  server.registerTool(
    'explain_belief',
    {
      title: 'Explain Belief',
      description: 'Explain how a belief was derived',
      inputSchema: { term: z.string() },
      outputSchema: { term: z.string(), derivation: z.string() },
      annotations: ANNOTATIONS.read,
    },
    async ({ term }) => {
      const result = await nar.tools.execute('explain', { term });
      const derivation = result.success
        ? stringifyMCP(result.content)
        : (result.error ?? 'Explain failed');
      return createMCPResponse(`Derivation for ${term}: ${derivation}`, { term, derivation });
    }
  );

  for (const stream of [false, true]) {
    registerChatTool(server, agent, {
      name: stream ? 'agent_chat_stream' : 'agent_chat',
      title: stream ? 'Agent Chat Stream' : 'Agent Chat',
      description: `Chat with the agent (${stream ? 'streaming' : 'non-streaming'})`,
      stream,
    });
  }

  server.registerTool(
    'agent_believe',
    {
      title: 'Agent Believe',
      description: 'Add a belief to NAR memory',
      inputSchema: { narsese: z.string() },
      outputSchema: { success: z.boolean() },
      annotations: ANNOTATIONS.apply,
    },
    async ({ narsese }) => {
      await agent.believe(narsese);
      return createMCPResponse('Belief added successfully', { success: true });
    }
  );

  server.registerTool(
    'agent_recall',
    {
      title: 'Agent Recall',
      description: 'Recall from episodic memory',
      inputSchema: { query: z.string().optional(), limit: z.number().optional() },
      outputSchema: z.any(),
      annotations: ANNOTATIONS.read,
    },
    async ({ query, limit }) => {
      const result = await agent.recall(query, limit);
      return createMCPResponse(stringifyMCP(result), result as unknown as Record<string, unknown>);
    }
  );

  server.registerTool(
    'agent_know',
    {
      title: 'Agent Know',
      description: 'Store or retrieve knowledge',
      inputSchema: { key: z.string(), value: z.string().optional() },
      outputSchema: {
        key: z.string(),
        value: z.string().optional(),
        stored: z.boolean().optional(),
      },
      annotations: ANNOTATIONS.set,
    },
    async ({ key, value }) => {
      if (value !== undefined) {
        agent.know(key, value);
        return createMCPResponse(`Stored: ${key} = ${value}`, { key, value, stored: true });
      }
      const result = agent.knowGet?.(key);
      return createMCPResponse(stringifyMCP({ key, value: result }), {
        key,
        value: result,
        stored: false,
      });
    }
  );

  server.registerTool(
    'agent_lm_rule_enable',
    {
      title: 'Enable LM Rule',
      description: 'Enable an LM rule',
      inputSchema: { id: z.string() },
      outputSchema: { enabled: z.boolean(), id: z.string() },
      annotations: ANNOTATIONS.set,
    },
    async ({ id }) => {
      const rule = nar.getProcessor().getModelRule(id);
      if (!rule) {
        return createMCPResponse(`LM rule not found: ${id}`, { enabled: false, id });
      }
      rule.enable();
      return createMCPResponse(`Enabled LM rule: ${id}`, { enabled: true, id });
    }
  );

  server.registerTool(
    'agent_lm_rule_disable',
    {
      title: 'Disable LM Rule',
      description: 'Disable an LM rule',
      inputSchema: { id: z.string() },
      outputSchema: { disabled: z.boolean(), id: z.string() },
      annotations: ANNOTATIONS.set,
    },
    async ({ id }) => {
      const rule = nar.getProcessor().getModelRule(id);
      if (!rule) {
        return createMCPResponse(`LM rule not found: {id}`, { disabled: false, id });
      }
      rule.disable();
      return createMCPResponse(`Disabled LM rule: {id}`, { disabled: true, id });
    }
  );

  server.registerTool(
    'list_lm_rules',
    {
      title: 'List LM Rules',
      description: 'List LM rules with their enablement state and stats',
      inputSchema: {},
      outputSchema: { rules: z.array(z.any()) },
      annotations: ANNOTATIONS.read,
    },
    async () => {
      const rules = nar.getProcessor().getModelRuleStats();
      return createMCPResponse(stringifyMCP({ rules }), { rules });
    }
  );

  server.registerTool(
    'agent_explain',
    {
      title: 'Agent Explain',
      description: 'Explain a belief or goal',
      inputSchema: { term: z.string(), type: z.enum(['belief', 'goal']).optional() },
      outputSchema: { term: z.string(), type: z.string(), explanation: z.string() },
      annotations: ANNOTATIONS.read,
    },
    async ({ term, type }) => {
      const result = await nar.tools.execute('explain', {
        term,
        includeDerivations: type !== 'goal',
      });
      const explanation = result.success
        ? stringifyMCP(result.content)
        : (result.error ?? 'Explain failed');
      return createMCPResponse(`Explanation for {term} ({type ?? 'belief'}): {explanation}`, {
        term,
        type: type ?? 'belief',
        explanation,
      } as Record<string, unknown>);
    }
  );

  server.registerTool(
    'agent_goal_progress',
    {
      title: 'Agent Goal Progress',
      description: 'Get goal progress or list active goals',
      inputSchema: { goalId: z.string().optional() },
      outputSchema: { goals: z.array(z.object({ goalId: z.string(), progress: z.number() })) },
      annotations: ANNOTATIONS.read,
    },
    async ({ goalId }) => {
      const goalsList = nar.getGoals();
      // progress = best matching belief truth (f·c): a goal is "achieved" when
      // symbolic inference has admitted a belief with the same term.
      const estimate = (term: string): number => {
        let best = 0;
        for (const b of nar.getBeliefs()) {
          if (String(b.term) === term && b.truth) best = Math.max(best, Truth.attention(b.truth));
        }
        return best;
      };
      if (goalId) {
        const goal = goalsList.find((g) => String(g.term) === goalId);
        if (!goal) return createMCPResponse(`Unknown goal: {goalId}`, { goalId, progress: 0 });
        const goals = [{ goalId, progress: estimate(goalId) }];
        return createMCPResponse(stringifyMCP({ goals }), { goals });
      }
      const goals = goalsList.map((g) => ({
        goalId: String(g.term),
        progress: estimate(String(g.term)),
      }));
      return createMCPResponse(stringifyMCP({ goals }), { goals });
    }
  );

  server.registerTool(
    'routing_reset',
    {
      title: 'Reset Routing Demotions',
      description: 'Clear session-level routing demotions so all candidates rank normally again',
      inputSchema: {},
      outputSchema: { reset: z.boolean() },
      annotations: ANNOTATIONS.set,
    },
    async () => {
      resetDemotions();
      return createMCPResponse('Routing demotions cleared', { reset: true });
    }
  );

  server.registerTool(
    'get_beliefs',
    {
      title: 'Get Beliefs',
      description: 'Get all beliefs from NAR memory',
      inputSchema: {},
      outputSchema: { beliefs: z.array(z.object({ term: z.string(), truth: z.any() })) },
      annotations: ANNOTATIONS.read,
    },
    async () => {
      const beliefs = formatBeliefsForMCP(nar.getBeliefs());
      return createMCPResponse(stringifyMCP(beliefs), { beliefs });
    }
  );

  server.registerTool(
    'get_attention',
    {
      title: 'Get Attention',
      description: 'Get current attention snapshot',
      inputSchema: {},
      outputSchema: z.any(),
      annotations: ANNOTATIONS.read,
    },
    async () => {
      const report = nar.attentionReport();
      return createMCPResponse(stringifyMCP(report), report);
    }
  );

  server.registerTool(
    'run_job',
    {
      title: 'Run Job',
      description:
        'Start a fire-and-forget background job. Kinds: nar-cycles (run NAR inference steps), belief (add a belief), question (queue a question)',
      inputSchema: {
        kind: z.enum(['nar-cycles', 'belief', 'question']),
        steps: positiveInt.max(10_000).optional(),
        content: z.string().optional(),
      },
      outputSchema: { jobId: z.string() },
      annotations: ANNOTATIONS.run,
    },
    async ({ kind, steps, content }) => {
      const jobs = options?.jobs;
      if (!jobs)
        return createMCPResponse('Job manager unavailable', { error: 'jobs not available' });
      const runFn = (): Promise<unknown> | unknown => {
        switch (kind) {
          case 'nar-cycles':
            return nar.run(steps ?? 10);
          case 'question':
            if (!content)
              throw new SenarsError('run_job kind=question requires content', 'VALIDATION_ERROR', {
                kind,
              });
            return nar.question(content);
          default:
            if (!content)
              throw new SenarsError('run_job kind=belief requires content', 'VALIDATION_ERROR', {
                kind,
              });
            return nar.believe(content);
        }
      };
      const id = jobs.submit(kind, runFn);
      return createMCPResponse(`Job {id} started ({kind})`, { jobId: id });
    }
  );

  server.registerTool(
    'job_status',
    {
      title: 'Job Status',
      description: 'Get the status/result of a background job (or all jobs)',
      inputSchema: { jobId: z.string().optional() },
      outputSchema: z.any(),
      annotations: ANNOTATIONS.read,
    },
    async ({ jobId }) => {
      const jobs = options?.jobs;
      if (!jobs)
        return createMCPResponse('Job tracking not available', { error: 'jobs not available' });
      if (jobId) {
        const job = jobs.get(jobId);
        if (!job) return createMCPResponse(`Unknown job: {jobId}`, { error: 'unknown job id' });
        return createMCPResponse(stringifyMCP(job), job as unknown as Record<string, unknown>);
      }
      return createMCPResponse(stringifyMCP({ jobs: jobs.list() }), {
        jobs: jobs.list() as unknown as Record<string, unknown>,
      });
    }
  );

  registerNARRegistryTools(server, nar);
}

/* ============================================================================
 * Dialogue Tools (from mcp-dialogue-tools.ts)
 * ==========================================================================*/

const EMPTY_GRADES: ReadOnlyLookup<string, number> = {
  get: () => undefined,
  has: () => false,
  [Symbol.iterator]: () => [][Symbol.iterator](),
};

export interface DialogueToolsOptions {
  dialogue: DialogueCaptureType;
  /** Episodic memory backing turns/reactions — required by turns/retrospect/probes. */
  episodic?: EpisodicMemory;
  /** Trace grades by correlationId (for curriculum probe selection, TODO25 Phase C). */
  traceGrades?: ReadOnlyLookup<string, number>;
}

interface TurnRow {
  turnId: string;
  sessionId: string;
  seq: number;
  grounding?: { admitted: boolean; score: number };
  responseDigest?: string;
}

const parseTurnRow = (content: string): TurnRow | undefined => {
  const row = parseJsonOr<Partial<TurnRow> | undefined>(content, undefined);
  return row?.turnId && row.sessionId ? (row as TurnRow) : undefined;
};

const sessionIdOf = (episode: { metadata: unknown }): string | undefined =>
  (episode.metadata as { sessionId?: string } | null)?.sessionId;

/**
 * TODO24 §12 extension point: MCP tool exposure of the Dialogue Flywheel so
 * AI-agent clients can drive the self-correction loop — react to turns, list
 * captures, run retrospectives. Thin adapter over the `DialogueCapture` class
 * boundary (§3: the class is the API).
 */
export function registerDialogueTools(server: McpServer, options: DialogueToolsOptions): void {
  const { dialogue, episodic, traceGrades } = options;

  server.registerTool(
    'dialogue_react',
    {
      title: 'Dialogue React',
      description:
        'Bind an explicit reaction (accept/correct/reject/clarify/redirect/abandon) to the most recent dialogue turn',
      inputSchema: {
        kind: z.enum(['accept', 'correct', 'reject', 'clarify', 'redirect', 'abandon']),
        correction: z.string().optional(),
      },
      annotations: ANNOTATIONS.set,
    },
    async ({ kind, correction }) => {
      const turn = dialogue.latestTurn();
      if (!turn) return createMCPResponse('No captured turn to react to.', {});
      if (kind === 'correct' && !correction?.trim())
        return createMCPResponse('Correction text required for kind=correct.', {});
      await dialogue.bindReaction(turn.turnId, kind, correction);
      return createMCPResponse(`Reaction {kind} bound to {turn.turnId}`, {
        turnId: turn.turnId,
        kind,
      });
    }
  );

  server.registerTool(
    'dialogue_turns',
    {
      title: 'Dialogue Turns',
      description: 'List captured dialogue turns (hash-only digests)',
      inputSchema: {
        sessionId: z.string().optional(),
        limit: positiveInt.max(100).default(10),
      },
      outputSchema: { sessionId: z.string().nullable(), turns: z.array(z.any()) },
      annotations: ANNOTATIONS.read,
    },
    async ({ sessionId, limit }) => {
      if (!episodic) return createMCPResponse('Episodic memory not available.', { turns: [] });
      const episodes = await episodic.getEpisodes({ type: 'dialogue', limit: 500 });
      const session =
        sessionId ??
        unique(episodes.map((e) => sessionIdOf(e) ?? ''))
          .filter(Boolean)
          .pop();
      const turns = episodes
        .filter((e) => sessionIdOf(e) === session)
        .map((e) => parseTurnRow(e.content))
        .filter((t): t is TurnRow => t !== undefined);
      const recent = takeLast(turns, limit);
      return createMCPResponse(
        recent.length === 0
          ? 'No captured turns.'
          : `${recent.length} turn(s) for session {session}`,
        { sessionId: session ?? null, turns: recent }
      );
    }
  );

  server.registerTool(
    'dialogue_retrospect',
    {
      title: 'Dialogue Retrospect',
      description: 'Run a session-level retrospective diagnostic over captured turns and reactions',
      inputSchema: { sessionId: z.string() },
      outputSchema: { sessionId: z.string(), retrospective: z.any() },
      annotations: ANNOTATIONS.run,
    },
    async ({ sessionId }) => {
      if (!episodic) return createMCPResponse('Episodic memory not available.', {});
      const retrospective = await retrospect(sessionId, episodic, { traceGrades });
      return createMCPResponse(stringifyMCP(retrospective), { sessionId, retrospective });
    }
  );

  server.registerTool(
    'dialogue_probes',
    {
      title: 'Dialogue Probes',
      description:
        'Select curriculum probes from flywheel-graded data (corrected turns first, then low trace grades)',
      inputSchema: { limit: positiveInt.max(100).default(16) },
      outputSchema: { probes: z.array(z.any()) },
      annotations: ANNOTATIONS.read,
    },
    async ({ limit }) => {
      if (!episodic) return createMCPResponse('Episodic memory not available.', { probes: [] });
      const probes = await selectProbes(
        {
          reactions: () => episodic.getEpisodes({ type: 'reaction', limit: 1000 }),
          grades: () => traceGrades ?? EMPTY_GRADES,
        },
        { limit }
      );
      return createMCPResponse(
        probes.length === 0
          ? 'No probes yet (requires corrected or low-graded turns).'
          : `{probes.length} probe(s)`,
        { probes }
      );
    }
  );
}

/* ============================================================================
 * Observe Tools (Self-observation & repair loop)
 * ============================================================================*/

export interface ObserveToolsOptions {
  deps: import('@senars/tools/adapters/scenario-execute').ScenarioRunnerDeps;
}

const logger = createLogger({ scope: 'bin:mcp:tools' });

/**
 * Answer a failed bundle-serve request instead of floating the rejection:
 * an async `createServer` handler's throw escapes the HTTP server entirely
 * (unhandled rejection + a response that never ends) (S81 audit, the
 * transports `failRequest` shape).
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
      // Headers wait for the stream to open: a file lost between statSync
      // and the read (or a missing index.html) errors before 'open', while
      // the failure can still answer 500 — an unhandled stream 'error'
      // here crashed the host (S81 audit).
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

  // Await listening (the `startHttp` shape): a bind failure rejects into the
  // tool's error response instead of crashing as an unhandled server 'error'
  // after a "Serving …" success was already returned (S81 audit).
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
        const { join } = await import('node:path');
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
