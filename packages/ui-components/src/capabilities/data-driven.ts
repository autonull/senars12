import type { ZodSchema } from 'zod';
import { z } from 'zod';
import type { Capability } from '../core/capability.js';
import { createCapability } from '../core/capability.js';
import { createSignal, derived, type Signal } from '../core/signal.js';

export interface DataDrivenConfig {
  readonly schema: ZodSchema;
  readonly validateOnChange: boolean;
  readonly transform?: (data: unknown) => unknown;
  readonly defaults?: Record<string, unknown>;
}

export interface DataDrivenApi<TData = unknown> {
  readonly validate: (data: unknown) => { success: boolean; data?: TData; errors?: z.ZodError };
  readonly transform: (data: unknown) => TData;
  readonly derive: <U>(fn: (data: TData) => U) => Signal<U>;
  readonly getData: () => TData;
  readonly setData: (data: TData) => void;
  readonly reset: () => void;
}

export const DataDrivenCapability = createCapability<DataDrivenConfig, DataDrivenApi>({
  name: 'data-driven',
  version: '1.0.0',
  configSchema: z.object({
    schema: z.any(),
    validateOnChange: z.boolean().default(true),
    transform: z.function().optional(),
    defaults: z.record(z.string(), z.unknown()).optional(),
  }),
  defaultConfig: {
    schema: z.any(),
    validateOnChange: true,
  },
  api: {} as DataDrivenApi,
  defaultImpl: (config, emit) => {
    let currentData: unknown = config.defaults ?? {};
    const dataSignal = createSignal(currentData);

    const validate = (data: unknown) => {
      const result = config.schema.safeParse(data);
      if (result.success) {
        currentData = result.data;
        dataSignal.value = currentData;
        emit('dataChange', currentData);
        return { success: true, data: result.data };
      } else {
        emit('validationError', result.error);
        return { success: false, errors: result.error };
      }
    };

    const transform = (data: unknown) => {
      if (config.transform) {
        return config.transform(data);
      }
      return data;
    };

    return {
      validate,
      transform,
      derive: <U>(fn: (data: unknown) => U) => derived(() => fn(dataSignal.value)),
      getData: () => currentData,
      setData: (data: unknown) => {
        const transformed = transform(data);
        if (config.validateOnChange) {
          validate(transformed);
        } else {
          currentData = transformed;
          dataSignal.value = currentData;
          emit('dataChange', currentData);
        }
      },
      reset: () => {
        currentData = config.defaults ?? {};
        dataSignal.value = currentData;
        emit('dataChange', currentData);
      },
    };
  },
  dependencies: ['schema'],
});

export function createDataDrivenConfig<T>(
  schema: ZodSchema<T>,
  overrides: Partial<DataDrivenConfig> = {}
): DataDrivenConfig {
  return {
    schema,
    validateOnChange: true,
    ...overrides,
  };
}
