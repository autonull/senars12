import { CapabilityRoutes } from './index';

export const capabilities: CapabilityRoutes[] = [];

export function registerCapability(routes: CapabilityRoutes): void {
  capabilities.push(routes);
}

export async function registerBuiltinCapabilities(): Promise<void> {
  const routeFactories = await Promise.allSettled([
    import('./routes/dialogue').then(m => ({ name: 'dialogue', factory: m.createDialogueRoutes })),
    import('./routes/nar').then(m => ({ name: 'nar', factory: m.createNARRoutes })),
    import('./routes/kernel').then(m => ({ name: 'kernel', factory: m.createKernelRoutes })),
    import('./routes/memory').then(m => ({ name: 'memory', factory: m.createMemoryRoutes })),
    import('./routes/tools').then(m => ({ name: 'tools', factory: m.createToolsRoutes })),
    import('./routes/engine').then(m => ({ name: 'engine', factory: m.createEngineRoutes })),
    import('./routes/learning').then(m => ({ name: 'learning', factory: m.createLearningRoutes })),
    import('./routes/persistence').then(m => ({ name: 'persistence', factory: m.createPersistenceRoutes })),
    import('./routes/tenants').then(m => ({ name: 'tenants', factory: m.createTenantRoutes })),
    import('./routes/worlds').then(m => ({ name: 'worlds', factory: m.createWorldsRoutes })),
    import('./routes/game').then(m => ({ name: 'game', factory: m.createGameRoutes })),
    import('./routes/openapi').then(m => ({ name: 'openapi', factory: m.createOpenAPIRoutes })),
    import('./routes/metrics').then(m => ({ name: 'metrics', factory: m.createMetricsRoutes })),
    import('./routes/config').then(m => ({ name: 'config', factory: m.createConfigRoutes })),
    import('./routes/replay').then(m => ({ name: 'replay', factory: m.createReplayRoutes })),
    import('./routes/cortex').then(m => ({ name: 'cortex', factory: m.createCortexRoutes })),
    import('./routes/lenses').then(m => ({ name: 'lenses', factory: m.createLensesRoutes })),
    import('./routes/imagination').then(m => ({ name: 'imagination', factory: m.createImaginationRoutes })),
    import('./routes/federation').then(m => ({ name: 'federation', factory: m.createFederationRoutes })),
    import('./routes/focus').then(m => ({ name: 'focus', factory: m.createFocusRoutes })),
    import('./routes/economy').then(m => ({ name: 'economy', factory: m.createEconomyRoutes })),
    import('./routes/verification').then(m => ({ name: 'verification', factory: m.createVerificationRoutes })),
  ]);

  for (const result of routeFactories) {
    if (result.status === 'fulfilled') {
      try {
        const routes = result.value.factory();
        registerCapability(routes);
      } catch (error) {
        console.error(`Failed to instantiate ${result.value.name} routes:`, error);
      }
    } else {
      console.error(`Failed to import route:`, result.reason);
    }
  }
}