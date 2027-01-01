/**
 * The single document turn model (TODO32 §1.5). Admitted task entries project
 * from `$workspaceGraph`; only document-owned turns (`unparsed` and `draft`)
 * live here, correlate with an Outcome by id, and persist so a reload keeps the
 * retryable turn instead of silently dropping it.
 */
import type { LogicOperation, LogicResultFrame } from '@senars/protocol/index';
import { atom } from '../kernel/state';
import { type Outcome, type OutcomeStatus, outcomeFor } from './outcome';
import type { ParserAttempt, ParserTaskType } from './parser';
import { recordUiUndo } from './undo';
import { loadPersistedDocument, savePersistedDocument } from './workspace-state';

export interface TaskDocumentEntry {
  readonly kind: 'task';
  readonly id: string;
  readonly taskType: ParserTaskType;
  readonly taskId?: string;
  readonly status: 'pending' | 'admitted' | 'refused' | 'error';
  readonly text: string;
  readonly correlationId?: string;
  readonly reason?: string;
  readonly remedy?: string;
}

export interface UnparsedDocumentEntry {
  readonly kind: 'unparsed';
  readonly id: string;
  readonly text: string;
  readonly reason: string;
  readonly template?: string;
  readonly attempts: readonly ParserAttempt[];
  readonly correlationId?: string;
  readonly createdAt: number;
}

export interface DraftDocumentEntry {
  readonly kind: 'draft';
  readonly id: string;
  readonly text: string;
  readonly refs?: readonly string[];
  readonly createdAt: number;
}

export interface LogicDocumentEntry {
  readonly kind: 'logic';
  readonly id: string;
  readonly operation: LogicOperation;
  readonly ok: boolean;
  readonly engine: string;
  readonly status?: string;
  readonly title: string;
  readonly summary: string;
  readonly payload: string;
  readonly requestId?: string;
  readonly durationMs?: number;
  readonly createdAt: number;
}

export type DocumentEntry =
  | TaskDocumentEntry
  | UnparsedDocumentEntry
  | DraftDocumentEntry
  | LogicDocumentEntry;

export const COMPOSER_DRAFT_ID = 'composer-draft';

export const $documentEntries = atom<readonly DocumentEntry[]>([]);

let entrySequence = 0;

const newEntryId = (prefix: string): string =>
  `${prefix}-${Date.now().toString(36)}-${(entrySequence++).toString(36)}`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isPersistableEntry = (value: unknown): value is DocumentEntry => {
  if (!isRecord(value) || typeof value.id !== 'string') return false;
  if (value.kind === 'unparsed')
    return typeof value.text === 'string' && typeof value.reason === 'string';
  if (value.kind === 'draft') return typeof value.text === 'string';
  if (value.kind === 'task') return typeof value.text === 'string' && value.status !== 'pending';
  if (value.kind === 'logic')
    return (
      typeof value.operation === 'string' &&
      typeof value.engine === 'string' &&
      typeof value.title === 'string' &&
      typeof value.payload === 'string' &&
      typeof value.createdAt === 'number'
    );
  return false;
};

const normalizeLoadedEntry = (entry: DocumentEntry): DocumentEntry => {
  if (entry.kind === 'task' && entry.status === 'pending') {
    return {
      ...entry,
      status: 'error',
      reason: 'Reloaded before the engine answered.',
      remedy: 'Retry the submission.',
    };
  }
  return entry;
};

export const readPersistedDocument = (): DocumentEntry[] =>
  loadPersistedDocument()
    .filter(isPersistableEntry)
    .map(normalizeLoadedEntry) as DocumentEntry[];

export const persistDocumentEntries = (
  entries: readonly DocumentEntry[] = $documentEntries.get()
): void => {
  const serializable = entries.filter(
    (entry) => !(entry.kind === 'task' && entry.status === 'pending')
  );
  // Persistence is best-effort; the in-memory document remains authoritative.
  savePersistedDocument(serializable as never);
};

const commit = (entries: readonly DocumentEntry[]): readonly DocumentEntry[] => {
  $documentEntries.set(entries);
  persistDocumentEntries(entries);
  return entries;
};

export const reloadDocumentEntries = (): readonly DocumentEntry[] => {
  const loaded = readPersistedDocument();
  $documentEntries.set(loaded);
  return loaded;
};

export const documentEntryFor = (id: string): DocumentEntry | undefined =>
  $documentEntries.get().find((entry) => entry.id === id);

export const addUnparsedEntry = (input: {
  readonly text: string;
  readonly reason: string;
  readonly attempts: readonly ParserAttempt[];
  readonly template?: string;
  readonly correlationId?: string;
}): UnparsedDocumentEntry => {
  const entry: UnparsedDocumentEntry = {
    kind: 'unparsed',
    id: newEntryId('unparsed'),
    text: input.text,
    reason: input.reason,
    template: input.template,
    attempts: input.attempts,
    correlationId: input.correlationId,
    createdAt: Date.now(),
  };
  commit([...$documentEntries.get(), entry]);
  return entry;
};

export const discardUnparsedEntry = (id: string): void => {
  commit($documentEntries.get().filter((entry) => entry.id !== id));
};

export const addDraftEntry = (text: string, refs?: readonly string[]): DraftDocumentEntry => {
  const entry: DraftDocumentEntry = {
    kind: 'draft',
    id: newEntryId('draft'),
    text,
    refs,
    createdAt: Date.now(),
  };
  commit([...$documentEntries.get(), entry]);
  return entry;
};

export const saveDraftEntry = (
  id: string,
  text: string,
  refs?: readonly string[]
): DraftDocumentEntry | undefined => {
  if (!text) {
    removeDraftEntry(id);
    return undefined;
  }
  const existing = documentEntryFor(id);
  const entry: DraftDocumentEntry = {
    kind: 'draft',
    id,
    text,
    refs,
    createdAt: existing?.kind === 'draft' ? existing.createdAt : Date.now(),
  };
  commit([...$documentEntries.get().filter((item) => item.id !== id), entry]);
  return entry;
};

export const draftEntryFor = (id: string): DraftDocumentEntry | undefined => {
  const entry = documentEntryFor(id);
  return entry?.kind === 'draft' ? entry : undefined;
};

export const removeDraftEntry = (id: string): void => {
  const entries = $documentEntries.get();
  if (!entries.some((entry) => entry.id === id)) return;
  commit(entries.filter((entry) => entry.id !== id));
};


/** Persist completed proof/model/check results as workspace blocks with provenance. */
export const saveLogicResult = (result: LogicResultFrame): LogicDocumentEntry | undefined => {
  if (!result.ok) return undefined;
  if (!['prove', 'model', 'counterexample', 'check'].includes(result.operation)) return undefined;
  const status = result.verdict?.status ?? 'ok';
  const payload = result.verdict
    ? JSON.stringify(result.verdict, null, 2)
    : (result.output ?? JSON.stringify(result, null, 2));
  const summary = result.verdict
    ? status
    : result.output
      ? result.output.slice(0, 120)
      : status;
  const entry: LogicDocumentEntry = {
    kind: 'logic',
    id: result.id ? `logic:${result.id}` : newEntryId('logic'),
    operation: result.operation,
    ok: result.ok,
    engine: result.engine,
    status,
    title: `Logic ${result.operation} · ${status}`,
    summary,
    payload,
    ...(result.id ? { requestId: result.id } : {}),
    durationMs: result.durationMs,
    createdAt: Date.now(),
  };
  return addLogicEntry(entry);
};

export const addLogicEntry = (entry: LogicDocumentEntry): LogicDocumentEntry => {
  const entries = $documentEntries.get();
  commit([...entries.filter((item) => !(item.kind === 'logic' && item.id === entry.id)), entry]);
  return entry;
};

export const restoreDocumentEntry = (entry: DocumentEntry): void => {
  commit([...$documentEntries.get().filter((item) => item.id !== entry.id), entry]);
};

export const discardEntryWithUndo = (id: string): void => {
  const entry = documentEntryFor(id);
  if (!entry) return;
  commit($documentEntries.get().filter((item) => item.id !== id));
  recordUiUndo(`Discard ${entry.kind} turn`, () => restoreDocumentEntry(entry));
};

const taskStatusForOutcome = (status: OutcomeStatus): TaskDocumentEntry['status'] =>
  status === 'ok'
    ? 'admitted'
    : status === 'refused' || status === 'unparsed'
      ? 'refused'
      : 'error';

/**
 * Resolve pending task entries against the correlated outcome log. Reloaded or
 * reconnected pending entries either adopt their recorded outcome or fail loudly
 * with a retryable remedy so nothing is left as an orphan spinner.
 */
export const reconcilePendingTasks = (
  lookupOutcome: (id: string) => Outcome | undefined = outcomeFor,
  options: { readonly markUnknownError?: boolean } = {}
): number => {
  const { markUnknownError = true } = options;
  let resolved = 0;
  for (const entry of [...$documentEntries.get()]) {
    if (entry.kind !== 'task' || entry.status !== 'pending') continue;
    const outcome = entry.correlationId ? lookupOutcome(entry.correlationId) : undefined;
    if (outcome && outcome.status !== 'pending') {
      resolveTaskEntry(entry.id, taskStatusForOutcome(outcome.status), {
        reason: outcome.message,
        remedy: outcome.remedy ?? 'Inspect the outcome and retry if needed.',
      });
      resolved += 1;
    } else if (!outcome && markUnknownError) {
      resolveTaskEntry(entry.id, 'error', {
        reason: 'No outcome was recorded before the connection was lost.',
        remedy: 'Retry the submission.',
      });
      resolved += 1;
    }
  }
  return resolved;
};

export const addTaskEntry = (input: {
  readonly id: string;
  readonly taskType: ParserTaskType;
  readonly text: string;
  readonly taskId?: string;
  readonly correlationId?: string;
}): TaskDocumentEntry => {
  const entry: TaskDocumentEntry = {
    kind: 'task',
    id: input.id,
    taskType: input.taskType,
    taskId: input.taskId,
    status: 'pending',
    text: input.text,
    correlationId: input.correlationId,
  };
  commit([...$documentEntries.get().filter((existing) => existing.id !== input.id), entry]);
  return entry;
};

export const resolveTaskEntry = (
  id: string,
  status: TaskDocumentEntry['status'],
  patch: Partial<Pick<TaskDocumentEntry, 'taskId' | 'reason' | 'remedy'>> = {}
): TaskDocumentEntry | undefined => {
  const existing = documentEntryFor(id);
  if (!existing || existing.kind !== 'task') return undefined;
  const updated: TaskDocumentEntry = { ...existing, ...patch, status };
  commit($documentEntries.get().map((entry) => (entry.id === id ? updated : entry)));
  return updated;
};

export const unparsedEntries = (): UnparsedDocumentEntry[] =>
  $documentEntries
    .get()
    .filter((entry): entry is UnparsedDocumentEntry => entry.kind === 'unparsed');

export const clearDocumentEntries = (): void => {
  commit([]);
};

if (typeof window !== 'undefined') {
  const loaded = readPersistedDocument();
  if (loaded.length > 0) $documentEntries.set(loaded);
}
