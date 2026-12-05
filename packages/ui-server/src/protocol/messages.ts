import { z } from 'zod';

export const ClientMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('subscribe'), payload: z.string() }),
  z.object({ type: z.literal('unsubscribe'), payload: z.string() }),
  z.object({ type: z.literal('ping'), payload: z.object({}).optional() }),
  z.object({ type: z.literal('graph:update'), payload: z.object({ model: z.unknown() }) }),
  z.object({
    type: z.literal('graph:viewport'),
    payload: z.object({ x: z.number(), y: z.number(), zoom: z.number() }),
  }),
  z.object({
    type: z.literal('workspace:action'),
    payload: z.object({ action: z.string(), params: z.record(z.string(), z.unknown()) }),
  }),
  z.object({
    type: z.literal('tool:call'),
    payload: z.object({ name: z.string(), args: z.record(z.string(), z.unknown()) }),
  }),
  z.object({
    type: z.literal('tool:approve'),
    payload: z.object({ callId: z.string(), approved: z.boolean() }),
  }),
]);

export const ServerMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('welcome'),
    payload: z.object({ clientId: z.string(), timestamp: z.number() }),
  }),
  z.object({
    type: z.literal('subscribed'),
    payload: z.object({ topic: z.string(), timestamp: z.number() }),
  }),
  z.object({
    type: z.literal('unsubscribed'),
    payload: z.object({ topic: z.string(), timestamp: z.number() }),
  }),
  z.object({ type: z.literal('pong'), payload: z.object({ timestamp: z.number() }) }),
  z.object({
    type: z.literal('graph:updated'),
    payload: z.object({ model: z.unknown(), timestamp: z.number() }),
  }),
  z.object({
    type: z.literal('graph:viewport'),
    payload: z.object({ x: z.number(), y: z.number(), zoom: z.number(), timestamp: z.number() }),
  }),
  z.object({
    type: z.literal('workspace:updated'),
    payload: z.object({ state: z.unknown(), timestamp: z.number() }),
  }),
  z.object({
    type: z.literal('tool:called'),
    payload: z.object({
      callId: z.string(),
      name: z.string(),
      args: z.record(z.string(), z.unknown()),
      timestamp: z.number(),
    }),
  }),
  z.object({
    type: z.literal('tool:result'),
    payload: z.object({ callId: z.string(), result: z.unknown(), timestamp: z.number() }),
  }),
  z.object({
    type: z.literal('tool:approval'),
    payload: z.object({
      callId: z.string(),
      name: z.string(),
      description: z.string(),
      riskLevel: z.enum(['low', 'medium', 'high']),
      timestamp: z.number(),
    }),
  }),
  z.object({
    type: z.literal('error'),
    payload: z.object({ message: z.string(), code: z.string().optional(), timestamp: z.number() }),
  }),
  z.object({
    type: z.literal('client:joined'),
    payload: z.object({ clientId: z.string(), timestamp: z.number() }),
  }),
  z.object({
    type: z.literal('client:left'),
    payload: z.object({ clientId: z.string(), timestamp: z.number() }),
  }),
]);

export type ClientMessage = z.infer<typeof ClientMessageSchema>;
export type ServerMessage = z.infer<typeof ServerMessageSchema>;

export function createMessage<T extends ServerMessage['type']>(
  type: T,
  payload: Extract<ServerMessage, { type: T }>['payload']
): ServerMessage {
  return { type, payload, timestamp: Date.now() } as ServerMessage;
}
