/**
 * Intent registry — unified catalog replacing UiSignals (events.ts) + Command registry (commands.ts).
 *
 * This is the single source of truth for all dispatchable actions in the UI.
 * Every palette command, keyboard shortcut, agent ui.command, and eventBus signal
 * is defined here as an Intent.
 */
import { z } from 'zod';
import {
  command,
  defineIntentCatalog,
  getIntents,
  type IntentCatalog,
  type IntentDescriptor,
  type IntentPayload,
  intent,
  intentRegistryVersion,
  signal,
} from '../framework/intent';
import { registerSurface, surfaceRegistry } from '../framework/surface';
import {
  $activeRenderer,
  $collapsedBlocks,
  $controlMode,
  $reasoningRunning,
  $runTerminations,
  $workspaceGraph,
} from '../kernel/state';
import { Announcer } from './announcer';
import { $capabilities, capabilityGate } from './capabilities';
import { recordCommandUse } from './command-history';
import { validateCommandArgs } from './command-schemas';
import { availableComposerModes, type ComposerMode } from './composer-modes';
import { exitOfflineDemo, startOfflineDemo } from './demo';
import { createDemoRunner } from './demo-runner';
import { eventBus } from './events';
import { createSignalIntents } from './intent-signals';
import { narsBackend } from './nars-backend';
import { newOutcomeId, recordOutcome } from './outcome';
import { PANEL_KINDS, panelDef } from './panel-defs';
import { submitReasoningTask, trackControlResult } from './reasoning-submit';
import { exportShareCard, selectedShareBlock, shareCardModel } from './share-card';
import { foldableSections, sectionTree } from './sections';
import {
  $config,
  $conversationLayout,
  copyPermalink,
  $panels,
  $selectedNodeIds,
  $shell,
  applyShellPreset,
  mountTestApi,
  setCollapsed,
  setConversationLayout,
} from './store';
import { SHELL_PRESETS } from './ui-shell';
import { $uiUndoDepth, undoLastUi } from './undo';
import {
  type LayoutAction,
  layoutAvailability,
  runLayoutAction,
} from './workspace-layout';
import { workspaceRenderers } from './workspace-renderer';

import {
  viewFitCmd,
  viewMinimap,
  viewPeek,
  viewLasso,
  viewTelemetry,
  overlayPinToggleCmd,
  viewTrace,
  workspaceFocusSurface,
  viewFoldAll,
  overlayCascadeCmd,
  overlayTileCmd,
  overlayPalette,
  overlayProvider,
  copyPermalinkCommand,
  shareCardCommand,
} from './intent-view-commands';

import {
  reasoningSubmit,
  reasoningStep,
  reasoningRun,
  reasoningRetract,
  reasoningRevise,
  reasoningAddGoal,
  reasoningAdjustBudget,
  reasoningAdjustProvider,
  reasoningAbort,
} from './intent-reasoning-commands';

import {
  createDemoCommands,
} from './intent-demo-commands';

import {
  composerModeCommands,
  composerPrefillCmd,
} from './intent-composer-commands';

import {
  layoutCommands,
  workspaceUndo,
} from './intent-layout-commands';

import {
  drawerCommands,
  shellCommands,
  panelCommands,
} from './intent-drawer-shell-commands';

import {
  overlayCommands,
  rendererCommands,
} from './intent-overlay-commands';

import { controlModeToggle } from './intent-control-commands';

const { demoRunning, demoQueue, playDemo, stopDemo, DEMOS } = createDemoRunner(dispatch);

const demoPlay = command(
  'demo.play',
  'Play demonstration',
  'Demos',
  (args: IntentPayload) => playDemo(String((args as any).demo ?? '')),
  {
    parse: (args: IntentPayload) => ({ demo: String((args as any).demo ?? '') }),
    available: () => true,
    keywords: 'demo demonstration narrative sequence',
  }
);

const demoStop = command('demo.stop', 'Stop demonstration', 'Demos', () => stopDemo(), {
  available: () => demoRunning.get(),
  keywords: 'demo demonstration stop cancel',
});

const demoList = command(
  'demo.list',
  'List demonstrations',
  'Demos',
  () => eventBus.emit('overlay:open', { id: 'demo-list', ref: Object.keys(DEMOS).join(', ') }),
  {
    available: () => true,
    keywords: 'demo demonstration list available',
  }
);

const demoStart = command('demo.start', 'Start offline demo', 'Demos', () => startOfflineDemo(), {
  available: () => true,
  keywords: 'demo offline guided bird animal proof',
});

const demoExit = command('demo.exit', 'Exit offline demo', 'Demos', () => exitOfflineDemo(), {
  available: () => true,
  keywords: 'demo offline exit setup provider',
});

// ===== Signal Intents (fire-and-forget, no palette entry) =====

const appError = signal(
  'app-error',
  'Application error',
  'App',
  (args: { message: string; detail?: string; error?: object }) => {
    eventBus.emit('app-error', args);
  }
);

const testResetAll = signal('test:reset-all', 'Reset all test state', 'Test', () => {
  eventBus.emit('test:reset-all');
});

const testStep = signal('test:step', 'Single engine step', 'Test', () => {
  eventBus.emit('test:step');
});

const viewFit = signal('view:fit', 'Fit view (alias)', 'View', () => {
  eventBus.emit('view:fit');
});

// ===== Static intent catalog (signals + extracted commands) =====

const staticIntents: Record<string, IntentDescriptor> = {
  ...createSignalIntents(),
  [viewFitCmd.id]: viewFitCmd,
  [viewMinimap.id]: viewMinimap,
  [viewPeek.id]: viewPeek,
  [viewLasso.id]: viewLasso,
  [viewTelemetry.id]: viewTelemetry,
  [overlayPinToggleCmd.id]: overlayPinToggleCmd,
  [overlayPalette.id]: overlayPalette,
  [overlayProvider.id]: overlayProvider,
  [viewFoldAll.id]: viewFoldAll,
  [workspaceFocusSurface.id]: workspaceFocusSurface,
  [viewTrace.id]: viewTrace,
  [overlayCascadeCmd.id]: overlayCascadeCmd,
  [overlayTileCmd.id]: overlayTileCmd,
  [controlModeToggle.id]: controlModeToggle,
  [composerPrefillCmd.id]: composerPrefillCmd,
  [reasoningSubmit.id]: reasoningSubmit,
  [reasoningStep.id]: reasoningStep,
  [reasoningRun.id]: reasoningRun,
  [reasoningRetract.id]: reasoningRetract,
  [reasoningRevise.id]: reasoningRevise,
  [reasoningAddGoal.id]: reasoningAddGoal,
  [reasoningAdjustBudget.id]: reasoningAdjustBudget,
  [reasoningAdjustProvider.id]: reasoningAdjustProvider,
  [reasoningAbort.id]: reasoningAbort,
  [demoPlay.id]: demoPlay,
  [demoStop.id]: demoStop,
  [demoList.id]: demoList,
  [demoStart.id]: demoStart,
  [demoExit.id]: demoExit,
  [copyPermalinkCommand.id]: copyPermalinkCommand,
  [shareCardCommand.id]: shareCardCommand,
  [workspaceUndo.id]: workspaceUndo,
};

export const togglePanel = (id: string): void => {
  const panels = new Map($panels.get());
  const panel = panels.get(id);
  if (!panel) return;
  if (!panel.open && !$shell.get().panels) {
    $config.set({ ...$config.get(), shellPanels: true });
  }
  panels.set(id, { ...panel, open: !panel.open });
  $panels.set(panels);
};

// The catalog merges the static/derived intents with the framework's runtime
// registry (`registerIntent`/`upsertIntent`), cached by registry version so a
// newly registered command appears without an explicit rebuild.
let intentCatalog: IntentCatalog<string, IntentDescriptor> | null = null;
let cachedVersion = -1;

function buildCatalog(): IntentCatalog<string, IntentDescriptor> {
  const allIntents: Record<string, IntentDescriptor> = {
    ...staticIntents,
    ...Object.fromEntries(rendererCommands().map((i) => [i.id, i])),
    ...Object.fromEntries(overlayCommands().map((i) => [i.id, i])),
    ...Object.fromEntries(panelCommands.map((i) => [i.id, i])),
    ...Object.fromEntries(composerModeCommands().map((i) => [i.id, i])),
    ...Object.fromEntries(drawerCommands().map((i) => [i.id, i])),
    ...Object.fromEntries(shellCommands().map((i) => [i.id, i])),
    ...Object.fromEntries(layoutCommands().map((i) => [i.id, i])),
    ...Object.fromEntries(getIntents().map((i) => [i.id, i])),
  };
  return defineIntentCatalog(allIntents);
}

export function getIntentCatalog(): IntentCatalog<string, IntentDescriptor> {
  const version = intentRegistryVersion();
  if (!intentCatalog || cachedVersion !== version) {
    intentCatalog = buildCatalog();
    cachedVersion = version;
  }
  return intentCatalog;
}

export function rebuildIntentCatalog(): void {
  intentCatalog = buildCatalog();
  cachedVersion = intentRegistryVersion();
}

export const intentAvailability = (id: string) => getIntentCatalog().availability(id);

// ===== Unified dispatch (replaces dispatchCommand + eventBus.emit) =====

let _dispatch: ((id: string, args?: IntentPayload) => boolean) | null = null;

function getDispatch(): (id: string, args?: IntentPayload) => boolean {
  if (!_dispatch) {
    _dispatch = getIntentCatalog().dispatch;
  }
  return _dispatch;
}

export function dispatch(id: string, args?: IntentPayload): boolean {
  const intent = getIntentCatalog().get(id);
  if (intent) {
    const availability = intentAvailability(id);
    if (!availability.available) {
      recordOutcome({
        id: newOutcomeId('outcome'),
        intent: id,
        status: 'refused',
        message: availability.reason ?? 'Intent unavailable',
        cause: 'intent availability gate',
        remedy: 'Enable the required capability or open a compatible view, then retry.',
      });
      return false;
    }
  }
  return getDispatch()(id, args);
}

// Re-export IntentDescriptor for back-compat
export type { IntentDescriptor } from '../framework/intent';

export { DEMOS, demoQueue, demoRunning, playDemo, stopDemo };

if (typeof window !== 'undefined') {
  mountTestApi('intents', {
    list: () => getIntentCatalog().allIntents(),
    availability: intentAvailability,
  });
  const w = window as unknown as { __testApi?: Record<string, unknown> };
  w.__testApi = {
    ...(w.__testApi ?? {}),
    dispatch: (id: string, args?: IntentPayload) => dispatch(id, args),
    intentAvailability,
  };
}
