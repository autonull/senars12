import type { ZodObject, ZodRawShape, ZodSchema, ZodTypeAny } from 'zod';
import { z } from 'zod';
import type { DerivedFns, Spec } from './types.js';

export { z };

export function createPropsSchema<T extends ZodRawShape>(shape: T): ZodObject<T> {
  return z.object(shape);
}

export function createStateSchema<T extends ZodRawShape>(shape: T): ZodObject<T> {
  return z.object(shape);
}

export function createEventsSchema<T extends ZodRawShape>(shape: T): ZodObject<T> {
  return z.object(shape);
}

export function createDerivedFns<T extends DerivedFns>(fns: T): T {
  return fns;
}

export function defineSpec<TProps, TState, TEvents, TDerived extends DerivedFns>({
  props,
  state,
  events,
  derived,
}: {
  props: ZodSchema<TProps>;
  state: ZodSchema<TState>;
  events: ZodSchema<TEvents>;
  derived: TDerived;
}): Spec {
  return { props, state, events, derived };
}

export function mergeSchemas<T extends ZodRawShape, U extends ZodRawShape>(
  base: ZodObject<T>,
  override: ZodObject<U>
): ZodObject<T & U> {
  return base.merge(override) as ZodObject<T & U>;
}

export function extendSchema<T extends ZodRawShape, U extends ZodRawShape>(
  base: ZodObject<T>,
  extension: U
): ZodObject<T & U> {
  return base.extend(extension) as ZodObject<T & U>;
}

export function createEnumSchema<T extends string>(values: readonly T[]): ZodSchema<T> {
  return z.enum(values as [T, ...T[]]);
}

export function createUnionSchema<T extends readonly ZodTypeAny[]>(schemas: T): ZodSchema<unknown> {
  return z.union(schemas);
}

export function createArraySchema<T extends ZodTypeAny>(itemSchema: T): ZodSchema<unknown> {
  return z.array(itemSchema);
}

export function createRecordSchema<T extends ZodTypeAny>(
  valueSchema: T
): ZodSchema<Record<string, T['_output']>> {
  return z.record(z.string(), valueSchema);
}

export function createNullableSchema<T extends ZodTypeAny>(schema: T): ZodSchema<unknown> {
  return schema.nullable();
}

export function createDefaultSchema<T extends ZodTypeAny>(
  schema: T,
  defaultValue: T['_output']
): ZodSchema<unknown> {
  const fn = () => defaultValue;
  return (schema as any).default(fn) as ZodSchema<unknown>;
}

export function createTransformSchema<T extends ZodTypeAny, U>(
  schema: T,
  transform: (value: T['_output']) => U
): ZodSchema<U> {
  return schema.transform(transform);
}

export function createRefineSchema<T extends ZodTypeAny>(
  schema: T,
  refinement: (value: T['_output']) => boolean,
  message: string
): ZodSchema<unknown> {
  return schema.refine(refinement, { message });
}

export type InferProps<T extends Spec> = T['props'] extends ZodSchema<infer P> ? P : never;
export type InferState<T extends Spec> = T['state'] extends ZodSchema<infer S> ? S : never;
export type InferEvents<T extends Spec> = T['events'] extends ZodSchema<infer E> ? E : never;
export type InferDerived<T extends Spec> = T['derived'];

export function validateProps<T extends Spec>(spec: T, props: unknown): InferProps<T> {
  return spec.props.parse(props) as InferProps<T>;
}

export function validateState<T extends Spec>(spec: T, state: unknown): InferState<T> {
  return spec.state.parse(state) as InferState<T>;
}

export function validateEvents<T extends Spec>(spec: T, events: unknown): InferEvents<T> {
  return spec.events.parse(events) as InferEvents<T>;
}

export function createComponentSchema<TProps, TState, TEvents, TDerived extends DerivedFns>({
  props,
  state,
  events,
  derived,
}: {
  props: ZodSchema<TProps>;
  state: ZodSchema<TState>;
  events: ZodSchema<TEvents>;
  derived: TDerived;
}): Spec {
  return { props, state, events, derived };
}

export type { DerivedFns, Spec } from './types.js';
