/**
 * Unified entry point infrastructure — shared wiring, lifecycle, and CLI patterns.
 *
 * Only exports what's actually used by entry points.
 */

import type { ExtendedAgent, NAR } from '@senars/agent';
import { createLogger } from '@senars/util/logger';
import { setupGracefulShutdown } from '@senars/util/shutdown';
import { maybeStartWebUI } from './cli-utils';
import { readAppEnvConfig } from './env-config';
import { type AgentFromEnvResult, createAgentFromEnv, runAgent } from './lifecycle';

const logger = createLogger({ scope: 'entrypoint-base' });

/** Standard agent wiring result for entry points that need full bot runtime. */
export interface WiredAgent {
  agent: ExtendedAgent;
  nar: NAR;
  appConfig: Awaited<ReturnType<typeof import('../../config/index').loadConfig>>;
  profile: Awaited<ReturnType<typeof import('../../config/index').loadConfig>>['profile'];
}

/** Create the standard wired agent used by most entry points. */
export async function createWiredAgent(): Promise<WiredAgent> {
  const wired = await createAgentFromEnv();
  return {
    agent: wired.agent,
    nar: wired.nar,
    appConfig: wired.appConfig,
    profile: wired.profile,
  };
}

export { createLogger } from '@senars/util/logger';
export { runEntrypoint } from './fatal-error';
export { maybeStartWebUI };
