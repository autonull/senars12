import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes } from '../index';
import {
  createEconomyState,
  createEconomyStateFromEnv,
  createInitialState,
  defaultEconomyState,
  type EconomyState,
  type EconomyTask,
  type SchedulerConfig,
  type SchedulerResult,
  schedule,
  addTask,
  getTask,
  getAllTasks,
  getTasksByKind,
  getTasksForReview,
  updateTask,
  removeTask,
  getStats,
  getPickHistory,
  activateOverlay,
  deactivateOverlay,
  type FairnessCheck,
  type FairnessViolation,
  calculateTaskUtility,
  calculateTotalUtility,
  calculateVoI,
  calculateDetailedVoI,
  rankByVoI,
  rankTasksByUtility,
  selectByVoI,
  type VoIBreakdown,
  type VoIContext,
  applyAging,
  calculateAgedPriority,
  getAgingPolicyForKind,
  isStale,
  metareason,
  type GeneratedSuccessor,
  type SuccessorContext,
  generateSuccessors,
  calculateMetareasoningBudget,
  evaluateMetareasoningOutcome,
  applyOverlays,
  calculateEffectiveWeight,
  createOverlay,
  createLearningOverlay,
  createMaintenanceOverlay,
  createExplorationOverlay,
  createCrisisOverlay,
  createTimePressureOverlay,
  getBuiltinOverlays,
  getDriveContribution,
  mergeOverlays,
  DEFAULT_DRIVES,
  type Drive,
  type DriveType,
  setSeed
} from '@senars/economy';

const economyStateSchema = z.object({
  tasks: z.array(z.unknown()).optional(),
  config: z.record(z.unknown()).optional()
});

const taskSchema = z.object({
  id: z.string().optional(),
  kind: z.string(),
  priority: z.number(),
  utility: z.number().optional(),
  cost: z.number().optional(),
  deadline: z.number().optional(),
  metadata: z.record(z.unknown()).optional()
});

const scheduleSchema = z.object({
  budget: z.number(),
  config: z.record(z.unknown()).optional()
});

const voiSchema = z.object({
  tasks: z.array(z.unknown()),
  context: z.record(z.unknown()).optional()
});

const overlaySchema = z.object({
  type: z.enum(['learning', 'maintenance', 'exploration', 'crisis', 'time-pressure']),
  params: z.record(z.unknown()).optional()
});

let economyState: EconomyState | null = null;

export function createEconomyRoutes(): CapabilityRoutes {
  return {
    mount(app: Hono) {
      const economy = new Hono();

      economy.post('/initialize', async (c) => {
        const body = economyStateSchema.parse(await c.req.json());
        economyState = body.tasks ? createEconomyState(body.tasks, body.config) : createInitialState(body.config);
        return c.json({ status: 'initialized', stats: getStats(economyState) });
      });

      economy.get('/state', async (c) => {
        if (!economyState) return c.json({ error: 'Economy not initialized' }, 400);
        return c.json({ state: economyState, stats: getStats(economyState) });
      });

      economy.post('/reset', async (c) => {
        economyState = createInitialState();
        return c.json({ status: 'reset', stats: getStats(economyState) });
      });

      economy.post('/tasks', async (c) => {
        if (!economyState) return c.json({ error: 'Economy not initialized' }, 400);
        const task = taskSchema.parse(await c.req.json());
        const newState = addTask(economyState, task);
        economyState = newState;
        return c.json({ task: newState.tasks.find(t => t.id === task.id), stats: getStats(newState) });
      });

      economy.get('/tasks', async (c) => {
        if (!economyState) return c.json({ error: 'Economy not initialized' }, 400);
        const { kind, limit } = z.object({ kind: z.string().optional(), limit: z.number().optional() }).parse(c.req.query());
        const tasks = kind ? getTasksByKind(economyState, kind) : getAllTasks(economyState);
        return c.json({ tasks: limit ? tasks.slice(0, limit) : tasks });
      });

      economy.get('/tasks/:id', async (c) => {
        if (!economyState) return c.json({ error: 'Economy not initialized' }, 400);
        const task = getTask(economyState, c.req.param('id'));
        if (!task) return c.json({ error: 'Task not found' }, 404);
        return c.json({ task });
      });

      economy.patch('/tasks/:id', async (c) => {
        if (!economyState) return c.json({ error: 'Economy not initialized' }, 400);
        const updates = await c.req.json();
        const newState = updateTask(economyState, c.req.param('id'), updates);
        economyState = newState;
        const task = getTask(newState, c.req.param('id'));
        return c.json({ task, stats: getStats(newState) });
      });

      economy.delete('/tasks/:id', async (c) => {
        if (!economyState) return c.json({ error: 'Economy not initialized' }, 400);
        const newState = removeTask(economyState, c.req.param('id'));
        economyState = newState;
        return c.json({ success: true, stats: getStats(newState) });
      });

      economy.post('/schedule', async (c) => {
        if (!economyState) return c.json({ error: 'Economy not initialized' }, 400);
        const { budget, config } = scheduleSchema.parse(await c.req.json());
        const result: SchedulerResult = schedule(economyState, budget, config);
        return c.json(result);
      });

      economy.post('/voi', async (c) => {
        if (!economyState) return c.json({ error: 'Economy not initialized' }, 400);
        const { tasks, context } = voiSchema.parse(await c.req.json());
        const voi = calculateVoI(tasks, context);
        const detailed = calculateDetailedVoI(tasks, context);
        return c.json({ voi, breakdown: detailed });
      });

      economy.get('/stats', async (c) => {
        if (!economyState) return c.json({ error: 'Economy not initialized' }, 400);
        return c.json(getStats(economyState));
      });

      economy.get('/pick-history', async (c) => {
        if (!economyState) return c.json({ error: 'Economy not initialized' }, 400);
        const { limit } = z.object({ limit: z.number().optional() }).parse(c.req.query());
        const history = getPickHistory(economyState);
        return c.json({ history: limit ? history.slice(-limit) : history });
      });

      economy.post('/aging/apply', async (c) => {
        if (!economyState) return c.json({ error: 'Economy not initialized' }, 400);
        const newState = applyAging(economyState);
        economyState = newState;
        return c.json({ stats: getStats(newState) });
      });

      economy.post('/metareason', async (c) => {
        if (!economyState) return c.json({ error: 'Economy not initialized' }, 400);
        const { taskId, context } = z.object({ taskId: z.string(), context: z.record(z.unknown()).optional() }).parse(await c.req.json());
        const task = getTask(economyState, taskId);
        if (!task) return c.json({ error: 'Task not found' }, 404);
        const result = metareason(task, context);
        return c.json(result);
      });

      economy.post('/overlays', async (c) => {
        if (!economyState) return c.json({ error: 'Economy not initialized' }, 400);
        const { type, params } = overlaySchema.parse(await c.req.json());
        let overlay;
        switch (type) {
          case 'learning': overlay = createLearningOverlay(params); break;
          case 'maintenance': overlay = createMaintenanceOverlay(params); break;
          case 'exploration': overlay = createExplorationOverlay(params); break;
          case 'crisis': overlay = createCrisisOverlay(params); break;
          case 'time-pressure': overlay = createTimePressureOverlay(params); break;
        }
        const newState = activateOverlay(economyState, overlay!);
        economyState = newState;
        return c.json({ stats: getStats(newState) });
      });

      economy.post('/overlays/deactivate', async (c) => {
        if (!economyState) return c.json({ error: 'Economy not initialized' }, 400);
        const { overlayId } = z.object({ overlayId: z.string() }).parse(await c.req.json());
        const newState = deactivateOverlay(economyState, overlayId);
        economyState = newState;
        return c.json({ stats: getStats(newState) });
      });

      economy.get('/overlays/builtin', async (c) => {
        return c.json({ overlays: getBuiltinOverlays() });
      });

      app.route('/v1/economy', economy);
    }
  };
}