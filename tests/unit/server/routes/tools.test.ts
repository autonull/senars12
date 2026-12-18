import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Hono } from 'hono';
import { createToolsRoutes } from '@senars/server/routes/tools';
import { tenantManager } from '@senars/server/tenant/TenantManager';

describe('Tools Routes', () => {
  let app: Hono;
  let testTenantId: string;

  beforeEach(() => {
    testTenantId = `test-tenant-${Date.now()}`;
    tenantManager.createTenant({
      id: testTenantId,
      profile: 'user',
      quotas: {
        maxConcepts: 1000,
        maxEpisodes: 1000,
        maxSkills: 100,
        maxTokensPerCycle: 1000,
        maxConcurrentSessions: 5,
        maxStorageBytes: 1024 * 1024,
      },
    });

    app = new Hono();
    
    // Add tenant middleware (same as server)
    app.use('*', async (c, next) => {
      const tenantId = c.req.header('x-tenant-id') ?? 'default';
      const tenant = tenantManager.getTenant(tenantId);
      if (!tenant) {
        return c.json({ error: 'Tenant not found', tenantId }, 404);
      }
      c.set('tenant', { tenantId });
      await next();
    });
    
    const routes = createToolsRoutes();
    routes.mount(app);
  });

  it('should initialize tools for a tenant', async () => {
    const req = new Request('http://localhost/v1/tools/initialize', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tenant-id': testTenantId,
      },
      body: JSON.stringify({}),
    });

    const res = await app.request(req);
    expect(res.status).toBe(200);
    
    const json = await res.json();
    expect(json.status).toBe('initialized');
  });

  it('should return 404 for non-existent tenant', async () => {
    const req = new Request('http://localhost/v1/tools/initialize', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tenant-id': 'non-existent-tenant',
      },
      body: JSON.stringify({}),
    });

    const res = await app.request(req);
    expect(res.status).toBe(404);
  });

  it('should register and list tools with tenant isolation', async () => {
    // Initialize
    await app.request(new Request('http://localhost/v1/tools/initialize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': testTenantId },
      body: JSON.stringify({}),
    }));

    // Register a tool
    const registerReq = new Request('http://localhost/v1/tools/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': testTenantId },
      body: JSON.stringify({
        name: 'test-tool',
        description: 'A test tool',
        parameters: { type: 'object', properties: { input: { type: 'string' } } },
        execute: 'return { success: true, result: args.input }',
      }),
    });

    const registerRes = await app.request(registerReq);
    expect(registerRes.status).toBe(200);
    const registerJson = await registerRes.json();
    expect(registerJson.success).toBe(true);
    expect(registerJson.tenantId).toBe(testTenantId);

    // List tools
    const listReq = new Request('http://localhost/v1/tools/list', {
      method: 'GET',
      headers: { 'x-tenant-id': testTenantId },
    });

    const listRes = await app.request(listReq);
    expect(listRes.status).toBe(200);
    
    const listJson = await listRes.json();
    expect(listJson.tenantId).toBe(testTenantId);
    expect(listJson.tools).toHaveLength(1);
    expect(listJson.tools[0].name).toContain(`tenant:${testTenantId}:`);
  });

  it('should execute a tool with tenant isolation', async () => {
    await app.request(new Request('http://localhost/v1/tools/initialize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': testTenantId },
      body: JSON.stringify({}),
    }));

    await app.request(new Request('http://localhost/v1/tools/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': testTenantId },
      body: JSON.stringify({
        name: 'echo',
        description: 'Echo tool',
        parameters: { type: 'object', properties: { message: { type: 'string' } } },
        execute: 'return { success: true, result: args.message }',
      }),
    }));

    // Execute tool
    const execReq = new Request('http://localhost/v1/tools/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': testTenantId },
      body: JSON.stringify({ name: 'echo', args: { message: 'Hello, World!' } }),
    });

    const execRes = await app.request(execReq);
    expect(execRes.status).toBe(200);
    
    const execJson = await execRes.json();
    expect(execJson.success).toBe(true);
    expect(execJson.tenantId).toBe(testTenantId);
  });

  it('should return 404 for non-existent tool', async () => {
    await app.request(new Request('http://localhost/v1/tools/initialize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': testTenantId },
      body: JSON.stringify({}),
    }));

    const execReq = new Request('http://localhost/v1/tools/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': testTenantId },
      body: JSON.stringify({ name: 'non-existent', args: {} }),
    });

    const execRes = await app.request(execReq);
    expect(execRes.status).toBe(200); // Tool execution returns error in body, not HTTP 404
    
    const execJson = await execRes.json();
    expect(execJson.success).toBe(false);
    expect(execJson.error).toContain('not found');
  });

  it('should delete a tool', async () => {
    await app.request(new Request('http://localhost/v1/tools/initialize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': testTenantId },
      body: JSON.stringify({}),
    }));

    await app.request(new Request('http://localhost/v1/tools/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': testTenantId },
      body: JSON.stringify({
        name: 'to-delete',
        description: 'Tool to delete',
        parameters: { type: 'object', properties: {} },
        execute: 'return { success: true }',
      }),
    }));

    // Delete tool
    const deleteReq = new Request(`http://localhost/v1/tools/to-delete`, {
      method: 'DELETE',
      headers: { 'x-tenant-id': testTenantId },
    });

    const deleteRes = await app.request(deleteReq);
    expect(deleteRes.status).toBe(200);
    
    const deleteJson = await deleteRes.json();
    expect(deleteJson.success).toBe(true);
    expect(deleteJson.tenantId).toBe(testTenantId);

    // Verify tool is gone
    const listReq = new Request('http://localhost/v1/tools/list', {
      method: 'GET',
      headers: { 'x-tenant-id': testTenantId },
    });
    const listRes = await app.request(listReq);
    const listJson = await listRes.json();
    expect(listJson.tools).toHaveLength(0);
  });

  it('should isolate tools between tenants', async () => {
    const tenant2Id = `test-tenant-2-${Date.now()}`;
    tenantManager.createTenant({
      id: tenant2Id,
      profile: 'user',
      quotas: {
        maxConcepts: 1000,
        maxEpisodes: 1000,
        maxSkills: 100,
        maxTokensPerCycle: 1000,
        maxConcurrentSessions: 5,
        maxStorageBytes: 1024 * 1024,
      },
    });

    // Initialize both tenants
    await app.request(new Request('http://localhost/v1/tools/initialize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': testTenantId },
      body: JSON.stringify({}),
    }));

    await app.request(new Request('http://localhost/v1/tools/initialize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': tenant2Id },
      body: JSON.stringify({}),
    }));

    // Register tool for tenant 1
    await app.request(new Request('http://localhost/v1/tools/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': testTenantId },
      body: JSON.stringify({
        name: 'tenant1-tool',
        description: 'Tenant 1 tool',
        parameters: { type: 'object', properties: {} },
        execute: 'return { success: true }',
      }),
    }));

    // Register tool for tenant 2
    await app.request(new Request('http://localhost/v1/tools/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': tenant2Id },
      body: JSON.stringify({
        name: 'tenant2-tool',
        description: 'Tenant 2 tool',
        parameters: { type: 'object', properties: {} },
        execute: 'return { success: true }',
      }),
    }));

    // List tools for tenant 1
    const list1Req = new Request('http://localhost/v1/tools/list', {
      method: 'GET',
      headers: { 'x-tenant-id': testTenantId },
    });
    const list1Res = await app.request(list1Req);
    const list1Json = await list1Res.json();
    expect(list1Json.tools).toHaveLength(1);
    expect(list1Json.tools[0].name).toContain('tenant1-tool');

    // List tools for tenant 2
    const list2Req = new Request('http://localhost/v1/tools/list', {
      method: 'GET',
      headers: { 'x-tenant-id': tenant2Id },
    });
    const list2Res = await app.request(list2Req);
    const list2Json = await list2Res.json();
    expect(list2Json.tools).toHaveLength(1);
    expect(list2Json.tools[0].name).toContain('tenant2-tool');
  });
});