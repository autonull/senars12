import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes } from '../index';
import {
  Focus,
  FocusBag,
  FocusTree,
  FocusScheduler,
  GameFocus,
  MetaFocus,
  createFocus,
  createFocusTree,
  createFocusScheduler,
  createGameFocus,
  createMetaFocus,
  type FocusOptions,
  type FocusStepReport,
  type FocusTask,
  type FocusTreeOptions,
  type FocusTreeRollup,
  type FocusSchedulerOptions,
  type SchedulerTickResult,
  type MetaFocusOptions,
  type TickPanelEntry,
  SchemaStore,
  runNalAB,
  seedBelief,
  induceEpisodeSchemas
} from '@senars/focus';

const focusConfigSchema = z.object({
  options: z.record(z.unknown()).optional()
});

const stepSchema = z.object({
  task: z.unknown()
});

const bagSchema = z.object({
  id: z.string(),
  capacity: z.number().optional()
});

const treeSchema = z.object({
  id: z.string(),
  options: z.record(z.unknown()).optional()
});

const schedulerSchema = z.object({
  budget: z.number(),
  options: z.record(z.unknown()).optional()
});

let focus: Focus | null = null;
const bags = new Map<string, FocusBag>();
const trees = new Map<string, FocusTree>();
const schedulers = new Map<string, FocusScheduler>();
const gameFoci = new Map<string, GameFocus>();
const metaFoci = new Map<string, MetaFocus>();
const schemaStore = new SchemaStore();

export function createFocusRoutes(): CapabilityRoutes {
  return {
    mount(app: Hono) {
      const focusRoute = new Hono();

      focusRoute.post('/initialize', async (c) => {
        const { options } = focusConfigSchema.parse(await c.req.json());
        focus = createFocus(options);
        return c.json({ status: 'initialized' });
      });

      focusRoute.post('/step', async (c) => {
        if (!focus) return c.json({ error: 'Focus not initialized' }, 400);
        const { task } = stepSchema.parse(await c.req.json());
        const report: FocusStepReport = focus.step(task);
        return c.json(report);
      });

      focusRoute.get('/state', async (c) => {
        if (!focus) return c.json({ error: 'Focus not initialized' }, 400);
        return c.json(focus.getState());
      });

      focusRoute.post('/bags', async (c) => {
        const { id, capacity } = bagSchema.parse(await c.req.json());
        const bag = new FocusBag(id, capacity);
        bags.set(id, bag);
        return c.json({ id, bag: bag.getState() });
      });

      focusRoute.get('/bags', async (c) => {
        return c.json({ bags: Array.from(bags.keys()) });
      });

      focusRoute.get('/bags/:id', async (c) => {
        const bag = bags.get(c.req.param('id'));
        if (!bag) return c.json({ error: 'Bag not found' }, 404);
        return c.json({ id: c.req.param('id'), state: bag.getState() });
      });

      focusRoute.post('/bags/:id/add', async (c) => {
        const bag = bags.get(c.req.param('id'));
        if (!bag) return c.json({ error: 'Bag not found' }, 404);
        const { concept } = await c.req.json();
        bag.add(concept);
        return c.json({ state: bag.getState() });
      });

      focusRoute.delete('/bags/:id', async (c) => {
        bags.delete(c.req.param('id'));
        return c.json({ success: true });
      });

      focusRoute.post('/trees', async (c) => {
        const { id, options } = treeSchema.parse(await c.req.json());
        const tree = createFocusTree(id, options);
        trees.set(id, tree);
        return c.json({ id, tree: tree.getState() });
      });

      focusRoute.get('/trees', async (c) => {
        return c.json({ trees: Array.from(trees.keys()) });
      });

      focusRoute.get('/trees/:id', async (c) => {
        const tree = trees.get(c.req.param('id'));
        if (!tree) return c.json({ error: 'Tree not found' }, 404);
        return c.json({ id: c.req.param('id'), state: tree.getState() });
      });

      focusRoute.get('/trees/:id/rollup', async (c) => {
        const tree = trees.get(c.req.param('id'));
        if (!tree) return c.json({ error: 'Tree not found' }, 404);
        return c.json({ rollup: tree.rollup() });
      });

      focusRoute.delete('/trees/:id', async (c) => {
        trees.delete(c.req.param('id'));
        return c.json({ success: true });
      });

      focusRoute.post('/schedulers', async (c) => {
        const { id, budget, options } = z.object({ id: z.string(), budget: z.number(), options: z.record(z.unknown()).optional() }).parse(await c.req.json());
        const scheduler = createFocusScheduler(budget, options);
        schedulers.set(id, scheduler);
        return c.json({ id });
      });

      focusRoute.post('/schedulers/:id/tick', async (c) => {
        const scheduler = schedulers.get(c.req.param('id'));
        if (!scheduler) return c.json({ error: 'Scheduler not found' }, 404);
        const result: SchedulerTickResult = scheduler.tick();
        return c.json(result);
      });

      focusRoute.get('/schedulers', async (c) => {
        return c.json({ schedulers: Array.from(schedulers.keys()) });
      });

      focusRoute.delete('/schedulers/:id', async (c) => {
        schedulers.delete(c.req.param('id'));
        return c.json({ success: true });
      });

      focusRoute.post('/game', async (c) => {
        const { id, gameSpec } = z.object({ id: z.string(), gameSpec: z.unknown() }).parse(await c.req.json());
        const gf = createGameFocus(id, gameSpec);
        gameFoci.set(id, gf);
        return c.json({ id, state: gf.getState() });
      });

      focusRoute.get('/game/:id', async (c) => {
        const gf = gameFoci.get(c.req.param('id'));
        if (!gf) return c.json({ error: 'Game focus not found' }, 404);
        return c.json({ id: c.req.param('id'), state: gf.getState() });
      });

      focusRoute.post('/meta', async (c) => {
        const { id, options } = z.object({ id: z.string(), options: z.record(z.unknown()).optional() }).parse(await c.req.json());
        const mf = createMetaFocus(id, options);
        metaFoci.set(id, mf);
        return c.json({ id, state: mf.getState() });
      });

      focusRoute.get('/meta/:id', async (c) => {
        const mf = metaFoci.get(c.req.param('id'));
        if (!mf) return c.json({ error: 'Meta focus not found' }, 404);
        return c.json({ id: c.req.param('id'), state: mf.getState() });
      });

      focusRoute.post('/schema/store', async (c) => {
        const { schema, metadata } = z.object({ schema: z.unknown(), metadata: z.record(z.unknown()).optional() }).parse(await c.req.json());
        const id = schemaStore.store(schema, metadata);
        return c.json({ id });
      });

      focusRoute.get('/schema/:id', async (c) => {
        const schema = schemaStore.get(c.req.param('id'));
        if (!schema) return c.json({ error: 'Schema not found' }, 404);
        return c.json(schema);
      });

      focusRoute.post('/nal-ab', async (c) => {
        const { premise, hypothesis } = z.object({ premise: z.unknown(), hypothesis: z.unknown() }).parse(await c.req.json());
        const result = runNalAB(premise, hypothesis);
        return c.json(result);
      });

      focusRoute.post('/belief/seed', async (c) => {
        const { belief, evidence } = z.object({ belief: z.unknown(), evidence: z.array(z.unknown()) }).parse(await c.req.json());
        const seeded = seedBelief(belief, evidence);
        return c.json(seeded);
      });

      focusRoute.post('/schema/induce', async (c) => {
        const { episodes } = z.object({ episodes: z.array(z.unknown()) }).parse(await c.req.json());
        const schemas = induceEpisodeSchemas(episodes);
        return c.json({ schemas });
      });

      app.route('/v1/focus', focusRoute);
    }
  };
}