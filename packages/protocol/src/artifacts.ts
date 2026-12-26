import { z } from 'zod';
import { msg } from './envelope';

export const ArtifactFrameSchema = z.object({
  id: z.string(),
  title: z.string(),
  format: z.enum(['markdown', 'mermaid', 'narsese', 'text']),
  size: z.number().optional(),
  createdAt: z.number().optional(),
});
export type ArtifactFrame = z.infer<typeof ArtifactFrameSchema>;

export const ArtifactFormatSchema = z.enum(['markdown', 'mermaid', 'narsese', 'text']);
export type ArtifactFormat = z.infer<typeof ArtifactFormatSchema>;

export const ArtifactsListMsg = msg('artifacts.list', {});
export const ArtifactsListedMsg = msg('artifacts.listed', {
  artifacts: z.array(ArtifactFrameSchema),
});
export const ArtifactsReadMsg = msg('artifacts.read', { id: z.string() });
export const ArtifactsContentMsg = msg('artifacts.content', {
  id: z.string(),
  title: z.string(),
  format: ArtifactFormatSchema,
  content: z.string(),
});
export const ArtifactsExportMsg = msg('artifacts.export', {
  format: ArtifactFormatSchema,
  title: z.string().optional(),
});
export const ArtifactsExportedMsg = msg('artifacts.exported', {
  filename: z.string(),
  format: ArtifactFormatSchema,
  content: z.string(),
});
export const ShareCreateMsg = msg('share.create', {
  title: z.string().optional(),
  focus: z.string().optional(),
});
export const ShareCreatedMsg = msg('share.created', {
  id: z.string(),
  url: z.string(),
});
