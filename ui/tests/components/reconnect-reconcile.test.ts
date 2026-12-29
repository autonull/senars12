import { WORKSPACE_STATE_STORAGE_KEY } from '../../src/client/core/workspace-state';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  addTaskEntry,
  clearDocumentEntries,
  documentEntryFor,
  reconcilePendingTasks,
} from '../../src/client/core/document';
import { clearActivity, recordOutcome, resolveOutcome } from '../../src/client/core/outcome';
import { $connectionState, $workspaceGraph, emptyWorkspaceGraph } from '../../src/client/core/store';
import { mountWorkspaceProjection } from '../../src/client/core/workspace-bindings';

beforeEach(() => {
  clearActivity();
  clearDocumentEntries();
  localStorage.removeItem(WORKSPACE_STATE_STORAGE_KEY);
  $connectionState.set('disconnected');
  $workspaceGraph.set(emptyWorkspaceGraph());
});

afterEach(() => {
  clearActivity();
  clearDocumentEntries();
  localStorage.removeItem(WORKSPACE_STATE_STORAGE_KEY);
  $connectionState.set('disconnected');
  $workspaceGraph.set(emptyWorkspaceGraph());
});

describe('reconnect reconciliation', () => {
  it('resolves pending tasks against terminal outcomes and marks unknown ones with a retry', () => {
    recordOutcome({ id: 'out-1', intent: 'reasoning.submit', status: 'pending', message: 'pending' });
    addTaskEntry({ id: 'task-1', taskType: 'belief', text: '<a --> b>.', correlationId: 'out-1' });
    addTaskEntry({ id: 'task-2', taskType: 'belief', text: '<c --> d>.', correlationId: 'out-missing' });
    resolveOutcome('out-1', {
      status: 'refused',
      message: 'Gate refused',
      remedy: 'Revise the premise.',
    });

    expect(reconcilePendingTasks()).toBe(2);
    expect(documentEntryFor('task-1')).toMatchObject({
      status: 'refused',
      reason: 'Gate refused',
      remedy: 'Revise the premise.',
    });
    expect(documentEntryFor('task-2')).toMatchObject({
      status: 'error',
      remedy: 'Retry the submission.',
    });
  });

  it('resyncs the projection and reconciles pending entries when the socket reconnects', () => {
    recordOutcome({ id: 'out-3', intent: 'reasoning.ask', status: 'pending', message: 'pending' });
    resolveOutcome('out-3', { status: 'ok', message: 'Answered' });
    addTaskEntry({ id: 'task-3', taskType: 'question', text: '<a --> b>?', correlationId: 'out-3' });

    const unmount = mountWorkspaceProjection();
    $connectionState.set('connected');

    expect($workspaceGraph.get()).toBeDefined();
    expect(documentEntryFor('task-3')).toMatchObject({ status: 'admitted', reason: 'Answered' });
    unmount();
  });
});
