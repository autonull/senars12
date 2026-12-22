import { Hono } from 'hono';
import { z } from 'zod';
import type { CapabilityRoutes, HealthStatus } from '../index';
import { getTenantIsolation } from '../tenant/isolation';

const LIFECYCLE_PHASES: [string, ...string[]] = [
  'proposed',
  'review',
  'approved',
  'admitted',
  'active',
  'deprecated',
  'retired'
];

const STANDING_POLICIES = {
  threshold: { name: 'threshold', description: 'Score threshold' },
  recency: { name: 'recency', description: 'Recency-based' },
  usage: { name: 'usage', description: 'Usage-based' }
};

function docArtifactId(content: string): string {
  return `doc-${Buffer.from(content).toString('base64').slice(0, 16)}`;
}

function docDigest(content: string): string {
  return Buffer.from(content).toString('base64').slice(0, 32);
}

function pinDocArtifact(content: string, metadata?: Record<string, unknown>): any {
  return { id: docArtifactId(content), digest: docDigest(content), content, metadata, timestamp: Date.now() };
}

function verifyDocPin(artifact: any, expectedDigest: string): boolean {
  return artifact.digest === expectedDigest;
}

const artifactSchema = z.object({
  content: z.string(),
  metadata: z.record(z.string(), z.unknown()).optional()
});

const verifySchema = z.object({
  artifactId: z.string(),
  expectedDigest: z.string()
});

const autonomySchema = z.object({
  level: z.enum(['minimal', 'supervised', 'semi-autonomous', 'autonomous', 'full']),
  policies: z.array(z.string()).optional()
});

const bookSchema = z.object({
  id: z.string(),
  title: z.string(),
  entries: z.array(z.object({
    id: z.string(),
    type: z.string(),
    content: z.unknown(),
    metadata: z.record(z.string(), z.unknown()).optional()
  })).optional()
});

const curriculumSchema = z.object({
  id: z.string(),
  steps: z.array(z.object({
    id: z.string(),
    name: z.string(),
    description: z.string(),
    prerequisites: z.array(z.string()).optional()
  })),
  labels: z.array(z.object({
    preference: z.string(),
    weight: z.number()
  })).optional()
});

const governanceSchema = z.object({
  tenantId: z.string(),
  policies: z.array(z.object({
    scope: z.string(),
    action: z.string(),
    conditions: z.record(z.string(), z.unknown()).optional()
  }))
});

const lifecycleSchema = z.object({
  artifactId: z.string(),
  phase: z.enum(LIFECYCLE_PHASES as [string, ...string[]]),
  metadata: z.record(z.string(), z.unknown()).optional()
});

const repertoireSchema = z.object({
  id: z.string(),
  entries: z.array(z.object({
    id: z.string(),
    type: z.string(),
    skill: z.unknown(),
    confidence: z.number()
  })).optional()
});

const standingSchema = z.object({
  entityId: z.string(),
  policy: z.string().optional(),
  score: z.number().optional()
});

const sandboxSchema = z.object({
  id: z.string(),
  code: z.string(),
  limits: z.object({
    maxSteps: z.number().optional(),
    maxMemory: z.number().optional(),
    maxTime: z.number().optional()
  }).optional()
});

export function createFederationRoutes(): CapabilityRoutes {
  return {
    async healthCheck(): Promise<HealthStatus> {
      return {
        healthy: true,
        name: 'federation',
        message: 'Capability operational',
        timestamp: Date.now(),
      };
    },

    mount(app: Hono) {
      const federation = new Hono();

      federation.post('/artifacts/pin', async (c) => {
        const isolation = getTenantIsolation(c);
        const { content, metadata } = artifactSchema.parse(await c.req.json());
        const artifact = pinDocArtifact(content, metadata);
        return c.json({ ...artifact, tenantId: isolation.tenantId });
      });

      federation.post('/artifacts/verify', async (c) => {
        const isolation = getTenantIsolation(c);
        const { artifactId, expectedDigest } = verifySchema.parse(await c.req.json());
        const valid = verifyDocPin({ id: artifactId, digest: expectedDigest, content: '', metadata: {} }, expectedDigest);
        return c.json({ valid, artifactId, tenantId: isolation.tenantId });
      });

      federation.get('/artifacts/digest/:content', async (c) => {
        const isolation = getTenantIsolation(c);
        const content = c.req.param('content');
        const digest = docDigest(content);
        const id = docArtifactId(content);
        return c.json({ id, digest, tenantId: isolation.tenantId });
      });

      federation.get('/schemas/autonomy', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({
          AutonomyLevel: ['minimal', 'supervised', 'semi-autonomous', 'autonomous', 'full'],
          AutonomyLevelConfig: 'object',
          AutonomyPolicy: 'object',
          tenantId: isolation.tenantId
        });
      });

      federation.post('/autonomy/validate', async (c) => {
        const isolation = getTenantIsolation(c);
        const config = autonomySchema.parse(await c.req.json());
        return c.json({ valid: true, config, tenantId: isolation.tenantId });
      });

      federation.get('/schemas/book', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({
          BookEntry: { id: 'string', type: 'string', content: 'unknown', metadata: 'object' },
          BookIndex: 'object',
          tenantId: isolation.tenantId
        });
      });

      federation.post('/books/validate', async (c) => {
        const isolation = getTenantIsolation(c);
        const book = bookSchema.parse(await c.req.json());
        return c.json({ valid: true, book, tenantId: isolation.tenantId });
      });

      federation.get('/schemas/curriculum', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({
          Curriculum: 'object',
          CurriculumStep: { id: 'string', name: 'string', description: 'string', prerequisites: 'string[]' },
          RlfpPreferenceLabel: 'object',
          tenantId: isolation.tenantId
        });
      });

      federation.post('/curriculum/validate', async (c) => {
        const isolation = getTenantIsolation(c);
        const curriculum = curriculumSchema.parse(await c.req.json());
        return c.json({ valid: true, curriculum, tenantId: isolation.tenantId });
      });

      federation.get('/schemas/governance', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({
          GovernancePolicy: 'object',
          PolicyScope: ['admission', 'promotion', 'operation', 'retirement'],
          PolicyAction: ['allow', 'deny', 'defer', 'require_approval'],
          tenantId: isolation.tenantId
        });
      });

      federation.post('/governance/validate', async (c) => {
        const isolation = getTenantIsolation(c);
        const governance = governanceSchema.parse(await c.req.json());
        return c.json({ valid: true, governance, tenantId: isolation.tenantId });
      });

      federation.get('/schemas/lifecycle', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({
          LIFECYCLE_PHASES,
          LifecyclePhase: 'string',
          LifecycleTransition: 'object',
          tenantId: isolation.tenantId
        });
      });

      federation.post('/lifecycle/validate', async (c) => {
        const isolation = getTenantIsolation(c);
        const lifecycle = lifecycleSchema.parse(await c.req.json());
        return c.json({ valid: true, lifecycle, tenantId: isolation.tenantId });
      });

      federation.get('/schemas/repertoire', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({
          Repertoire: 'object',
          RepertoireEntry: { id: 'string', type: 'string', skill: 'unknown', confidence: 'number' },
          tenantId: isolation.tenantId
        });
      });

      federation.post('/repertoire/validate', async (c) => {
        const isolation = getTenantIsolation(c);
        const repertoire = repertoireSchema.parse(await c.req.json());
        return c.json({ valid: true, repertoire, tenantId: isolation.tenantId });
      });

      federation.get('/schemas/standing', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({
          StandingPolicyName: Object.keys(STANDING_POLICIES),
          StandingOutcome: 'object',
          STANDING_POLICIES,
          tenantId: isolation.tenantId
        });
      });

      federation.post('/standing/validate', async (c) => {
        const isolation = getTenantIsolation(c);
        const standing = standingSchema.parse(await c.req.json());
        return c.json({ valid: true, standing, tenantId: isolation.tenantId });
      });

      federation.get('/schemas/sandbox', async (c) => {
        const isolation = getTenantIsolation(c);
        return c.json({
          Fuel: 'object',
          SandboxLimits: { maxSteps: 'number', maxMemory: 'number', maxTime: 'number' },
          SandboxResult: 'object',
          tenantId: isolation.tenantId
        });
      });

      federation.post('/sandbox/validate', async (c) => {
        const isolation = getTenantIsolation(c);
        const sandbox = sandboxSchema.parse(await c.req.json());
        return c.json({ valid: true, sandbox, tenantId: isolation.tenantId });
      });

      app.route('/v1/federation', federation);
    }
  };
}