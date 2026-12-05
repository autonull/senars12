import { Hono } from "hono";
import { z } from "zod";
export declare const graphRoutes: Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
export declare const healthRoutes: Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
export declare const toolsRoutes: Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
export declare const workspaceRoutes: Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
export declare function createHandlers(): Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
export declare const projectionRoutes: Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
export declare function createProjection(): Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
export declare const ClientMessageSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
  type: z.ZodLiteral<"subscribe">;
  payload: z.ZodString;
}, z.core.$strip>, z.ZodObject<{
  type: z.ZodLiteral<"unsubscribe">;
  payload: z.ZodString;
}, z.core.$strip>, z.ZodObject<{
  type: z.ZodLiteral<"ping">;
  payload: z.ZodOptional<z.ZodObject<{}, z.core.$strip>>;
}, z.core.$strip>, z.ZodObject<{
  type: z.ZodLiteral<"graph:update">;
  payload: z.ZodObject<{
    model: z.ZodUnknown;
  }, z.core.$strip>;
}, z.core.$strip>, z.ZodObject<{
  type: z.ZodLiteral<"graph:viewport">;
  payload: z.ZodObject<{
    x: z.ZodNumber;
    y: z.ZodNumber;
    zoom: z.ZodNumber;
  }, z.core.$strip>;
}, z.core.$strip>, z.ZodObject<{
  type: z.ZodLiteral<"workspace:action">;
  payload: z.ZodObject<{
    action: z.ZodString;
    params: z.ZodRecord<z.ZodString, z.ZodUnknown>;
  }, z.core.$strip>;
}, z.core.$strip>, z.ZodObject<{
  type: z.ZodLiteral<"tool:call">;
  payload: z.ZodObject<{
    name: z.ZodString;
    args: z.ZodRecord<z.ZodString, z.ZodUnknown>;
  }, z.core.$strip>;
}, z.core.$strip>, z.ZodObject<{
  type: z.ZodLiteral<"tool:approve">;
  payload: z.ZodObject<{
    callId: z.ZodString;
    approved: z.ZodBoolean;
  }, z.core.$strip>;
}, z.core.$strip>], "type">;
export declare const ServerMessageSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
  type: z.ZodLiteral<"welcome">;
  payload: z.ZodObject<{
    clientId: z.ZodString;
    timestamp: z.ZodNumber;
  }, z.core.$strip>;
}, z.core.$strip>, z.ZodObject<{
  type: z.ZodLiteral<"subscribed">;
  payload: z.ZodObject<{
    topic: z.ZodString;
    timestamp: z.ZodNumber;
  }, z.core.$strip>;
}, z.core.$strip>, z.ZodObject<{
  type: z.ZodLiteral<"unsubscribed">;
  payload: z.ZodObject<{
    topic: z.ZodString;
    timestamp: z.ZodNumber;
  }, z.core.$strip>;
}, z.core.$strip>, z.ZodObject<{
  type: z.ZodLiteral<"pong">;
  payload: z.ZodObject<{
    timestamp: z.ZodNumber;
  }, z.core.$strip>;
}, z.core.$strip>, z.ZodObject<{
  type: z.ZodLiteral<"graph:updated">;
  payload: z.ZodObject<{
    model: z.ZodUnknown;
    timestamp: z.ZodNumber;
  }, z.core.$strip>;
}, z.core.$strip>, z.ZodObject<{
  type: z.ZodLiteral<"graph:viewport">;
  payload: z.ZodObject<{
    x: z.ZodNumber;
    y: z.ZodNumber;
    zoom: z.ZodNumber;
    timestamp: z.ZodNumber;
  }, z.core.$strip>;
}, z.core.$strip>, z.ZodObject<{
  type: z.ZodLiteral<"workspace:updated">;
  payload: z.ZodObject<{
    state: z.ZodUnknown;
    timestamp: z.ZodNumber;
  }, z.core.$strip>;
}, z.core.$strip>, z.ZodObject<{
  type: z.ZodLiteral<"tool:called">;
  payload: z.ZodObject<{
    callId: z.ZodString;
    name: z.ZodString;
    args: z.ZodRecord<z.ZodString, z.ZodUnknown>;
    timestamp: z.ZodNumber;
  }, z.core.$strip>;
}, z.core.$strip>, z.ZodObject<{
  type: z.ZodLiteral<"tool:result">;
  payload: z.ZodObject<{
    callId: z.ZodString;
    result: z.ZodUnknown;
    timestamp: z.ZodNumber;
  }, z.core.$strip>;
}, z.core.$strip>, z.ZodObject<{
  type: z.ZodLiteral<"tool:approval">;
  payload: z.ZodObject<{
    callId: z.ZodString;
    name: z.ZodString;
    description: z.ZodString;
    riskLevel: z.ZodEnum<{
      high: "high";
      low: "low";
      medium: "medium";
    }>;
    timestamp: z.ZodNumber;
  }, z.core.$strip>;
}, z.core.$strip>, z.ZodObject<{
  type: z.ZodLiteral<"error">;
  payload: z.ZodObject<{
    message: z.ZodString;
    code: z.ZodOptional<z.ZodString>;
    timestamp: z.ZodNumber;
  }, z.core.$strip>;
}, z.core.$strip>, z.ZodObject<{
  type: z.ZodLiteral<"client:joined">;
  payload: z.ZodObject<{
    clientId: z.ZodString;
    timestamp: z.ZodNumber;
  }, z.core.$strip>;
}, z.core.$strip>, z.ZodObject<{
  type: z.ZodLiteral<"client:left">;
  payload: z.ZodObject<{
    clientId: z.ZodString;
    timestamp: z.ZodNumber;
  }, z.core.$strip>;
}, z.core.$strip>], "type">;
type ClientMessage = z.infer<typeof ClientMessageSchema>;
type ServerMessage = z.infer<typeof ServerMessageSchema>;
export declare function createMessage<T extends ServerMessage['type']>(type: T, payload: Extract<ServerMessage, {
  type: T;
}>['payload']): ServerMessage;
export declare const GraphModelSchema: z.ZodObject<{
  nodes: z.ZodArray<z.ZodObject<{
    id: z.ZodString;
    label: z.ZodOptional<z.ZodString>;
    position: z.ZodOptional<z.ZodObject<{
      x: z.ZodNumber;
      y: z.ZodNumber;
      z: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strip>>;
    data: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
  }, z.core.$strip>>;
  edges: z.ZodArray<z.ZodObject<{
    id: z.ZodString;
    source: z.ZodString;
    target: z.ZodString;
    data: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
  }, z.core.$strip>>;
  metadata: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
}, z.core.$strip>;
export declare const ViewportSchema: z.ZodObject<{
  x: z.ZodNumber;
  y: z.ZodNumber;
  zoom: z.ZodNumber;
  width: z.ZodNumber;
  height: z.ZodNumber;
}, z.core.$strip>;
export declare const WorkspaceStateSchema: z.ZodObject<{
  activeView: z.ZodOptional<z.ZodString>;
  openPanels: z.ZodOptional<z.ZodArray<z.ZodString>>;
  selectedNodes: z.ZodOptional<z.ZodArray<z.ZodString>>;
  history: z.ZodOptional<z.ZodArray<z.ZodUnknown>>;
}, z.core.$strip>;
export declare const ToolCallSchema: z.ZodObject<{
  id: z.ZodString;
  name: z.ZodString;
  description: z.ZodString;
  parameters: z.ZodRecord<z.ZodString, z.ZodUnknown>;
  riskLevel: z.ZodEnum<{
    high: "high";
    low: "low";
    medium: "medium";
  }>;
  requiresConfirmation: z.ZodBoolean;
}, z.core.$strip>;
type GraphModel = z.infer<typeof GraphModelSchema>;
type Viewport = z.infer<typeof ViewportSchema>;
type WorkspaceState = z.infer<typeof WorkspaceStateSchema>;
type ToolCall = z.infer<typeof ToolCallSchema>;
declare const MessageSchema: z.ZodObject<{
  type: z.ZodString;
  payload: z.ZodUnknown;
  id: z.ZodOptional<z.ZodString>;
  timestamp: z.ZodNumber;
}, z.core.$strip>;
type Message = z.infer<typeof MessageSchema>;
export declare const websocket: Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
export declare function broadcastToTopic(topic: string, message: Message): void;
export declare function getClientCount(): number;
export declare const scenariosRoutes: Hono;
export declare function createScenarios(): Hono;
export interface ServerConfig {
  port: number;
  host: string;
  corsOrigins: string[];
  enableWebSocket: boolean;
}
export declare function createApp(config?: Partial<ServerConfig>): Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
export declare function startServer(config: ServerConfig): Promise<void>;
export { type ClientMessage, type GraphModel, type Message, MessageSchema, type ServerMessage, type ToolCall, type Viewport, type WorkspaceState };
//# sourceMappingURL=index.d.mts.map