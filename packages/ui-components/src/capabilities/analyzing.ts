import { z } from 'zod';
import type { Capability } from '../core/capability.js';
import { createCapability } from '../core/capability.js';

export interface AnalyzingConfig {
  events: EventSchema[];
  consent: boolean;
  sampling: number;
}

export interface EventSchema {
  readonly name: string;
  readonly schema: z.ZodSchema;
  readonly required?: boolean;
}

export interface AnalyzingApi {
  readonly track: (event: string, properties: Record<string, unknown>) => void;
  readonly identify: (userId: string, traits: Record<string, unknown>) => void;
  readonly page: (name: string, properties: Record<string, unknown>) => void;
  readonly flush: () => Promise<void>;
  readonly consent: (given: boolean) => void;
  readonly sampling: (rate: number) => void;
}

export const AnalyzingCapability = createCapability<AnalyzingConfig, AnalyzingApi>({
  name: 'analyzing',
  version: '1.0.0',
  configSchema: z.object({
    events: z
      .array(
        z.object({
          name: z.string(),
          schema: z.any(),
          required: z.boolean().optional(),
        })
      )
      .default([]),
    consent: z.boolean().default(false),
    sampling: z.number().min(0).max(1).default(1),
  }),
  defaultConfig: { events: [], consent: false, sampling: 1 },
  api: {} as AnalyzingApi,
  defaultImpl: (config, emit) => ({
    track: (event, properties) => {
      if (Math.random() < config.sampling) emit('track', { event, properties });
    },
    identify: (userId, traits) => emit('identify', { userId, traits }),
    page: (name, properties) => emit('page', { name, properties }),
    flush: async () => {
      emit('flush', undefined);
    },
    consent: (given) => {
      config.consent = given;
      emit('consent', given);
    },
    sampling: (rate) => {
      config.sampling = rate;
    },
  }),
  dependencies: [],
});
