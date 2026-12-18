import { createMiddleware } from 'hono/factory';
import { routes, type RouteDefinition } from '@senars/contract/routes';
import { z } from 'zod';

// Global flag to track middleware execution
declare global {
  var __contractValidationCalled: boolean;
}
globalThis.__contractValidationCalled = false;

export function createContractValidationMiddleware() {
  return createMiddleware(async (c, next) => {
    const match = findMatchingRoute(c.req.method, c.req.path);
    if (!match) {
      return await next();
    }

    const { routeKey, params } = match;
    const route = routes[routeKey] as RouteDefinition;

    try {
      if (route.params) {
        const paramResult = route.params.safeParse(params);
        if (!paramResult.success) {
          return c.json({ error: 'Invalid path parameters', details: paramResult.error.flatten() }, 400);
        }
      }

      if (route.query) {
        const queryObj = c.req.query() as Record<string, string>;
        const queryResult = route.query.safeParse(queryObj);
        if (!queryResult.success) {
          return c.json({ error: 'Invalid query parameters', details: queryResult.error.flatten() }, 400);
        }
      }

      if (route.request && ['post', 'put', 'patch'].includes(route.method)) {
        const body = await c.req.json().catch(() => ({}));
        const bodyResult = route.request.safeParse(body);
        if (!bodyResult.success) {
          return c.json({ error: 'Invalid request body', details: bodyResult.error.flatten() }, 400);
        }
        // Store parsed body for route handler to reuse
        c.set('validatedBody', bodyResult.data);
      }
    } catch (error) {
      return c.json({ error: 'Validation error', details: String(error) }, 400);
    }

    await next();
  });
}

function findMatchingRoute(method: string, path: string): { routeKey: keyof typeof routes; params: Record<string, string> } | null {
  const normalizedMethod = method.toLowerCase();
  const pathParts = path.split('/').filter(Boolean);

  for (const [key, route] of Object.entries(routes)) {
    if (route.method !== normalizedMethod) continue;

    const routeParts = route.path.split('/').filter(Boolean);
    if (routeParts.length !== pathParts.length) continue;

    const params: Record<string, string> = {};
    let matches = true;
    for (let i = 0; i < routeParts.length; i++) {
      if (routeParts[i].startsWith(':')) {
        const paramName = routeParts[i].slice(1);
        params[paramName] = pathParts[i];
        continue;
      }
      if (routeParts[i] !== pathParts[i]) {
        matches = false;
        break;
      }
    }
    if (matches) return { routeKey: key as keyof typeof routes, params };
  }

  return null;
}