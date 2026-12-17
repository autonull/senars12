import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes } from '../index';
import {
  BUILTIN_LENS_IDS,
  type BuiltinLens,
  builtinLensSpecs,
  isBuiltinLens,
  type LensSpec,
  lensSpecToJsonSchema,
  type ModulationSpec,
  type LensFieldDescriptor,
  LENS_LABELS,
  LENS_DESCRIPTIONS,
  LENS_FIELDS,
  LENS_COLORS_HEX,
  EDGE_TYPES,
  EDGE_LABELS,
  CONNECTION_COLORS,
  GraphNodeData,
  GraphNodeDataView,
  Lens,
  CognitiveDelta,
  GraphOp,
  type GraphOpType,
  LensDefinedMsg,
  LensDefineMsg,
  LensFieldsMsg,
  LensListMsg,
  ChatMessage,
  ChatUserMsg,
  ChatAgentStream,
  ChatAgentComplete,
  LMStatusMsg,
  LMStatusRequest,
  LMSwitchMsg,
  ConfigField,
  ConfigSchemaMsg,
  ConfigSetMsg,
  ServerError,
  type ServerErrorCode,
  MettaAtomNode,
  MettaSkillNode,
  NarConceptNode,
  NodeHistoryMsg,
  NodeHistoryRequestMsg,
  ObjectSetMsg,
  ReasoningSubmit,
  ReasoningSubmitMsg,
  ReasoningStep,
  ReasoningStepMsg,
  ReasoningRun,
  ReasoningRunMsg,
  ReasoningAsk,
  ReasoningAskMsg,
  ReasoningAbort,
  ReasoningAbortMsg,
  ReasoningRetract,
  ReasoningRetractMsg,
  ReasoningRevise,
  ReasoningReviseMsg,
  ReasoningAdjustBudget,
  ReasoningAdjustBudgetMsg,
  ReasoningAdjustProvider,
  ReasoningAdjustProviderMsg,
  ReasoningControlResponse,
  CognitiveEventsMsg,
  CognitiveMetrics,
  CyclePauseMsg,
  CycleResumeMsg,
  CycleRewindMsg,
  CycleStateMsg,
  CycleStepMsg,
  FocusSet,
  LensSet,
  StateSnapshot,
  SyncRequest,
  TelemetryMsg,
  UiCommandMsg,
  type TelemetryMetrics,
  type CognitiveMetricsData,
  AgentCapabilities,
  IncomingFromClient,
  IncomingFromServer,
  type ConfigFieldType
} from '@senars/protocol';

const lensSchema = z.object({
  id: z.string(),
  spec: z.record(z.unknown())
});

const graphOpSchema = z.object({
  op: z.string(),
  node: z.record(z.unknown()).optional(),
  edge: z.record(z.unknown()).optional()
});

const reasoningControlSchema = z.object({
  type: z.enum(['submit', 'step', 'run', 'ask', 'abort', 'retract', 'revise', 'adjust_budget', 'adjust_provider']),
  payload: z.record(z.unknown())
});

const syncSchema = z.object({
  type: z.enum(['request', 'snapshot', 'metrics', 'events', 'cycle_state', 'cycle_step', 'focus_set', 'lens_set']),
  payload: z.record(z.unknown())
});

let lenses = new Map<string, Lens>();
let graphNodes = new Map<string, any>();

export function createLensesRoutes(): CapabilityRoutes {
  return {
    mount(app: Hono) {
      const lensesRoute = new Hono();

      lensesRoute.get('/builtin', async (c) => {
        return c.json({
          ids: BUILTIN_LENS_IDS,
          specs: builtinLensSpecs,
          labels: LENS_LABELS,
          descriptions: LENS_DESCRIPTIONS,
          fields: LENS_FIELDS,
          colors: LENS_COLORS_HEX
        });
      });

      lensesRoute.get('/builtin/:id', async (c) => {
        const id = c.req.param('id');
        if (!isBuiltinLens(id)) return c.json({ error: 'Builtin lens not found' }, 404);
        return c.json({ id, spec: builtinLensSpecs[id], schema: lensSpecToJsonSchema(builtinLensSpecs[id]) });
      });

      lensesRoute.post('/create', async (c) => {
        const { id, spec } = lensSchema.parse(await c.req.json());
        const lens = new Lens(id, spec as LensSpec);
        lenses.set(id, lens);
        return c.json({ id, lens: lens.getState() });
      });

      lensesRoute.get('/', async (c) => {
        return c.json({ lenses: Array.from(lenses.keys()) });
      });

      lensesRoute.get('/:id', async (c) => {
        const lens = lenses.get(c.req.param('id'));
        if (!lens) return c.json({ error: 'Lens not found' }, 404);
        return c.json({ id: c.req.param('id'), state: lens.getState() });
      });

      lensesRoute.post('/:id/modulate', async (c) => {
        const lens = lenses.get(c.req.param('id'));
        if (!lens) return c.json({ error: 'Lens not found' }, 404);
        const modulation = z.record(z.unknown()).parse(await c.req.json());
        lens.modulate(modulation as ModulationSpec);
        return c.json({ state: lens.getState() });
      });

      lensesRoute.delete('/:id', async (c) => {
        lenses.delete(c.req.param('id'));
        return c.json({ success: true });
      });

      lensesRoute.get('/fields', async (c) => {
        return c.json({ fields: LENS_FIELDS });
      });

      lensesRoute.get('/graph/edge-types', async (c) => {
        return c.json({ types: EDGE_TYPES, labels: EDGE_LABELS, colors: CONNECTION_COLORS });
      });

      lensesRoute.post('/graph/nodes', async (c) => {
        const { id, type, data } = z.object({ id: z.string(), type: z.enum(['nar_concept', 'metta_atom', 'metta_skill']), data: z.record(z.unknown()) }).parse(await c.req.json());
        let node;
        switch (type) {
          case 'nar_concept': node = new NarConceptNode(id, data); break;
          case 'metta_atom': node = new MettaAtomNode(id, data); break;
          case 'metta_skill': node = new MettaSkillNode(id, data); break;
        }
        graphNodes.set(id, node);
        return c.json({ id, node: node.toJSON() });
      });

      lensesRoute.get('/graph/nodes', async (c) => {
        return c.json({ nodes: Array.from(graphNodes.keys()) });
      });

      lensesRoute.get('/graph/nodes/:id', async (c) => {
        const node = graphNodes.get(c.req.param('id'));
        if (!node) return c.json({ error: 'Node not found' }, 404);
        return c.json({ id: c.req.param('id'), node: node.toJSON() });
      });

      lensesRoute.post('/graph/ops', async (c) => {
        const { op, node, edge } = graphOpSchema.parse(await c.req.json());
        const graphOp = new GraphOp(op as GraphOpType, node, edge);
        return c.json({ op: graphOp.toJSON() });
      });

      lensesRoute.post('/reasoning/control', async (c) => {
        const { type, payload } = reasoningControlSchema.parse(await c.req.json());
        let msg;
        switch (type) {
          case 'submit': msg = new ReasoningSubmitMsg(payload); break;
          case 'step': msg = new ReasoningStepMsg(payload); break;
          case 'run': msg = new ReasoningRunMsg(payload); break;
          case 'ask': msg = new ReasoningAskMsg(payload); break;
          case 'abort': msg = new ReasoningAbortMsg(payload); break;
          case 'retract': msg = new ReasoningRetractMsg(payload); break;
          case 'revise': msg = new ReasoningReviseMsg(payload); break;
          case 'adjust_budget': msg = new ReasoningAdjustBudgetMsg(payload); break;
          case 'adjust_provider': msg = new ReasoningAdjustProviderMsg(payload); break;
        }
        return c.json({ response: new ReasoningControlResponse('ok', msg!.correlationId) });
      });

      lensesRoute.post('/sync', async (c) => {
        const { type, payload } = syncSchema.parse(await c.req.json());
        let msg;
        switch (type) {
          case 'request': msg = new SyncRequest(payload); break;
          case 'snapshot': msg = new StateSnapshot(payload); break;
          case 'metrics': msg = new TelemetryMsg(payload); break;
          case 'events': msg = new CognitiveEventsMsg(payload); break;
          case 'cycle_state': msg = new CycleStateMsg(payload); break;
          case 'cycle_step': msg = new CycleStepMsg(payload); break;
          case 'focus_set': msg = new FocusSet(payload); break;
          case 'lens_set': msg = new LensSet(payload); break;
        }
        return c.json({ success: true });
      });

      lensesRoute.get('/chat/schemas', async (c) => {
        return c.json({
          message: 'ChatMessage schema',
          user: 'ChatUserMsg schema',
          stream: 'ChatAgentStream schema',
          complete: 'ChatAgentComplete schema'
        });
      });

      lensesRoute.get('/lm/schemas', async (c) => {
        return c.json({
          status: 'LMStatusMsg schema',
          status_request: 'LMStatusRequest schema',
          switch: 'LMSwitchMsg schema'
        });
      });

      lensesRoute.get('/config/schemas', async (c) => {
        return c.json({
          field: 'ConfigField schema',
          schema: 'ConfigSchemaMsg schema',
          set: 'ConfigSetMsg schema'
        });
      });

      lensesRoute.get('/error-codes', async (c) => {
        return c.json({ codes: Object.values(ServerErrorCode) });
      });

      app.route('/v1/lenses', lensesRoute);
    }
  };
}