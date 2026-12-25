import { z } from 'zod';
import { msg } from './envelope';

export const MemoryFileSchema = z.object({
  path: z.string(),
  chars: z.number(),
  content: z.string().optional(),
});
export type MemoryFileFrame = z.infer<typeof MemoryFileSchema>;

export const MemorySectionSchema = z.object({
  kind: z.enum(['system', 'channels', 'transformations', 'memory', 'experience', 'temporary']),
  label: z.string(),
  content: z.string(),
  chars: z.number(),
  truncated: z.boolean().optional(),
  reason: z.string().optional(),
});
export type ContextSectionFrame = z.infer<typeof MemorySectionSchema>;

export const MemoryListMsg = msg('memory.list', {});
export const MemoryListedMsg = msg('memory.listed', {
  files: z.array(MemoryFileSchema),
  overflow: z.boolean().default(false),
  maxChars: z.number().optional(),
  usedChars: z.number().optional(),
});
export const MemoryReadMsg = msg('memory.read', { path: z.string() });
export const MemoryContentMsg = msg('memory.content', { path: z.string(), content: z.string() });
export const MemoryWriteMsg = msg('memory.write', { path: z.string(), content: z.string() });
export const MemoryWrittenMsg = msg('memory.written', { path: z.string(), chars: z.number() });

export const ContextPreviewMsg = msg('context.preview', {});
export const ContextPreviewedMsg = msg('context.previewed', {
  sections: z.array(MemorySectionSchema),
  totalChars: z.number(),
  budget: z.number().optional(),
  truncations: z.array(z.string()).default([]),
});
