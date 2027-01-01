/**
 * WorkspaceState — the one Zod-validated state model for preset, globals,
 * appearance, profile, document and future layout. URL search/hash adapters
 * (`config-sync`, `workspace-address`) and persistence all read/write through
 * this module; no component owns storage keys or query parsing.
 */
import { z } from 'zod';
import { LENS_FACETS } from '../utils/lens-catalog';
import {
  BUILTIN_PROFILES,
  ConfigProfileSchema,
  type ConfigProfile,
  DEFAULT_UI_CONFIG,
  DensitySchema,
  MotionSchema,
  ThemeSchema,
  UiConfigSchema,
  type UiConfig,
} from './config-schema';
import type { WorkspaceLayout } from '../framework/layout';
import { GRAPH_LAYER_FACETS } from './graph-layer-defs';
import { publishSessionMessage } from './session-sync';

const enumOf = <T extends string>(values: readonly T[]) =>
  z.enum(values as unknown as [T, ...T[]]);

export const WorkspaceGlobalsSchema = z.object({  lens: enumOf(LENS_FACETS.ids).optional(),
  layer: enumOf(GRAPH_LAYER_FACETS.ids).optional(),
  shape: z.enum(['graph', 'table']).optional(),
  mode: z.enum(['2d', '3d']).optional(),
  fit: z.enum(['legible', 'fit']).optional(),
  filter: z.string().optional(),
});

export const DEFAULT_WORKSPACE_GLOBALS = {
  lens: 'belief',
  layer: 'both',
  shape: 'graph',
  mode: '2d',
  fit: 'legible',
  filter: 'all',
} as const;

const ParserAttemptSchema = z.object({
  parserId: z.string(),
  status: z.enum(['proposal', 'no-match', 'rejected', 'error', 'aborted', 'unavailable']),
  confidence: z.number().optional(),
  reason: z.string().optional(),
});

const TaskDocumentEntrySchema = z.object({
  kind: z.literal('task'),
  id: z.string(),
  taskType: z.enum(['belief', 'question', 'goal', 'command']),
  taskId: z.string().optional(),
  status: z.enum(['pending', 'admitted', 'refused', 'error']),
  text: z.string(),
  correlationId: z.string().optional(),
  reason: z.string().optional(),
  remedy: z.string().optional(),
});

const UnparsedDocumentEntrySchema = z.object({
  kind: z.literal('unparsed'),
  id: z.string(),
  text: z.string(),
  reason: z.string(),
  template: z.string().optional(),
  attempts: z.array(ParserAttemptSchema),
  correlationId: z.string().optional(),
  createdAt: z.number(),
});

const DraftDocumentEntrySchema = z.object({
  kind: z.literal('draft'),
  id: z.string(),
  text: z.string(),
  refs: z.array(z.string()).optional(),
  createdAt: z.number(),
});

export const WorkspaceLayoutSchema: z.ZodType<WorkspaceLayout> = z.lazy(() =>
  z.discriminatedUnion('kind', [
    z.object({
      kind: z.literal('pane'),
      id: z.string(),
      surface: z.string(),
      config: z.unknown().optional(),
    }),
    z.object({
      kind: z.literal('tabs'),
      id: z.string(),
      active: z.string(),
      children: z.array(WorkspaceLayoutSchema).min(1),
    }),
    z.object({
      kind: z.literal('split'),
      id: z.string(),
      direction: z.enum(['row', 'column']),
      sizes: z.array(z.number().finite().positive()),
      children: z.array(WorkspaceLayoutSchema).min(1),
    }),
    z.object({
      kind: z.literal('grid'),
      id: z.string(),
      columns: z.string(),
      rows: z.string(),
      areas: z.string(),
      children: z.record(z.string(), WorkspaceLayoutSchema),
    }),
  ])
);

export const PersistedLayoutSchema = z.object({
  ast: WorkspaceLayoutSchema,
  host: z.enum(['dock', 'grid', 'tabs']).optional(),
  hostState: z.unknown().optional(),
  closed: z.array(z.string()).default([]),
  updatedAt: z.number().optional(),
});

export type PersistedLayout = z.infer<typeof PersistedLayoutSchema>;

const LogicDocumentEntrySchema = z.object({
  kind: z.literal('logic'),
  id: z.string(),
  operation: z.enum(['prove', 'model', 'counterexample', 'check', 'convert']),
  ok: z.boolean(),
  engine: z.string(),
  status: z.string().optional(),
  title: z.string(),
  summary: z.string(),
  payload: z.string(),
  requestId: z.string().optional(),
  durationMs: z.number().optional(),
  createdAt: z.number(),
});

export const DocumentEntrySchema = z.discriminatedUnion('kind', [
  TaskDocumentEntrySchema,
  UnparsedDocumentEntrySchema,
  DraftDocumentEntrySchema,
  LogicDocumentEntrySchema,
]);

const OverlayBoundsSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
});

const PartialViewOptionsSchema = z.object({
  density: z.enum(['comfortable', 'compact']).optional(),
  wrap: z.boolean().optional(),
  grid: z.boolean().optional(),
  fill: z.boolean().optional(),
  legend: z.boolean().optional(),
  sortable: z.boolean().optional(),
  lineNumbers: z.boolean().optional(),
});

export const WorkspaceStateSchema = z
  .object({
    preset: z.string().min(1).optional(),
    globals: WorkspaceGlobalsSchema.default(() => ({ ...DEFAULT_WORKSPACE_GLOBALS })),
    profile: z.string().default('Default'),
    theme: ThemeSchema.optional(),
    density: DensitySchema.optional(),
    motion: MotionSchema.optional(),
    config: UiConfigSchema.default(() => DEFAULT_UI_CONFIG),
    profiles: z.array(ConfigProfileSchema).default([]),
    document: z.array(DocumentEntrySchema).default([]),
    overlayBounds: z.record(z.string(), OverlayBoundsSchema).default({}),
    layouts: z.record(z.string(), PersistedLayoutSchema).default({}),
    viewOptions: z.record(z.string(), PartialViewOptionsSchema).default({}),
  })
  .transform((state) => {
    const config = UiConfigSchema.parse({
      ...DEFAULT_UI_CONFIG,
      ...state.config,
      ...(state.theme ? { theme: state.theme } : {}),
      ...(state.density ? { density: state.density } : {}),
      ...(state.motion ? { motion: state.motion } : {}),
    });
    return {
      ...state,
      theme: config.theme,
      density: config.density,
      motion: config.motion,
      config,
    };
  });

export type WorkspaceState = z.infer<typeof WorkspaceStateSchema>;

export const DEFAULT_WORKSPACE_STATE: WorkspaceState = WorkspaceStateSchema.parse({});

export const WORKSPACE_STATE_STORAGE_KEY = 'senars.workspace.state.v1';

let workspaceStateIssue: string | null = null;

export const getWorkspaceStateIssue = (): string | null => workspaceStateIssue;

export const clearWorkspaceStateIssue = (): void => {
  workspaceStateIssue = null;
};

const storage = (): Storage | undefined => {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : undefined;
  } catch {
    return undefined;
  }
};

const reportIssue = (reason: string): string => {
  workspaceStateIssue = reason;
  return reason;
};

export interface WorkspaceStateRead {
  readonly state: WorkspaceState;
  readonly reason?: string;
}

/** Read persisted state; invalid or stale state falls back to defaults with a reason. */
export function readWorkspaceState(): WorkspaceStateRead {
  workspaceStateIssue = null;
  const store = storage();
  if (!store) return { state: DEFAULT_WORKSPACE_STATE };
  let raw: string | null;
  try {
    raw = store.getItem(WORKSPACE_STATE_STORAGE_KEY);
  } catch {
    return { state: DEFAULT_WORKSPACE_STATE };
  }
  if (!raw) return { state: DEFAULT_WORKSPACE_STATE };
  try {
    const parsed = WorkspaceStateSchema.safeParse(JSON.parse(raw));
    if (parsed.success) return { state: parsed.data };
    return {
      state: DEFAULT_WORKSPACE_STATE,
      reason: reportIssue('Stored workspace state was invalid and fell back to defaults.'),
    };
  } catch {
    return {
      state: DEFAULT_WORKSPACE_STATE,
      reason: reportIssue('Stored workspace state could not be read and fell back to defaults.'),
    };
  }
}

export function writeWorkspaceState(state: WorkspaceState): void {
  const store = storage();
  if (!store) return;
  try {
    const parsed = WorkspaceStateSchema.parse(state);
    store.setItem(WORKSPACE_STATE_STORAGE_KEY, JSON.stringify(parsed));
    publishSessionMessage('workspace-state', parsed);
  } catch {
    // Persistence is best-effort; memory remains authoritative.
  }
}

export function patchWorkspaceState(patch: Partial<WorkspaceState>): WorkspaceState {
  const current = readWorkspaceState().state;
  const next = WorkspaceStateSchema.parse({ ...current, ...patch });
  writeWorkspaceState(next);
  return next;
}

/** Remove stored state so the next load starts from preset defaults. */
export function resetWorkspaceState(): void {
  workspaceStateIssue = null;
  try {
    storage()?.removeItem(WORKSPACE_STATE_STORAGE_KEY);
  } catch {
    // Nothing to clear.
  }
}

export function loadConfig(): UiConfig {
  return readWorkspaceState().state.config;
}

export function saveConfig(config: UiConfig): void {
  patchWorkspaceState({
    config,
    theme: config.theme,
    density: config.density,
    motion: config.motion,
  });
}

export function loadProfiles(): ConfigProfile[] {
  const custom = readWorkspaceState().state.profiles;
  return [...BUILTIN_PROFILES, ...custom.filter((profile) => !profile.builtin)];
}

export function saveProfiles(profiles: ConfigProfile[]): void {
  patchWorkspaceState({ profiles: profiles.filter((profile) => !profile.builtin) });
}

export function loadActiveProfile(): string {
  return readWorkspaceState().state.profile;
}

export function saveActiveProfile(name: string): void {
  patchWorkspaceState({ profile: name });
}

export function loadPersistedDocument(): WorkspaceState['document'] {
  return readWorkspaceState().state.document;
}

export function savePersistedDocument(document: WorkspaceState['document']): void {
  patchWorkspaceState({ document });
}

export function loadPersistedOverlayBounds(): WorkspaceState['overlayBounds'] {
  return readWorkspaceState().state.overlayBounds;
}

export function savePersistedOverlayBounds(
  overlayBounds: WorkspaceState['overlayBounds']
): void {
  patchWorkspaceState({ overlayBounds });
}

export function loadPersistedLayout(presetId: string): PersistedLayout | undefined {
  return readWorkspaceState().state.layouts[presetId];
}

export function savePersistedLayout(presetId: string, layout: PersistedLayout): void {
  const state = readWorkspaceState().state;
  const next = { ...layout, updatedAt: layout.updatedAt ?? Date.now() };
  writeWorkspaceState({ ...state, layouts: { ...state.layouts, [presetId]: next } });
}

export function clearPersistedLayout(presetId: string): void {
  const state = readWorkspaceState().state;
  if (!(presetId in state.layouts)) return;
  const { [presetId]: _removed, ...layouts } = state.layouts;
  writeWorkspaceState({ ...state, layouts });
}
