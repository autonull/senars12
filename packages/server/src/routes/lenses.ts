import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes, HealthStatus } from '../index';
import { getTenantIsolation } from '../tenant/isolation';

const BUILTIN_LENS_IDS = ['default', 'compact', 'detailed', 'debug'];
const builtinLensSpecs: Record<string, any> = {
  default: { fields: ['id', 'type', 'label'], modulation: {} },
  compact: { fields: ['id', 'type'], modulation: {} },
  detailed: { fields: ['id', 'type', 'label', 'description', 'metadata'], modulation: {} },
  debug: { fields: ['*'], modulation: {} }
};

const LENS_LABELS: Record<string, string> = {
  id: 'ID',
  type: 'Type',
  label: 'Label',
  description: 'Description',
  metadata: 'Metadata'
};

const LENS_DESCRIPTIONS: Record<string, string> = {
  id: 'Unique identifier',
  type: 'Element type',
  label: 'Human-readable label',
  description: 'Detailed description',
  metadata: 'Additional metadata'
};

const LENS_FIELDS = ['id', 'type', 'label', 'description', 'metadata'];
const LENS_COLORS_HEX = { default: '#6366f1', active: '#22c55e', inactive: '#94a3b8' };
const EDGE_TYPES = ['derives', 'contradicts', 'supports', 'references', 'contains'];
const EDGE_LABELS: Record<string, string> = {
  derives: 'Derives',
  contradicts: 'Contradicts',
  supports: 'Supports',
  references: 'References',
  contains: 'Contains'
};
const CONNECTION_COLORS = { derives: '#3b82f6', contradicts: '#ef4444', supports: '#22c55e', references: '#f59e0b', contains: '#8b5cf6' };

interface LensSpec {
  fields: string[];
  modulation?: Record<string, any>;
}

function isBuiltinLens(id: string): boolean {
  return BUILTIN_LENS_IDS.includes(id);
}

function lensSpecToJsonSchema(spec: LensSpec): any {
  const properties: Record<string, any> = {};
  for (const field of spec.fields) {
    properties[field] = { type: 'string' };
  }
  return { type: 'object', properties };
}

interface ModulationSpec {
  [key: string]: any;
}

interface Lens {
  id: string;
  spec: LensSpec;
  state: any;
  getState(): any;
  modulate(mod: ModulationSpec): void;
}

class SimpleLens implements Lens {
  id: string;
  spec: LensSpec;
  state: any;

  constructor(id: string, spec: LensSpec) {
    this.id = id;
    this.spec = spec;
    this.state = { id, spec, active: true };
  }

  getState() { return this.state; }

  modulate(mod: ModulationSpec) { this.state = { ...this.state, ...mod }; }
}

interface GraphNodeData {
  id: string;
  type: string;
  data: any;
  toJSON(): any;
}

class SimpleGraphNode implements GraphNodeData {
  id: string;
  type: string;
  data: any;

  constructor(id: string, type: string, data: any) {
    this.id = id;
    this.type = type;
    this.data = data;
  }

  toJSON() { return { id: this.id, type: this.type, data: this.data }; }
}

interface GraphOpType {
  op: string;
  node?: any;
  edge?: any;
  toJSON(): any;
}

class SimpleGraphOp implements GraphOpType {
  op: string;
  node?: any;
  edge?: any;

  constructor(op: string, node?: any, edge?: any) {
    this.op = op;
    this.node = node;
    this.edge = edge;
  }

  toJSON() { return { op: this.op, node: this.node, edge: this.edge }; }
}

const lensSchema = z.object({
  id: z.string(),
  spec: z.record(z.string(), z.unknown())
});

const graphOpSchema = z.object({
  op: z.string(),
  node: z.record(z.string(), z.unknown()).optional(),
  edge: z.record(z.string(), z.unknown()).optional()
});

const reasoningControlSchema = z.object({
  type: z.enum(['submit', 'step', 'run', 'ask', 'abort', 'retract', 'revise', 'adjust_budget', 'adjust_provider']),
  payload: z.record(z.string(), z.unknown())
});

const syncSchema = z.object({
  type: z.enum(['request', 'snapshot', 'metrics', 'events', 'cycle_state', 'cycle_step', 'focus_set', 'lens_set']),
  payload: z.record(z.string(), z.unknown())
});

const tenantLenses = new Map<string, Map<string, Lens>>();
const tenantGraphNodes = new Map<string, Map<string, GraphNodeData>>();

function getLenses(tenantId: string): Map<string, Lens> {
  if (!tenantLenses.has(tenantId)) {
    tenantLenses.set(tenantId, new Map());
  }
  return tenantLenses.get(tenantId)!;
}

function getGraphNodes(tenantId: string): Map<string, GraphNodeData> {
  if (!tenantGraphNodes.has(tenantId)) {
    tenantGraphNodes.set(tenantId, new Map());
  }
  return tenantGraphNodes.get(tenantId)!;
}

export function createLensesRoutes(): CapabilityRoutes {
  return {
    async healthCheck(): Promise<HealthStatus> {
      return {
        healthy: true,
        name: 'lenses',
        message: 'Capability operational',
        timestamp: Date.now(),
      };
    },

    mount(app: Hono) {
      const lensesRoute = new Hono();

      lensesRoute.get('/builtin', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({
          ids: BUILTIN_LENS_IDS,
          specs: builtinLensSpecs,
          labels: LENS_LABELS,
          descriptions: LENS_DESCRIPTIONS,
          fields: LENS_FIELDS,
          colors: LENS_COLORS_HEX,
          tenantId: isolation.tenantId
        });
      });

      lensesRoute.get('/builtin/:id', async (c) => {
        const isolation = getTenantIsolation(c);
        const id = c.req.param('id');
        if (!isBuiltinLens(id)) return c.json({ error: 'Builtin lens not found' }, 404);
        return c.json({ id, spec: builtinLensSpecs[id], schema: lensSpecToJsonSchema(builtinLensSpecs[id]), tenantId: isolation.tenantId });
      });

      lensesRoute.post('/create', async (c) => {
        const isolation = getTenantIsolation(c);
        const { id, spec } = lensSchema.parse(await c.req.json());
        const lens = new SimpleLens(id, spec as unknown as LensSpec);
        getLenses(isolation.tenantId).set(id, lens);
        return c.json({ id, lens: lens.getState(), tenantId: isolation.tenantId });
      });

      lensesRoute.get('/', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ lenses: Array.from(getLenses(isolation.tenantId).keys()), tenantId: isolation.tenantId });
      });

      lensesRoute.get('/:id', async (c) => {
        const isolation = getTenantIsolation(c);
        const lens = getLenses(isolation.tenantId).get(c.req.param('id'));
        if (!lens) return c.json({ error: 'Lens not found' }, 404);
        return c.json({ id: c.req.param('id'), state: lens.getState(), tenantId: isolation.tenantId });
      });

      lensesRoute.post('/:id/modulate', async (c) => {
        const isolation = getTenantIsolation(c);
        const lens = getLenses(isolation.tenantId).get(c.req.param('id'));
        if (!lens) return c.json({ error: 'Lens not found' }, 404);
        const modulation = z.record(z.string(), z.unknown()).parse(await c.req.json());
        lens.modulate(modulation as ModulationSpec);
        return c.json({ state: lens.getState(), tenantId: isolation.tenantId });
      });

      lensesRoute.delete('/:id', async (c) => {
        const isolation = getTenantIsolation(c);
        getLenses(isolation.tenantId).delete(c.req.param('id'));
        return c.json({ success: true, tenantId: isolation.tenantId });
      });

      lensesRoute.get('/fields', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ fields: LENS_FIELDS, tenantId: isolation.tenantId });
      });

      lensesRoute.get('/graph/edge-types', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ types: EDGE_TYPES, labels: EDGE_LABELS, colors: CONNECTION_COLORS, tenantId: isolation.tenantId });
      });

      lensesRoute.post('/graph/nodes', async (c) => {
        const isolation = getTenantIsolation(c);
        const { id, type, data } = z.object({ id: z.string(), type: z.enum(['nar_concept', 'metta_atom', 'metta_skill']), data: z.record(z.string(), z.unknown()) }).parse(await c.req.json());
        let node: GraphNodeData;
        switch (type) {
          case 'nar_concept': node = new SimpleGraphNode(id, 'nar_concept', data); break;
          case 'metta_atom': node = new SimpleGraphNode(id, 'metta_atom', data); break;
          case 'metta_skill': node = new SimpleGraphNode(id, 'metta_skill', data); break;
          default: node = new SimpleGraphNode(id, type, data);
        }
        getGraphNodes(isolation.tenantId).set(id, node);
        return c.json({ id, node: node.toJSON(), tenantId: isolation.tenantId });
      });

      lensesRoute.get('/graph/nodes', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ nodes: Array.from(getGraphNodes(isolation.tenantId).keys()), tenantId: isolation.tenantId });
      });

      lensesRoute.get('/graph/nodes/:id', async (c) => {
        const isolation = getTenantIsolation(c);
        const node = getGraphNodes(isolation.tenantId).get(c.req.param('id'));
        if (!node) return c.json({ error: 'Node not found' }, 404);
        return c.json({ id: c.req.param('id'), node: node.toJSON(), tenantId: isolation.tenantId });
      });

      lensesRoute.post('/graph/ops', async (c) => {
        const isolation = getTenantIsolation(c);
        const { op, node, edge } = graphOpSchema.parse(await c.req.json());
        const graphOp = new SimpleGraphOp(op, node, edge);
        return c.json({ op: graphOp.toJSON(), tenantId: isolation.tenantId });
      });

      lensesRoute.post('/reasoning/control', async (c) => {
        const isolation = getTenantIsolation(c);
        const { type, payload } = reasoningControlSchema.parse(await c.req.json());
        const msg: any = { type, payload, correlationId: `corr-${Date.now()}` };
        return c.json({ response: { status: 'ok', correlationId: msg.correlationId }, tenantId: isolation.tenantId });
      });

      lensesRoute.post('/sync', async (c) => {
        const isolation = getTenantIsolation(c);
        const { type, payload } = syncSchema.parse(await c.req.json());
        return c.json({ success: true, tenantId: isolation.tenantId });
      });

      lensesRoute.get('/chat/schemas', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({
          message: 'ChatMessage schema',
          user: 'ChatUserMsg schema',
          stream: 'ChatAgentStream schema',
          complete: 'ChatAgentComplete schema',
          tenantId: isolation.tenantId
        });
      });

      lensesRoute.get('/lm/schemas', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({
          status: 'LMStatusMsg schema',
          status_request: 'LMStatusRequest schema',
          switch: 'LMSwitchMsg schema',
          tenantId: isolation.tenantId
        });
      });

      lensesRoute.get('/config/schemas', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({
          field: 'ConfigField schema',
          schema: 'ConfigSchemaMsg schema',
          set: 'ConfigSetMsg schema',
          tenantId: isolation.tenantId
        });
      });

      lensesRoute.get('/error-codes', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({ codes: ['INVALID_REQUEST', 'NOT_FOUND', 'UNAUTHORIZED', 'INTERNAL_ERROR'], tenantId: isolation.tenantId });
      });

      app.route('/v1/lenses', lensesRoute);
    }
  };
}