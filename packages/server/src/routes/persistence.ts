import { Hono } from 'hono';
import { z } from 'zod';
import { join } from 'path';
import { promises as fs } from 'fs';
import type { CapabilityRoutes, HealthStatus } from '../index';
import { persistenceManager } from '../persistence/PersistenceManager';
import { StateDeserializer } from '../persistence/StateDeserializer';
import { PersistenceOptions } from '../persistence/types';
import { getTenantIsolation } from '../tenant/isolation';
import { tenantManager } from '../tenant/TenantManager';

const saveStateSchema = z.object({
  tenantId: z.string(),
  sessionId: z.string(),
  subsystems: z.record(z.string(), z.unknown()),
  incremental: z.boolean().optional(),
  sinceVersion: z.number().optional(),
  includeSubsystems: z.array(z.string()).optional()
});

const loadStateSchema = z.object({
  tenantId: z.string(),
  sessionId: z.string(),
  incremental: z.boolean().optional(),
  sinceVersion: z.number().optional(),
  targetVersion: z.number().int().positive().optional(),
  includeSubsystems: z.array(z.string()).optional()
});

const listCheckpointsSchema = z.object({
  tenantId: z.string(),
  sessionId: z.string().optional()
});

export function createPersistenceRoutes(): CapabilityRoutes {
  return {
    async healthCheck(): Promise<HealthStatus> {
      return {
        healthy: true,
        name: 'persistence',
        message: 'Capability operational',
        timestamp: Date.now(),
      };
    },

    mount(app: Hono) {
      const persistence = new Hono();

      persistence.post('/state/save', async (c) => {
        const isolation = getTenantIsolation(c);
        const body = saveStateSchema.parse(await c.req.json());
        const options: PersistenceOptions = {
          incremental: body.incremental,
          sinceVersion: body.sinceVersion,
          includeSubsystems: body.includeSubsystems as any
        };

        try {
          const { state, metadata } = await persistenceManager.saveState(
            body.tenantId,
            body.sessionId,
            body.subsystems as any,
            options
          );
          return c.json({ state, metadata, tenantId: isolation.tenantId });
        } catch (error) {
          return c.json({ error: error instanceof Error ? error.message : 'Failed to save state' }, 500);
        }
      });

      persistence.post('/state/load', async (c) => {
        const isolation = getTenantIsolation(c);
        const body = loadStateSchema.parse(await c.req.json());
        const options: PersistenceOptions = {
          incremental: body.incremental,
          sinceVersion: body.sinceVersion,
          targetVersion: body.targetVersion,
          includeSubsystems: body.includeSubsystems as any
        };

        try {
          const state = await persistenceManager.loadState(body.tenantId, body.sessionId, options);
          if (!state) {
            return c.json({ error: 'State not found' }, 404);
          }
          return c.json({ state, tenantId: isolation.tenantId });
        } catch (error) {
          return c.json({ error: error instanceof Error ? error.message : 'Failed to load state' }, 500);
        }
      });

      persistence.get('/state/checkpoints', async (c) => {
        const isolation = getTenantIsolation(c);
        const { tenantId, sessionId } = listCheckpointsSchema.parse(c.req.query());
        const tenantDir = join(persistenceManager.config.dataDir, 'checkpoints', tenantManager.getNamespacePrefix(tenantId).replace(/:/g, '_'));

        try {
          const files = await fs.readdir(tenantDir);
          const checkpoints = files
            .filter(f => f.startsWith('checkpoint_') || f.startsWith('snapshot_'))
            .map(f => {
              const match = f.match(/(checkpoint|snapshot)_v(\d+)_(\d+)\.json/);
              return match ? {
                type: match[1]!,
                version: parseInt(match[2]!),
                timestamp: parseInt(match[3]!),
                file: f
              } : null;
            })
            .filter(Boolean)
            .sort((a, b) => b!.timestamp - a!.timestamp);

          return c.json({ checkpoints, tenantId: isolation.tenantId });
        } catch {
          return c.json({ checkpoints: [], tenantId: isolation.tenantId });
        }
      });

      persistence.get('/state/checkpoints/:version', async (c) => {
        const isolation = getTenantIsolation(c);
        const { tenantId, sessionId } = listCheckpointsSchema.parse(c.req.query());
        const version = parseInt(c.req.param('version'));

        const tenantDir = join(persistenceManager.config.dataDir, 'checkpoints', tenantManager.getNamespacePrefix(tenantId).replace(/:/g, '_'));

        try {
          const files = await fs.readdir(tenantDir);
          const checkpointFile = files.find(f => f.includes(`_v${version}_`));
          if (!checkpointFile) return c.json({ error: 'Checkpoint not found' }, 404);

          const filepath = join(tenantDir, checkpointFile);
          const data = await fs.readFile(filepath, 'utf-8');
          const targetVersion = c.req.query('targetVersion') ? parseInt(c.req.query('targetVersion')!) : undefined;
          const state = new StateDeserializer().deserialize(data, { targetVersion });
          return c.json({ state, tenantId: isolation.tenantId });
        } catch {
          return c.json({ error: 'Checkpoint not found' }, 404);
        }
      });

      persistence.post('/wal/flush', async (c) => {
        const isolation = getTenantIsolation(c);
        await persistenceManager.close();
        return c.json({ success: true, tenantId: isolation.tenantId });
      });

      app.route('/v1/persistence', persistence);
    }
  };
}