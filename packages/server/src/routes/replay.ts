import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes } from '../index';
import {
  CycleTrace,
  findInCycleProposals,
  findStageOverlaps,
  type CycleStageEvent,
  type StageOverlap,
  ProposalLifecycle,
  DEFAULT_QUEUE_LIMITS,
  PROPOSAL_LOG_CAPACITY,
  type AdmissionVerdict,
  type ProposalBoundary,
  type ProposalLifecycleStats,
  type ProposalQueueLimits,
  LMProposalProducer,
  type LMProposalProducerOptions,
  type ModelRuleWorkApplicator,
  type RuleAdmission,
  isProposalEvent,
  isProposalStream,
  ProposalReplayError,
  recordedSchemaVersions,
  replayProposalStream,
  staleAdmissions,
  type ProposalReplayState,
  type ReplayedAdmission,
  type ReplayedRejection,
  AUXILIARY_REGIONS,
  CYCLE_STAGES,
  type AuxiliaryRegion,
  type CycleStage,
  type TraceRegion
} from '@senars/proposal';

const traceSchema = z.object({
  events: z.array(z.unknown())
});

const lifecycleConfigSchema = z.object({
  limits: z.record(z.number()).optional()
});

const producerConfigSchema = z.object({
  model: z.string(),
  options: z.record(z.unknown()).optional()
});

const replaySchema = z.object({
  stream: z.array(z.unknown()),
  options: z.record(z.unknown()).optional()
});

let cycleTrace: CycleTrace | null = null;
let lifecycle: ProposalLifecycle | null = null;
let producer: LMProposalProducer | null = null;

export function createReplayRoutes(): CapabilityRoutes {
  return {
    mount(app: Hono) {
      const replay = new Hono();

      replay.post('/trace/initialize', async (c) => {
        const { events } = traceSchema.parse(await c.req.json());
        cycleTrace = new CycleTrace(events);
        return c.json({ status: 'initialized', events: cycleTrace.events.length });
      });

      replay.get('/trace/events', async (c) => {
        if (!cycleTrace) return c.json({ error: 'Trace not initialized' }, 400);
        const { stage, limit } = z.object({ stage: z.string().optional(), limit: z.number().optional() }).parse(c.req.query());
        let events = cycleTrace.events;
        if (stage) events = events.filter(e => e.stage === stage);
        if (limit) events = events.slice(-limit);
        return c.json({ events, total: cycleTrace.events.length });
      });

      replay.post('/trace/find', async (c) => {
        if (!cycleTrace) return c.json({ error: 'Trace not initialized' }, 400);
        const { query } = z.object({ query: z.string() }).parse(await c.req.json());
        const results = findInCycleProposals(cycleTrace, query);
        return c.json({ results });
      });

      replay.get('/trace/overlaps', async (c) => {
        if (!cycleTrace) return c.json({ error: 'Trace not initialized' }, 400);
        const overlaps = findStageOverlaps(cycleTrace);
        return c.json({ overlaps });
      });

      replay.get('/trace/stages', async (c) => {
        return c.json({ stages: CYCLE_STAGES, auxiliaryRegions: AUXILIARY_REGIONS });
      });

      replay.post('/lifecycle/initialize', async (c) => {
        const { limits } = lifecycleConfigSchema.parse(await c.req.json());
        lifecycle = new ProposalLifecycle(limits);
        return c.json({ status: 'initialized', limits: { ...DEFAULT_QUEUE_LIMITS, ...limits } });
      });

      replay.post('/lifecycle/propose', async (c) => {
        if (!lifecycle) return c.json({ error: 'Lifecycle not initialized' }, 400);
        const { proposal } = z.object({ proposal: z.unknown() }).parse(await c.req.json());
        const result = lifecycle.propose(proposal);
        return c.json(result);
      });

      replay.post('/lifecycle/admit', async (c) => {
        if (!lifecycle) return c.json({ error: 'Lifecycle not initialized' }, 400);
        const { proposalId, verdict } = z.object({ proposalId: z.string(), verdict: z.enum(['admit', 'reject', 'defer']) }).parse(await c.req.json());
        const result = lifecycle.admit(proposalId, verdict);
        return c.json(result);
      });

      replay.get('/lifecycle/stats', async (c) => {
        if (!lifecycle) return c.json({ error: 'Lifecycle not initialized' }, 400);
        return c.json(lifecycle.getStats());
      });

      replay.get('/lifecycle/queue', async (c) => {
        if (!lifecycle) return c.json({ error: 'Lifecycle not initialized' }, 400);
        const { stage } = z.object({ stage: z.string().optional() }).parse(c.req.query());
        return c.json({ queue: lifecycle.getQueue(stage) });
      });

      replay.post('/producer/initialize', async (c) => {
        const { model, options } = producerConfigSchema.parse(await c.req.json());
        producer = new LMProposalProducer(model, options);
        return c.json({ status: 'initialized' });
      });

      replay.post('/producer/generate', async (c) => {
        if (!producer) return c.json({ error: 'Producer not initialized' }, 400);
        const { context } = z.object({ context: z.record(z.unknown()) }).parse(await c.req.json());
        const proposals = await producer.generate(context);
        return c.json({ proposals });
      });

      replay.post('/replay', async (c) => {
        const { stream, options } = replaySchema.parse(await c.req.json());
        const state = replayProposalStream(stream, options);
        return c.json(state);
      });

      replay.get('/schema-versions', async (c) => {
        return c.json({ versions: recordedSchemaVersions() });
      });

      replay.post('/stale', async (c) => {
        const { stream, threshold } = z.object({ stream: z.array(z.unknown()), threshold: z.number() }).parse(await c.req.json());
        const stale = staleAdmissions(stream, threshold);
        return c.json({ stale });
      });

      app.route('/v1/replay', replay);
    }
  };
}