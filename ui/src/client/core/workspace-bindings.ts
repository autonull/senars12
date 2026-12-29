/**
 * The live seam between client state and the workspace substrate (§0.2). The
 * pure projection in `workspace-projection.ts` turns the chat log and the
 * attached reasoning backend's substrate — the latter itself produced by the
 * existing bridge/`GRAPH_REDUCERS` path — into `WorkspaceOps`-equivalent
 * content; this binding keeps `$workspaceGraph` in step with them, so the
 * workspace renders the real session without re-owning the graph's event
 * behavior. Session state (`focus`/`selection`/`timeCursor`) is carried across
 * re-projections because it is not event-sourced.
 */

import { coalesce } from './coalesce';
import { initConfigChangeProducer } from './config-change-producer';
import { $documentEntries, reconcilePendingTasks } from './document';
import { eventBus } from './events';
import { mettaBackend } from './metta-backend';
import { narsBackend } from './nars-backend';
import {
  $chatMessages,
  $cognitiveEvents,
  $config,
  $connectionState,
  $graphEdges,
  $graphNodes,
  $workspaceGraph,
} from './store';
import { registerBuiltinTools } from './tool-registry';
import type { WorkspaceGraph } from './workspace-graph';
import { projectWorkspace } from './workspace-projection';

/** Re-export initConfigChangeProducer for the core index. */
export { initConfigChangeProducer } from './config-change-producer';

/** Re-project current client state into `$workspaceGraph`, preserving session state. */
export function syncWorkspaceGraph(): WorkspaceGraph {
  const previous = $workspaceGraph.get();
  const next = projectWorkspace({
    messages: $chatMessages.get(),
    backends: [narsBackend, mettaBackend],
    cognitiveEvents: $cognitiveEvents.get(),
    documentEntries: $documentEntries.get(),
  });
  next.focus = previous.focus;
  next.selection = previous.selection;
  next.timeCursor = previous.timeCursor;
  $workspaceGraph.set(next);
  return next;
}

/**
 * Reconnect/refresh reconciliation: re-project the graph, resolve pending task
 * entries against the outcome log, and tell derived panels to refresh.
 */
export function resyncWorkspace(): WorkspaceGraph {
  syncWorkspaceGraph();
  reconcilePendingTasks();
  eventBus.emit('workspace:resync');
  return $workspaceGraph.get();
}

const scheduledResync = coalesce(resyncWorkspace);

/** Coalesce a reconnect/refresh burst into one repaint-aligned resync. */
export const requestWorkspaceResync = (): void => scheduledResync.schedule();

/** Keep `$workspaceGraph` in sync with chat and the engine graph; returns an unsubscribe. */
export function mountWorkspaceProjection(): () => void {
  // Initialize built-in tools; approval is intrinsic to the registry.
  registerBuiltinTools();

  // Initialize config change tracking after config is hydrated from server
  const configUnsub = $config.subscribe(() => {
    // Config is hydrated; start tracking changes
    initConfigChangeProducer();
    configUnsub();
  });

  let previousConnection = $connectionState.get();
  const connectionUnsub = $connectionState.subscribe(() => {
    const next = $connectionState.get();
    if (next === 'connected' && previousConnection !== 'connected') resyncWorkspace();
    previousConnection = next;
  });

  const unsubscribers = [
    $chatMessages.subscribe(syncWorkspaceGraph),
    $graphNodes.subscribe(syncWorkspaceGraph),
    $graphEdges.subscribe(syncWorkspaceGraph),
    $cognitiveEvents.subscribe(syncWorkspaceGraph),
    $documentEntries.subscribe(syncWorkspaceGraph),
    connectionUnsub,
  ];
  syncWorkspaceGraph();
  return () => {
    scheduledResync.cancel();
    for (const unsubscribe of unsubscribers) unsubscribe();
  };
}
