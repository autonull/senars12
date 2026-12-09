import { z } from 'zod';
import type { Capability } from '../core/capability.js';
import { createCapability } from '../core/capability.js';
import {
  createEventsSchema,
  createPropsSchema,
  createStateSchema,
  type Spec,
} from '../core/schema.js';

export interface SchemaConfig {
  readonly props: z.ZodSchema;
  readonly state: z.ZodSchema;
  readonly events: z.ZodSchema;
  readonly derived: Record<string, (...args: unknown[]) => unknown>;
}

export interface SchemaApi {
  readonly validate: <T>(
    schema: z.ZodSchema<T>,
    data: unknown
  ) => { success: boolean; data?: T; errors?: z.ZodError };
  readonly parse: <T>(schema: z.ZodSchema<T>, data: unknown) => T;
  readonly safeParse: <T>(
    schema: z.ZodSchema<T>,
    data: unknown
  ) => { success: boolean; data?: T; errors?: z.ZodError };
  readonly createSpec: (config: SchemaConfig) => Spec;
}

export const SchemaCapability = createCapability<SchemaConfig, SchemaApi>({
  name: 'schema',
  version: '1.0.0',
  configSchema: z.object({
    props: z.any(),
    state: z.any(),
    events: z.any(),
    derived: z.record(z.string(), z.function()).default({}),
  }),
  defaultConfig: { props: z.any(), state: z.any(), events: z.any(), derived: {} },
  api: {} as SchemaApi,
  defaultImpl: (config, emit) => ({
    validate: <T>(schema: z.ZodSchema<T>, data: unknown) => {
      const result = schema.safeParse(data);
      if (!result.success) emit('validationError', result.error);
      return { success: result.success, data: result.data, errors: result.error };
    },
    parse: <T>(schema: z.ZodSchema<T>, data: unknown) => schema.parse(data),
    safeParse: <T>(schema: z.ZodSchema<T>, data: unknown) => schema.safeParse(data),
    createSpec: (specConfig) => ({
      props: specConfig.props,
      state: specConfig.state,
      events: specConfig.events,
      derived: specConfig.derived,
    }),
  }),
  dependencies: [],
});
