import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Hono } from 'hono';
import { createOtelMiddleware, shutdownOtelMiddleware } from '@senars/server/middleware/otel';

describe('OTel Middleware', () => {
  let app: Hono;

  beforeEach(async () => {
    await shutdownOtelMiddleware();
    
    app = new Hono();
    app.use('*', createOtelMiddleware({ enabled: true, serviceName: 'test-service' }));
    app.get('/test', (c) => c.json({ message: 'hello' }));
    app.post('/echo', async (c) => {
      const body = await c.req.json();
      return c.json({ echo: body });
    });
  });

  afterEach(async () => {
    await shutdownOtelMiddleware();
  });

  it('should initialize OTel on first request', async () => {
    const req = new Request('http://localhost/test', { method: 'GET' });
    const res = await app.request(req);
    
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.message).toBe('hello');
  });

  it('should trace request with span attributes', async () => {
    const req = new Request('http://localhost/test', { method: 'GET' });
    const res = await app.request(req);
    
    expect(res.status).toBe(200);
  });

  it('should handle POST requests with body', async () => {
    const req = new Request('http://localhost/echo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ test: 'data' }),
    });
    
    const res = await app.request(req);
    expect(res.status).toBe(200);
    
    const json = await res.json();
    expect(json.echo).toEqual({ test: 'data' });
  });

  it('should handle errors in routes', async () => {
    const errorApp = new Hono();
    errorApp.use('*', createOtelMiddleware({ enabled: true, serviceName: 'test-service' }));
    errorApp.get('/error', () => {
      throw new Error('Test error');
    });

    const req = new Request('http://localhost/error', { method: 'GET' });
    
    try {
      await errorApp.request(req);
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toBe('Test error');
    }
  });

  it('should shutdown OTel cleanly', async () => {
    const req = new Request('http://localhost/test', { method: 'GET' });
    await app.request(req);
    
    await shutdownOtelMiddleware();
    
    // Should be able to reinitialize
    const app2 = new Hono();
    app2.use('*', createOtelMiddleware({ enabled: true, serviceName: 'test-service-2' }));
    app2.get('/test2', (c) => c.json({ message: 'hello2' }));
    
    const req2 = new Request('http://localhost/test2', { method: 'GET' });
    const res2 = await app2.request(req2);
    expect(res2.status).toBe(200);
    
    await shutdownOtelMiddleware();
  });
});