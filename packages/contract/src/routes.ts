import { coreRoutes } from './routes-core';
import { initializeRoutes } from './routes-initialize';
import { persistenceRoutes } from './routes-persistence';
import { tenantRoutes } from './routes-tenants';
import { wsRoutes } from './routes-ws';

export const routes = {
  ...coreRoutes,
  ...tenantRoutes,
  ...persistenceRoutes,
  ...initializeRoutes,
  ...wsRoutes,
} as const;

export type RouteDefinition = typeof routes[keyof typeof routes];

export function getRoute<R extends RouteDefinition>(name: keyof typeof routes): R {
  return routes[name] as R;
}
