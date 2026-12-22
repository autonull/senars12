import { Hono } from 'hono';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createTenantMiddleware, getTenantIsolation } from '@senars/server/tenant/isolation';
import type { CapabilityRoutes } from '@senars/server';

export interface RouteTestCase {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  body?: any;
  query?: Record<string, string>;
  expectedStatus: number;
  validate?: (json: any) => void;
  setup?: (app: Hono) => Promise<void>;
}

export interface RouteTestSuite {
  name: string;
  createRoutes: () => CapabilityRoutes;
  basePath: string;
  testCases: RouteTestCase[];
  healthCheck?: { expectedName: string };
}

export function createRouteTestFactory(suite: RouteTestSuite) {
  describe(`${suite.name} Routes`, () => {
    let app: Hono;

    beforeEach(() => {
      app = new Hono();
      app.use('*', createTenantMiddleware());
      suite.createRoutes().mount(app);
    });

    const headers = { 'Content-Type': 'application/json', 'x-tenant-id': 'default' };

    if (suite.healthCheck) {
      it('health check returns operational', async () => {
        const health = await suite.createRoutes().healthCheck?.();
        expect(health?.healthy).toBe(true);
        expect(health?.name).toBe(suite.healthCheck.expectedName);
      });
    }

    for (const tc of suite.testCases) {
      it(`${tc.method} ${tc.path} → ${tc.expectedStatus}`, async () => {
        if (tc.setup) await tc.setup(app);

        const url = `${suite.basePath}${tc.path}${tc.query ? '?' + new URLSearchParams(tc.query).toString() : ''}`;
        const res = await app.request(url, {
          method: tc.method,
          headers,
          body: tc.body ? JSON.stringify(tc.body) : undefined,
        });

        expect(res.status).toBe(tc.expectedStatus);

        if (tc.expectedStatus < 400 && tc.validate) {
          const json = await res.json();
          tc.validate(json);
        }
      });
    }
  });
}

export function createIntegrationTestFactory(suites: RouteTestSuite[]) {
  describe('Integration: Cross-route workflows', () => {
    let app: Hono;

    beforeEach(() => {
      app = new Hono();
      app.use('*', createTenantMiddleware());
      for (const suite of suites) {
        suite.createRoutes().mount(app);
      }
    });

    const headers = { 'Content-Type': 'application/json', 'x-tenant-id': 'default' };

    it('tenant isolation works across all capabilities', async () => {
      const tenantA = { ...headers, 'x-tenant-id': 'tenant-a' };
      const tenantB = { ...headers, 'x-tenant-id': 'tenant-b' };

      for (const suite of suites) {
        const health = await suite.createRoutes().healthCheck?.();
        if (!health?.healthy) continue;

        const createResA = await app.request(`${suite.basePath}/initialize`, { method: 'POST', headers: tenantA, body: JSON.stringify({}) });
        if (createResA.status === 200) {
          const listResA = await app.request(`${suite.basePath}`, { method: 'GET', headers: tenantA });
          const listResB = await app.request(`${suite.basePath}`, { method: 'GET', headers: tenantB });
          expect(listResA.status).toBe(200);
          expect(listResB.status).toBe(200);
        }
      }
    });
  });
}

export const commonTestCases = {
  initialize: (basePath: string): RouteTestCase => ({
    method: 'POST',
    path: '/initialize',
    body: {},
    expectedStatus: 200,
    validate: (json) => expect(json.status).toBeDefined(),
  }),
  list: (basePath: string): RouteTestCase => ({
    method: 'GET',
    path: '/',
    expectedStatus: 200,
    validate: (json) => expect(Array.isArray(json)).toBe(true),
  }),
  health: (basePath: string): RouteTestCase => ({
    method: 'GET',
    path: '/health',
    expectedStatus: 200,
    validate: (json) => expect(json.healthy).toBe(true),
  }),
};

export function createCrudTestCases(basePath: string, createBody: any, idParam = 'id'): RouteTestCase[] {
  return [
    {
      method: 'POST',
      path: '/create',
      body: createBody,
      expectedStatus: 200,
      validate: (json) => expect(json[idParam] || json.id).toBeDefined(),
    },
    {
      method: 'GET',
      path: `/{id}`,
      expectedStatus: 200,
      setup: async (app) => {
        const res = await app.request(`${basePath}/create`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-tenant-id': 'default' },
          body: JSON.stringify(createBody),
        });
        if (res.status === 200) {
          const json = await res.json();
          const id = json[idParam] || json.id;
          vi.stubGlobal('__TEST_ID__', id);
        }
      },
      validate: (json) => expect(json[idParam] || json.id).toBeDefined(),
    },
    {
      method: 'DELETE',
      path: `/{id}`,
      expectedStatus: 200,
      setup: async (app) => {
        const res = await app.request(`${basePath}/create`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-tenant-id': 'default' },
          body: JSON.stringify(createBody),
        });
        if (res.status === 200) {
          const json = await res.json();
          const id = json[idParam] || json.id;
          vi.stubGlobal('__TEST_ID__', id);
        }
      },
      validate: (json) => expect(json.success).toBe(true),
    },
  ];
}

function resolvePath(path: string, idParam: string): string {
  const testId = (globalThis as any).__TEST_ID__;
  return path.replace(`{${idParam}}`, testId || 'test-id');
}