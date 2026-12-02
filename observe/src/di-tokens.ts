import { createToken } from '@senars/util/di';

/**
 * Observe service tokens.
 *
 * These resolve the dependency graph observed by the CLI commands, so a test can
 * substitute any one of them without constructing the others.
 */
export const ObserveTokens = {
  NAR: createToken<any>('NAR'),
  LMService: createToken<any>('LMService'),
  Agent: createToken<any>('Agent'),
  EpisodicMemory: createToken<any>('EpisodicMemory'),
  RlfpLearner: createToken<any>('RlfpLearner'),
  ObserveDeps: createToken<{
    nar: any;
    lmService: any;
    episodicMemory: any;
    rlfpLearner: any;
  }>('ObserveDeps'),
  ExtensionRegistry: createToken<any>('ExtensionRegistry'),
} as const;
