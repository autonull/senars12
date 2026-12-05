import { z } from 'zod';

export const GraphModelSchema = z.object({
  nodes: z.array(
    z.object({
      id: z.string(),
      label: z.string().optional(),
      position: z.object({ x: z.number(), y: z.number(), z: z.number().optional() }).optional(),
      data: z.record(z.string(), z.unknown()).optional(),
    })
  ),
  edges: z.array(
    z.object({
      id: z.string(),
      source: z.string(),
      target: z.string(),
      data: z.record(z.string(), z.unknown()).optional(),
    })
  ),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const ViewportSchema = z.object({
  x: z.number(),
  y: z.number(),
  zoom: z.number(),
  width: z.number(),
  height: z.number(),
});

export const WorkspaceStateSchema = z.object({
  activeView: z.string().optional(),
  openPanels: z.array(z.string()).optional(),
  selectedNodes: z.array(z.string()).optional(),
  history: z.array(z.unknown()).optional(),
});

export const ToolCallSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  parameters: z.record(z.string(), z.unknown()),
  riskLevel: z.enum(['low', 'medium', 'high']),
  requiresConfirmation: z.boolean(),
});

export type GraphModel = z.infer<typeof GraphModelSchema>;
export type Viewport = z.infer<typeof ViewportSchema>;
export type WorkspaceState = z.infer<typeof WorkspaceStateSchema>;
export type ToolCall = z.infer<typeof ToolCallSchema>;
