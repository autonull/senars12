/**
 * UI-only undo stack (TODO32 §1.3). Layout, editor and selection operations may
 * be undone; committed cognitive writes never enter this stack.
 */
import { atom } from '../kernel/state';

export interface UiUndoEntry {
  readonly label: string;
  readonly undo: () => void | Promise<void>;
}

const CAP = 50;
const stack: UiUndoEntry[] = [];

export const $uiUndoDepth = atom(0);

const sync = (): void => {
  $uiUndoDepth.set(stack.length);
};

export const recordUiUndo = (label: string, undo: () => void | Promise<void>): void => {
  stack.push({ label, undo });
  if (stack.length > CAP) stack.shift();
  sync();
};

export const undoLastUi = (): string | undefined => {
  const entry = stack.pop();
  sync();
  if (!entry) return undefined;
  void entry.undo();
  return entry.label;
};

export const clearUiUndo = (): void => {
  stack.length = 0;
  sync();
};

export const uiUndoLabels = (): readonly string[] => stack.map((entry) => entry.label);
