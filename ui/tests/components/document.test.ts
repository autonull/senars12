import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  $documentEntries,
  addTaskEntry,
  addUnparsedEntry,
  clearDocumentEntries,
  discardUnparsedEntry,
  documentEntryFor,
  readPersistedDocument,
  reloadDocumentEntries,
  resolveTaskEntry,
  unparsedEntries,
} from '../../src/client/core/document';
import { WORKSPACE_STATE_STORAGE_KEY } from '../../src/client/core/workspace-state';

beforeEach(() => {
  clearDocumentEntries();
  localStorage.removeItem(WORKSPACE_STATE_STORAGE_KEY);
});

afterEach(() => {
  clearDocumentEntries();
  localStorage.removeItem(WORKSPACE_STATE_STORAGE_KEY);
});

describe('document turn model', () => {
  it('persists unparsed turns and reloads them with reason, template and attempts', () => {
    const entry = addUnparsedEntry({
      text: 'hello there',
      reason: 'No parser matched',
      template: '<hello --> there>.',
      attempts: [{ parserId: 'narsese', status: 'no-match' }],
      correlationId: 'out-1',
    });
    expect(unparsedEntries()).toHaveLength(1);
    expect(documentEntryFor(entry.id)?.kind).toBe('unparsed');

    const stored = JSON.parse(localStorage.getItem(WORKSPACE_STATE_STORAGE_KEY) ?? '{}');
    expect(stored.document[0]).toMatchObject({ kind: 'unparsed', text: 'hello there', correlationId: 'out-1' });

    $documentEntries.set([]);
    expect(readPersistedDocument()).toHaveLength(1);
    expect(reloadDocumentEntries()[0]).toMatchObject({
      kind: 'unparsed',
      reason: 'No parser matched',
      template: '<hello --> there>.',
    });
    expect(unparsedEntries()).toHaveLength(1);
  });

  it('discards an unparsed turn from memory and storage', () => {
    const entry = addUnparsedEntry({
      text: 'oops',
      reason: 'unparsed',
      attempts: [],
    });
    discardUnparsedEntry(entry.id);
    expect(unparsedEntries()).toHaveLength(0);
    expect(JSON.parse(localStorage.getItem(WORKSPACE_STATE_STORAGE_KEY) ?? '{}').document ?? []).toHaveLength(0);
  });

  it('does not persist a pending task and resolves it to a terminal status', () => {
    addTaskEntry({ id: 'task-1', taskType: 'belief', text: '<a --> b>.', correlationId: 'out-1' });
    expect(readPersistedDocument()).toHaveLength(0);

    resolveTaskEntry('task-1', 'admitted');
    expect(readPersistedDocument()).toEqual([
      expect.objectContaining({ id: 'task-1', status: 'admitted' }),
    ]);

    resolveTaskEntry('task-1', 'refused', { reason: 'gate refusal' });
    expect(documentEntryFor('task-1')).toMatchObject({
      kind: 'task',
      status: 'refused',
      reason: 'gate refusal',
    });
  });
});
