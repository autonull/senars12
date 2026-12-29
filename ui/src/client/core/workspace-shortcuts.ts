/**
 * Workspace keyboard shortcuts. Mounted once by the Workspace shell; every key
 * dispatches the same intents and atoms as the visible controls.
 */
import type { Aspect } from '../framework/coordinates';
import { dispatch, dispatchCommand } from './commands';
import { type LayoutAction, layoutAvailability, layoutIntentId } from './workspace-layout';
import { navigationForKey } from './navigation';
import {
  $activeRenderer,
  $collapsedBlocks,
  $knowledgeAudit,
  $workspaceGraph,
  setAspect,
  setWorkspaceFocus,
} from './store';
import { send } from './ws-client';
import { $focusStack } from '../kernel/state';
import type { OverlayManager } from './overlay-manager';

const isEditableTarget = (event: KeyboardEvent): boolean =>
  event
    .composedPath()
    .some(
      (node) =>
        node instanceof HTMLElement &&
        (node.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(node.tagName))
    );

const ASPECT_KEYS: Record<string, Aspect> = {
  '1': 'neighborhood',
  '2': 'content',
  '3': 'provenance',
  '4': 'origin',
  '5': 'history',
  '6': 'ambient',
  '7': 'direct',
};

export function mountWorkspaceShortcuts(overlays?: OverlayManager): () => void {
  const onGlobalKey = (event: KeyboardEvent): void => {
    if ((event.metaKey || event.ctrlKey) && event.altKey) {
      const key = event.key.toLowerCase();
      const combos: Record<string, LayoutAction> = {
        arrowright: event.shiftKey ? 'reorder-right' : 'split-right',
        arrowleft: event.shiftKey ? 'reorder-left' : 'focus-prev',
        arrowdown: event.shiftKey ? 'tab-next' : 'split-down',
        arrowup: event.shiftKey ? 'tab-next' : 'focus-next',
        t: 'tab-next',
        m: 'maximize',
        f: 'float',
        p: 'popout',
        d: 'dock',
        w: 'close',
        o: 'reopen',
        r: 'reset',
      };
      const action = combos[key];
      if (action && layoutAvailability(action).available) {
        event.preventDefault();
        dispatch(layoutIntentId(action));
        return;
      }
    }
    if (event.metaKey || event.ctrlKey) {
      const key = event.key.toLowerCase();
      if (key === 'k') {
        event.preventDefault();
        dispatchCommand('overlay.palette');
      } else if ((key === 'z' || key === 'y') && !isEditableTarget(event)) {
        const redo = key === 'y' || event.shiftKey;
        const entry = [...$knowledgeAudit.get()]
          .reverse()
          .find((candidate) => candidate.undoable && (redo ? candidate.undone : !candidate.undone));
        if (entry) {
          event.preventDefault();
          send(
            redo
              ? { type: 'knowledge.redo', id: entry.id }
              : { type: 'knowledge.undo', id: entry.id }
          );
        }
      }
      return;
    }
    if (event.altKey && !event.metaKey && !event.ctrlKey && !isEditableTarget(event)) {
      if (event.key === 'ArrowRight' && layoutAvailability('focus-next').available) {
        event.preventDefault();
        dispatch(layoutIntentId('focus-next'));
        return;
      }
      if (event.key === 'ArrowLeft' && layoutAvailability('focus-prev').available) {
        event.preventDefault();
        dispatch(layoutIntentId('focus-prev'));
        return;
      }
    }
    if (event.altKey || overlays?.hasModal() || overlays?.containsFocus()) return;
    if (isEditableTarget(event)) return;

    if (event.key === 'Backspace' && $focusStack.canGoBack()) {
      event.preventDefault();
      $focusStack.back();
      return;
    }
    if (event.key === '/') {
      event.preventDefault();
      dispatchCommand('composer.focus');
      return;
    }
    const aspect = ASPECT_KEYS[event.key];
    if (aspect) {
      event.preventDefault();
      setAspect(aspect);
      return;
    }
    if ($activeRenderer.get() === 'graph-2d' && event.key.toLowerCase() === 'a') {
      event.preventDefault();
      dispatchCommand('graph.ask-selection');
      return;
    }
    const graph = $workspaceGraph.get();
    const target = navigationForKey(graph, event.key, graph.focus, $collapsedBlocks.get());
    if (target === undefined) return;
    event.preventDefault();
    setWorkspaceFocus(target);
  };

  const onStudioKey = (event: KeyboardEvent): void => {
    if (!(event.metaKey || event.ctrlKey)) return;
    const key = event.key.toLowerCase();
    if (key === 'e') {
      event.preventDefault();
      dispatch('studio:export');
    } else if (key === 'i') {
      event.preventDefault();
      dispatch('studio:import');
    }
  };

  window.addEventListener('keydown', onGlobalKey);
  window.addEventListener('keydown', onStudioKey);
  return () => {
    window.removeEventListener('keydown', onGlobalKey);
    window.removeEventListener('keydown', onStudioKey);
  };
}
