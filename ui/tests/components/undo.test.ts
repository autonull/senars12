import { WORKSPACE_STATE_STORAGE_KEY } from '../../src/client/core/workspace-state';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setCapability } from '../../src/client/core/capabilities';
import {
  addUnparsedEntry,
  clearDocumentEntries,
  discardEntryWithUndo,
  documentEntryFor,
  unparsedEntries,
} from '../../src/client/core/document';
import { dispatch, intentAvailability } from '../../src/client/core/intent-registry';
import { clearActivity, latestOutcomes } from '../../src/client/core/outcome';
import { clearUiUndo, $uiUndoDepth, recordUiUndo, uiUndoLabels, undoLastUi } from '../../src/client/core/undo';
import { applyServerMessage } from '../../src/client/core/store-bindings';
import { frames, startFakeWs, stopFakeWs } from '../framework/utils/fake-ws';

beforeEach(() => {
  clearActivity();
  clearUiUndo();
  clearDocumentEntries();
  localStorage.removeItem(WORKSPACE_STATE_STORAGE_KEY);
  setCapability('reasoning', false);
});

afterEach(() => {
  clearActivity();
  clearUiUndo();
  clearDocumentEntries();
  localStorage.removeItem(WORKSPACE_STATE_STORAGE_KEY);
  setCapability('reasoning', false);
});

describe('UI-only undo stack', () => {
  it('undoes the most recent UI operation and reports availability', () => {
    let restored = 0;
    expect(intentAvailability('workspace.undo').available).toBe(false);
    recordUiUndo('Test operation', () => {
      restored += 1;
    });
    expect($uiUndoDepth.get()).toBe(1);
    expect(intentAvailability('workspace.undo').available).toBe(true);

    expect(dispatch('workspace.undo')).toBe(true);
    expect(restored).toBe(1);
    expect($uiUndoDepth.get()).toBe(0);
    expect(uiUndoLabels()).toEqual([]);
  });

  it('restores a discarded unparsed turn through the UI undo command', () => {
    const entry = addUnparsedEntry({ text: 'hello', reason: 'unparsed', attempts: [] });
    discardEntryWithUndo(entry.id);
    expect(documentEntryFor(entry.id)).toBeUndefined();
    expect($uiUndoDepth.get()).toBe(1);

    dispatch('workspace.undo');
    expect(unparsedEntries()).toHaveLength(1);
    expect(documentEntryFor(entry.id)).toMatchObject({ text: 'hello' });
  });

  it('never records retract/revise proposals as UI undo entries', async () => {
    setCapability('reasoning', true);
    startFakeWs();
    try {
      dispatch('reasoning.retract', { nodeId: 'n1' });
      dispatch('reasoning.revise', { nodeId: 'n1', frequency: 0.8, confidence: 0.7 });

      const retractFrame = frames.find((frame) => frame.type === 'reasoning.retract');
      const reviseFrame = frames.find((frame) => frame.type === 'reasoning.revise');
      expect(retractFrame?.nodeId).toBe('n1');
      expect(reviseFrame).toMatchObject({ nodeId: 'n1', frequency: 0.8, confidence: 0.7 });
      expect(typeof retractFrame?.seqId).toBe('number');
      expect(typeof reviseFrame?.seqId).toBe('number');

      applyServerMessage({ type: 'reasoning.control.response', ok: true, seqId: retractFrame?.seqId as number });
      applyServerMessage({ type: 'reasoning.control.response', ok: true, seqId: reviseFrame?.seqId as number });
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(latestOutcomes().find((outcome) => outcome.intent === 'reasoning.retract')?.status).toBe('ok');
      expect(latestOutcomes().find((outcome) => outcome.intent === 'reasoning.revise')?.status).toBe('ok');
      expect($uiUndoDepth.get()).toBe(0);
    } finally {
      stopFakeWs();
    }
  });

  it('restores earlier UI operations in order', () => {
    const order: string[] = [];
    recordUiUndo('one', () => order.push('one'));
    recordUiUndo('two', () => order.push('two'));
    expect(undoLastUi()).toBe('two');
    expect(undoLastUi()).toBe('one');
    expect(order).toEqual(['two', 'one']);
  });
});
