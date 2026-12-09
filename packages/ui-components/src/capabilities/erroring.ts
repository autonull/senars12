import { z } from 'zod';
import type { Capability } from '../core/capability.js';
import { createCapability } from '../core/capability.js';

export interface ErroringConfig {
  readonly retry: RetryConfig;
  readonly fallback: FallbackConfig;
  readonly boundary: boolean;
  readonly recovery: RecoveryConfig;
}

export interface RetryConfig {
  readonly attempts: number;
  readonly delay: number;
  readonly backoff: 'exponential' | 'linear' | 'constant';
  readonly retryable: (error: Error) => boolean;
}

export interface FallbackConfig {
  readonly component?: string;
  readonly render?: (error: Error) => HTMLElement;
}

export interface RecoveryConfig {
  readonly onError: (error: Error) => void;
  readonly onRecover: () => void;
}

export interface ErroringApi {
  readonly capture: (error: Error, context?: Record<string, unknown>) => void;
  readonly recover: (error: Error) => Promise<void>;
  readonly boundary: (component: HTMLElement, fallback: HTMLElement) => HTMLElement;
  readonly retry: <T>(fn: () => Promise<T>, config?: Partial<RetryConfig>) => Promise<T>;
}

export const ErroringCapability = createCapability<ErroringConfig, ErroringApi>({
  name: 'erroring',
  version: '1.0.0',
  configSchema: z.object({
    retry: z
      .object({
        attempts: z.number().default(3),
        delay: z.number().default(1000),
        backoff: z.enum(['exponential', 'linear', 'constant']).default('exponential'),
        retryable: z.function().optional(),
      })
      .default({ attempts: 3, delay: 1000, backoff: 'exponential' }),
    fallback: z
      .object({
        component: z.string().optional(),
        render: z.function().optional(),
      })
      .optional(),
    boundary: z.boolean().default(true),
    recovery: z
      .object({
        onError: z.function().optional(),
        onRecover: z.function().optional(),
      })
      .optional(),
  }),
  defaultConfig: {
    retry: { attempts: 3, delay: 1000, backoff: 'exponential', retryable: () => true },
    fallback: {},
    boundary: true,
    recovery: { onError: () => {}, onRecover: () => {} },
  },
  api: {} as ErroringApi,
  defaultImpl: (config, emit) => ({
    capture: (error: Error, context) => emit('error', { error, context }),
    recover: async (error: Error) => emit('recover', error),
    boundary: (component, fallback) => component,
    retry: async <T>(fn: () => Promise<T>, retryConfig?: Partial<RetryConfig>) => {
      const attempts = retryConfig?.attempts ?? config.retry.attempts;
      const delay = retryConfig?.delay ?? config.retry.delay;
      const backoff = retryConfig?.backoff ?? config.retry.backoff;

      for (let i = 0; i < attempts; i++) {
        try {
          return await fn();
        } catch (error) {
          if (i === attempts - 1) throw error;
          const waitTime =
            backoff === 'exponential'
              ? delay * 2 ** i
              : backoff === 'linear'
                ? delay * (i + 1)
                : delay;
          await new Promise((r) => setTimeout(r, waitTime));
        }
      }
      throw new Error('Retry exhausted');
    },
  }),
  dependencies: [],
});
