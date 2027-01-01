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
import { eventBus } from './events';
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
  atom,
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

// ===== Signal Intents (fire-and-forget, no palette entry) =====

const graphSearch = signal('graph:search', 'Search graph', 'Graph', (query: string) => {
  eventBus.emit('graph:search', query);
});

const graphLayout = signal('graph:layout', 'Set graph layout', 'Graph', (layout: string) => {
  eventBus.emit('graph:layout', layout);
});

const graphPanTo = signal('graph:pan-to', 'Pan graph', 'Graph', (pos: { x: number; y: number }) => {
  eventBus.emit('graph:pan-to', pos);
});

const graphZoomIn = signal('graph:zoom-in', 'Zoom in', 'Graph', () => {
  eventBus.emit('graph:zoom-in');
});

const graphZoomOut = signal('graph:zoom-out', 'Zoom out', 'Graph', () => {
  eventBus.emit('graph:zoom-out');
});

const graphFit = signal('graph:fit', 'Fit view', 'Graph', () => {
  eventBus.emit('graph:fit');
});

const graphMinimapToggle = signal('graph:minimap-toggle', 'Toggle minimap', 'Graph', () => {
  eventBus.emit('graph:minimap-toggle');
});

const graphLegendToggle = signal('graph:legend-toggle', 'Toggle legend', 'Graph', () => {
  eventBus.emit('graph:legend-toggle');
});

const overlayOpen = signal(
  'overlay:open',
  'Open overlay',
  'Overlay',
  (args: { id: string; ref?: string; anchor?: HTMLElement }) => {
    eventBus.emit('overlay:open', args);
  }
);

const overlayClose = signal(
  'overlay:close',
  'Close overlay',
  'Overlay',
  (args: { id?: string } = {}) => {
    eventBus.emit('overlay:close', args);
  }
);

const overlayPin = signal(
  'overlay:pin',
  'Pin/unpin overlay',
  'Overlay',
  (args: { id: string; pinned: boolean }) => {
    eventBus.emit('overlay:pin', args);
  }
);

const overlayPinToggle = signal('overlay:pin-toggle', 'Pin/unpin top overlay', 'Overlay', () => {
  eventBus.emit('overlay:pin-toggle');
});

const overlayMinimize = signal(
  'overlay:minimize',
  'Minimize/restore overlay',
  'Overlay',
  (args: { id: string; minimize: boolean }) => {
    eventBus.emit('overlay:minimize', args);
  }
);

const overlayMaximize = signal(
  'overlay:maximize',
  'Maximize/restore overlay',
  'Overlay',
  (args: { id: string; maximize: boolean }) => {
    eventBus.emit('overlay:maximize', args);
  }
);

const overlayCascade = signal(
  'overlay:cascade',
  'Cascade windows',
  'Overlay',
  (args: { offset?: number } = {}) => {
    eventBus.emit('overlay:cascade', args);
  }
);

const overlayTile = signal('overlay:tile', 'Tile windows', 'Overlay', () => {
  eventBus.emit('overlay:tile');
});

const composerFocus = signal(
  'composer:focus',
  'Focus composer',
  'Composer',
  (args: { refs?: string[]; mode?: string } = {}) => {
    eventBus.emit('composer:focus', args);
  }
);

const composerOpen = signal(
  'composer:open',
  'Open composer',
  'Composer',
  (args: { position?: { x: number; y: number }; anchor?: string } = {}) => {
    eventBus.emit('composer:open', args);
  }
);

const composerMode = signal(
  'composer:mode',
  'Set composer mode',
  'Composer',
  (args: { mode: string }) => {
    eventBus.emit('composer:mode', args);
  }
);

const composerPrefill = signal(
  'composer:prefill',
  'Prefill composer',
  'Composer',
  (args: { content: string; mode?: string; refs?: string[]; submit?: boolean }) => {
    eventBus.emit('composer:prefill', args);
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

const appError = signal(
  'app-error',
  'Application error',
  'App',
  (args: { message: string; detail?: string; error?: object }) => {
    eventBus.emit('app-error', args);
  }
);

// ===== Command Intents (with args, validation, palette entry) =====

const togglePanel = (id: string): void => {
  const panels = new Map($panels.get());
  const panel = panels.get(id);
  if (!panel) return;
  if (!panel.open && !$shell.get().panels) {
    $config.set({ ...$config.get(), shellPanels: true });
  }
  panels.set(id, { ...panel, open: !panel.open });
  $panels.set(panels);
};

// Derived renderer commands. Availability is gated at dispatch time, so every
// renderer stays in the catalog and capability changes take effect immediately.
const rendererCommands = (): IntentDescriptor[] =>
  workspaceRenderers().map(
    (renderer): IntentDescriptor =>
      command(
        `renderer.${renderer.id}`,
        `Switch to ${renderer.label}`,
        'View',
        () => $activeRenderer.set(renderer.id),
        {
          available: () => {
            const caps = renderer.capabilities();
            return !caps.requiredCapability || capabilityGate(caps.requiredCapability);
          },
          disabledReason: renderer.capabilities().requiredCapability
            ? `Requires the ${renderer.capabilities().requiredCapability} capability`
            : undefined,
          capability: renderer.capabilities().requiredCapability,
          undo: 'ui',
          keywords: `renderer view mode ${renderer.id}`,
        }
      )
  );

// Derived overlay commands — only surfaces actually placed as overlays.
const overlayCommands = (): IntentDescriptor[] =>
  surfaceRegistry.ids
    .filter((id) => {
      const surface = surfaceRegistry.get(id);
      return (
        surface &&
        surface.placement === 'overlay' &&
        !(surface.presentation as { hiddenInPalette?: boolean } | undefined)?.hiddenInPalette &&
        surface.id !== 'palette'
      );
    })
    .map((id): IntentDescriptor => {
      const surface = surfaceRegistry.get(id)!;
      const gate = surface.capability;
      return command(
        `overlay.${surface.id}`,
        surface.title,
        'Open',
        (args) =>
          eventBus.emit('overlay:open', {
            id: surface.id,
            ...(args as { ref?: string; anchor?: HTMLElement } | undefined),
          }),
        {
          available: gate ? () => capabilityGate(gate as any) : undefined,
          keywords: `overlay panel open ${surface.id}`,
        }
      );
    });

// Panel commands
const panelCommands: IntentDescriptor[] = PANEL_KINDS.map(
  (id): IntentDescriptor =>
    command(`view.panel.${id}`, `Toggle ${panelDef(id).label}`, 'View', () => togglePanel(id), {
      keywords: `panel toggle show hide ${id}`,
    })
);

// View commands
const viewFitCmd = command('view.fit', 'Fit view', 'View', () => eventBus.emit('graph:fit'), {
  available: () => $activeRenderer.get() === 'graph-2d',
  disabledReason: 'Fit view is available in the 2D graph renderer',
  undo: 'ui',
  keywords: 'graph zoom fit',
});

const viewMinimap = command(
  'view.minimap',
  'Toggle minimap',
  'View',
  () => {
    if ($shell.get().minimap === 'off') {
      $config.set({ ...$config.get(), shellMinimap: 'open' });
      return;
    }
    eventBus.emit('graph:minimap-toggle');
  },
  {
    keywords: 'graph minimap overview',
  }
);

const viewPeek = command(
  'view.peek',
  'Toggle hover magnifier',
  'View',
  () => eventBus.emit('graph:peek-toggle'),
  {
    available: () => $activeRenderer.get() === 'graph-3d',
    keywords: 'graph magnifier lens peek',
  }
);

const viewLasso = command(
  'view.lasso',
  'Toggle lasso select',
  'View',
  () => eventBus.emit('graph:lasso-toggle'),
  {
    available: () => $activeRenderer.get() === 'graph-3d',
    keywords: 'graph lasso select scope',
  }
);

const viewTelemetry = command(
  'view.telemetry',
  'Toggle live telemetry overlay',
  'View',
  () => eventBus.emit('graph:telemetry-toggle'),
  {
    available: () => $activeRenderer.get() === 'graph-3d',
    keywords: 'graph telemetry metrics chart meter process flow',
  }
);

const overlayPinToggleCmd = command(
  'overlay.pin',
  'Pin/unpin top overlay',
  'View',
  () => eventBus.emit('overlay:pin-toggle'),
  {
    keywords: 'overlay pin float card stay open',
  }
);

const viewTrace = command(
  'view.trace',
  'Open Trace Replay',
  'View',
  () => eventBus.emit('workspace:focus-surface', { surface: 's-trace-replay' }),
  {
    keywords: 'trace replay timeline debug debugger events',
  }
);
const workspaceFocusSurface = command(
  'workspace.focus-surface',
  'Focus workspace surface',
  'View',
  (args) => {
    const surface = String((args as { surface?: unknown }).surface ?? '');
    if (surface) eventBus.emit('workspace:focus-surface', { surface });
  },
  {
    paletteHidden: true,
    parse: (args) => ({ surface: String((args as { surface?: unknown }).surface ?? '') }),
    keywords: 'workspace surface focus pane',
  }
);

const viewFoldAll = command(
  'view.fold-all',
  'Fold/unfold all sections',
  'View',
  () => {
    const sections = new Set(foldableSections(sectionTree($workspaceGraph.get())));
    const collapsed = $collapsedBlocks.get();
    const allFolded = [...sections].every((ref) => collapsed.has(ref));
    setCollapsed(allFolded ? new Set() : sections);
  },
  {
    available: () => foldableSections(sectionTree($workspaceGraph.get())).length > 0,
    keywords: 'notebook fold unfold sections collapse expand',
  }
);

const overlayCascadeCmd = command(
  'overlay.cascade',
  'Cascade windows',
  'View',
  (args: IntentPayload = {}) =>
    eventBus.emit('overlay:cascade', { offset: Number((args as any).offset ?? 30) }),
  {
    keywords: 'overlay window cascade arrange stack',
  }
);

const overlayTileCmd = command(
  'overlay.tile',
  'Tile windows',
  'View',
  () => eventBus.emit('overlay:tile'),
  {
    keywords: 'overlay window tile arrange grid',
  }
);

// The palette excludes itself from its own list, but the HUD button, the ⌘K
// shortcut and `openPalette()` still reach it through the same dispatch seam.
const overlayPalette = command(
  'overlay.palette',
  'Command palette',
  'Open',
  (args: IntentPayload = {}) =>
    eventBus.emit('overlay:open', {
      id: 'palette',
      ...(args as { ref?: string; anchor?: HTMLElement } | undefined),
    }),
  {
    paletteHidden: true,
    keywords: 'command palette shortcut',
  }
);

const overlayProvider = command(
  'overlay.provider',
  'Provider settings',
  'Open',
  () => eventBus.emit('overlay:open', { id: 'provider' }),
  {
    keywords: 'provider model lm setup credentials',
  }
);

const controlModeToggle = command(
  'control.mode.toggle',
  'Toggle control mode',
  'Control',
  () => $controlMode.set(!$controlMode.get()),
  {
    available: () => capabilityGate('reasoning'),
    disabledReason: 'Enable the Reasoning capability to expose engine controls',
    capability: 'reasoning',
    keywords: 'control mode toggle reasoning execute',
  }
);

const composerModeCommands = (): IntentDescriptor[] =>
  availableComposerModes($capabilities.get()).map(
    (mode): IntentDescriptor =>
      command(
        `composer.mode.${mode.id}`,
        `Composer: ${mode.label}`,
        'Compose',
        () => eventBus.emit('composer:mode', { mode: mode.id }),
        {
          available: () =>
            availableComposerModes($capabilities.get()).some((m) => m.id === mode.id),
          keywords: `composer mode ${mode.id} ${mode.label}`,
        }
      )
  );

const composerPrefillCmd = command(
  'composer.prefill',
  'Prefill composer',
  'Compose',
  (args: IntentPayload) =>
    eventBus.emit('composer:prefill', {
      content: String((args as any).content ?? ''),
      mode: String((args as any).mode ?? ''),
      refs: ((args as any).refs as string[] | undefined) ?? [],
      submit: Boolean((args as any).submit),
    }),
  {
    parse: (args: IntentPayload) => ({
      content: String((args as any).content ?? ''),
      mode: String((args as any).mode ?? ''),
      refs: ((args as any).refs as string[] | undefined) ?? [],
      submit: Boolean((args as any).submit),
    }),
    paletteHidden: true,
  }
);

// Reasoning commands
const reasoningAvailable = (): boolean => capabilityGate('reasoning');
const caps = () => narsBackend.caps;

const reasoningSubmit = command(
  'reasoning.submit',
  'Submit to reasoner',
  'Reasoning',
  (args: IntentPayload) =>
    void submitReasoningTask(
      {
        term: String((args as any).term ?? ''),
        mode: ((args as any).mode as 'belief' | 'goal' | 'question') ?? 'belief',
      },
      'palette'
    ),
  {
    parse: (args: IntentPayload) => ({
      term: String((args as any).term ?? ''),
      mode: ((args as any).mode as 'belief' | 'goal' | 'question') ?? 'belief',
    }),
    available: () => reasoningAvailable() && caps().canSubmit,
    disabledReason: 'Enable Reasoning and connect to a reasoning engine with submit capability.',
    capability: 'reasoning',
    keywords: 'reasoning submit belief goal question nars',
  }
);

const reasoningStep = command(
  'reasoning.step',
  'Step reasoner',
  'Reasoning',
  () => {
    $runTerminations.set([]);
    void narsBackend.control
      ?.step()
      .then((result) => $runTerminations.set(result.termination ?? []));
  },
  {
    available: () => reasoningAvailable() && caps().canStep,
    keywords: 'reasoning step inference nars',
  }
);

const reasoningRun = command(
  'reasoning.run',
  'Run reasoner',
  'Reasoning',
  () => {
    $reasoningRunning.set(true);
    $runTerminations.set([]);
    void narsBackend.control
      ?.run()
      .then((result) => $runTerminations.set(result.termination ?? []))
      .finally(() => $reasoningRunning.set(false));
  },
  {
    available: () => reasoningAvailable() && caps().canRun,
    keywords: 'reasoning run inference nars',
  }
);

const unavailableControl = (): Promise<{ ok: false; message: string }> =>
  Promise.resolve({ ok: false, message: 'No reasoning engine is attached.' });

const reasoningRetract = command(
  'reasoning.retract',
  'Retract belief',
  'Reasoning',
  (args: IntentPayload) => {
    const nodeId = String((args as any).nodeId ?? '');
    void trackControlResult(
      'reasoning.retract',
      'palette',
      () => narsBackend.control?.retract(nodeId) ?? unavailableControl(),
      `Retracted ${nodeId}`
    );
  },
  {
    parse: (args: IntentPayload) => ({ nodeId: String((args as any).nodeId ?? '') }),
    available: () => reasoningAvailable() && caps().canRetract,
    disabledReason: 'Enable Reasoning and connect to an engine that supports retraction.',
    capability: 'reasoning',
    keywords: 'reasoning retract belief remove nars',
  }
);

const reasoningRevise = command(
  'reasoning.revise',
  'Revise belief',
  'Reasoning',
  (args: IntentPayload) => {
    const nodeId = String((args as any).nodeId ?? '');
    const frequency = Number((args as any).frequency ?? 0);
    const confidence = Number((args as any).confidence ?? 0);
    void trackControlResult(
      'reasoning.revise',
      'palette',
      () => narsBackend.control?.revise(nodeId, frequency, confidence) ?? unavailableControl(),
      `Revised ${nodeId} to f=${frequency.toFixed(2)} c=${confidence.toFixed(2)}`
    );
  },
  {
    parse: (args: IntentPayload) => ({
      nodeId: String((args as any).nodeId ?? ''),
      frequency: Number((args as any).frequency ?? 0),
      confidence: Number((args as any).confidence ?? 0),
    }),
    available: () => reasoningAvailable() && caps().canRevise,
    disabledReason: 'Enable Reasoning and connect to an engine that supports revision.',
    capability: 'reasoning',
    keywords: 'reasoning revise belief truth frequency confidence nars',
  }
);

const reasoningAddGoal = command(
  'reasoning.add-goal',
  'Add goal',
  'Reasoning',
  (args: IntentPayload) => {
    const term = String((args as any).term ?? '');
    void trackControlResult(
      'reasoning.add-goal',
      'palette',
      () => narsBackend.control?.addGoal(term) ?? unavailableControl(),
      `Goal accepted: ${term}`
    );
  },
  {
    parse: (args: IntentPayload) => ({ term: String((args as any).term ?? '') }),
    available: () => reasoningAvailable() && caps().canAddGoal,
    disabledReason: 'Enable Reasoning and connect to an engine that accepts goals.',
    capability: 'reasoning',
    keywords: 'reasoning add goal nars',
  }
);

const reasoningAdjustBudget = command(
  'reasoning.adjust-budget',
  'Adjust reasoning budget',
  'Reasoning',
  (args: IntentPayload) =>
    void narsBackend.control?.adjustBudget(Number((args as any).budget ?? 0)),
  {
    parse: (args: IntentPayload) => ({ budget: Number((args as any).budget ?? 0) }),
    available: () => reasoningAvailable() && caps().canAdjustBudget,
    keywords: 'reasoning budget adjust nars',
  }
);

const reasoningAdjustProvider = command(
  'reasoning.adjust-provider',
  'Adjust LM provider for reasoning',
  'Reasoning',
  (args: IntentPayload) =>
    void narsBackend.control?.adjustProvider(String((args as any).provider ?? '')),
  {
    parse: (args: IntentPayload) => ({ provider: String((args as any).provider ?? '') }),
    available: () => reasoningAvailable() && caps().canAdjustProvider,
    keywords: 'reasoning provider lm switch nars',
  }
);

const reasoningAbort = command(
  'reasoning.abort',
  'Abort reasoning run',
  'Reasoning',
  () => void narsBackend.control?.abort(),
  {
    available: () =>
      reasoningAvailable() && caps().canAbort && $controlMode.get() && $reasoningRunning.get(),
    keywords: 'reasoning abort stop cancel nars',
  }
);

// Demo commands
const demoRunning = atom<boolean>(false);
const demoQueue = atom<Array<() => Promise<void>>>([]);

const DEMOS: Record<string, (() => Promise<void>)[]> = {
  'nars-intro': [
    async () => {
      dispatch('overlay.palette');
    },
    async () => {
      await sleep(500);
      dispatch('graph:layout', 'chronological-flow');
    },
    async () => {
      await sleep(500);
      dispatch('overlay:open', { id: 'toc' });
    },
    async () => {
      await sleep(500);
      dispatch('overlay:open', { id: 'toc' });
    },
    async () => {
      await sleep(500);
      dispatch('reasoning.run');
    },
    async () => {
      await sleep(2000);
      dispatch('reasoning.abort');
    },
  ],
  'graph-tour': [
    async () => {
      dispatch('overlay.palette');
    },
    async () => {
      await sleep(500);
      dispatch('graph:layout', 'chronological-flow');
    },
    async () => {
      await sleep(500);
      dispatch('graph:layout', 'semantic-map');
    },
    async () => {
      await sleep(500);
      dispatch('graph:layout', 'artifact-map');
    },
    async () => {
      await sleep(500);
      dispatch('graph:layout', 'source-view');
    },
    async () => {
      await sleep(500);
      dispatch('graph:layout', 'cycle');
    },
  ],
  'composer-modes': [
    async () => {
      dispatch('overlay.palette');
    },
    async () => {
      await sleep(500);
      dispatch('composer.mode.chat');
    },
    async () => {
      await sleep(500);
      dispatch('composer.mode.code');
    },
    async () => {
      await sleep(500);
      dispatch('composer.mode.nal');
    },
    async () => {
      await sleep(500);
      dispatch('composer.mode.reason');
    },
  ],
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function playDemo(name: string): Promise<void> {
  const steps = DEMOS[name];
  if (!steps) {
    console.warn(`[demo] Unknown demo: ${name}`);
    return;
  }
  demoRunning.set(true);
  demoQueue.set([...steps]);
  await runDemoSteps();
}

function stopDemo(): void {
  demoRunning.set(false);
  demoQueue.set([]);
}

async function runDemoSteps(): Promise<void> {
  while (demoRunning.get() && demoQueue.get().length > 0) {
    const step = demoQueue.get().shift();
    if (step) {
      demoQueue.set([...demoQueue.get()]);
      try {
        await step();
      } catch (e) {
        console.error('[demo] Step failed:', e);
      }
    }
    await sleep(100);
  }
  demoRunning.set(false);
}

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

const copyPermalinkCommand = command(
  'view.copy-permalink',
  'Copy link to this view',
  'View',
  async () => {
    const ok = await copyPermalink();
    Announcer.getInstance().announce(ok ? 'Link copied' : 'Copy unavailable', ok ? 'polite' : 'assertive');
  },
  { keywords: 'permalink share link url copy' }
);

const shareCardCommand = command(
  'view.share-card',
  'Export share card (PNG)',
  'View',
  async () => {
    const graph = $workspaceGraph.get();
    const block = selectedShareBlock(graph);
    if (!block) {
      Announcer.getInstance().announce('Select or focus a claim first', 'assertive');
      return;
    }
    const ok = await exportShareCard(shareCardModel(block, graph));
    Announcer.getInstance().announce(
      ok ? 'Share card exported' : 'Share card export unavailable',
      ok ? 'polite' : 'assertive'
    );
  },
  {
    availability: () => ({
      available: Boolean(selectedShareBlock($workspaceGraph.get())),
      reason: 'Select or focus a claim to export a share card.',
    }),
    keywords: 'share card png export image copy',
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

const workspaceUndo = command(
  'workspace.undo',
  'Undo UI action',
  'View',
  () => {
    undoLastUi();
  },
  {
    available: () => $uiUndoDepth.get() > 0,
    disabledReason: 'Nothing to undo.',
    keywords: 'undo ui layout editor draft selection',
  }
);

// ===== Build the intent catalog =====

// Collect all static intents
const staticIntents: Record<string, IntentDescriptor> = {
  // Signals
  [graphSearch.id]: graphSearch,
  [graphLayout.id]: graphLayout,
  [graphPanTo.id]: graphPanTo,
  [graphZoomIn.id]: graphZoomIn,
  [graphZoomOut.id]: graphZoomOut,
  [graphFit.id]: graphFit,
  [graphMinimapToggle.id]: graphMinimapToggle,
  [graphLegendToggle.id]: graphLegendToggle,
  [overlayOpen.id]: overlayOpen,
  [overlayClose.id]: overlayClose,
  [overlayPin.id]: overlayPin,
  [overlayPinToggle.id]: overlayPinToggle,
  [overlayMinimize.id]: overlayMinimize,
  [overlayMaximize.id]: overlayMaximize,
  [overlayCascade.id]: overlayCascade,
  [overlayTile.id]: overlayTile,
  [composerFocus.id]: composerFocus,
  [composerOpen.id]: composerOpen,
  [composerMode.id]: composerMode,
  [composerPrefill.id]: composerPrefill,
  [testResetAll.id]: testResetAll,
  [testStep.id]: testStep,
  [viewFit.id]: viewFit,
  [appError.id]: appError,
  // Commands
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

const drawerCommands = (): IntentDescriptor[] =>
  (
    [
      ['chat', 'Chat', 'Conversation and answers with Why?'],
      ['knowledge', 'Knowledge', 'Claims, memory, context, MeTTa'],
      ['agent', 'Agent', 'Runs, approvals, activity, replay'],
      ['operate', 'Operate', 'Components, connections, bootstrap'],
    ] as const
  ).map(([section, label, keywords]) =>
    command(
      `panel.${section}`,
      `Open ${label}`,
      'Panels',
      () => eventBus.emit('drawer:open', { section }),
      { keywords }
    )
  );

/** One palette command per registered shell preset (experimentation affordance). */
const shellCommands = (): IntentDescriptor[] =>
  SHELL_PRESETS.map((preset) =>
    command(
      `view.shell.${preset.id}`,
      `Shell: ${preset.label}`,
      'View',
      () => applyShellPreset(preset.id),
      { undo: 'ui', keywords: `interface layout chrome ${preset.id}` }
    )
  );

const layoutCommand = (
  action: LayoutAction,
  id: string,
  title: string,
  keywords: string
): IntentDescriptor =>
  command(id, title, 'Layout', () => {
    runLayoutAction(action);
  }, {
    availability: () => layoutAvailability(action),
    undo: action === 'reset' ? 'none' : 'ui',
    icon: 'layout',
    keywords: `layout dock pane ${action} ${keywords}`,
  });

const layoutCommands = (): IntentDescriptor[] => [
  layoutCommand('split-right', 'workspace.layout.split-right', 'Split pane right', 'vertical column'),
  layoutCommand('split-down', 'workspace.layout.split-down', 'Split pane down', 'horizontal row'),
  layoutCommand('close', 'workspace.layout.close', 'Close active pane', 'hide remove'),
  layoutCommand('reopen', 'workspace.layout.reopen', 'Reopen closed pane', 'restore show'),
  layoutCommand('focus-next', 'workspace.layout.focus-next', 'Focus next pane', 'cycle'),
  layoutCommand('focus-prev', 'workspace.layout.focus-prev', 'Focus previous pane', 'cycle'),
  layoutCommand('reorder-left', 'workspace.layout.reorder-left', 'Move tab left', 'tab reorder'),
  layoutCommand('reorder-right', 'workspace.layout.reorder-right', 'Move tab right', 'tab reorder'),
  layoutCommand('tab-next', 'workspace.layout.tab', 'Move pane to next group', 'tab move group'),
  layoutCommand('maximize', 'workspace.layout.maximize', 'Maximize or restore pane', 'fullscreen'),
  layoutCommand('float', 'workspace.layout.float', 'Float active pane', 'window'),
  layoutCommand('popout', 'workspace.layout.popout', 'Pop out active pane', 'window external'),
  layoutCommand('dock', 'workspace.layout.dock', 'Dock active pane', 'return'),
  layoutCommand('reset', 'workspace.layout.reset', 'Restore preset layout', 'default reset'),
];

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
