import { command, type IntentDescriptor, type IntentPayload } from '../framework/intent';
import { Announcer } from './announcer';
import { $capabilities, capabilityGate } from './capabilities';
import { eventBus } from './events';
import { surfaceRegistry } from '../framework/surface';
import { narsBackend } from './nars-backend';
import { foldableSections, sectionTree } from './sections';
import { exportShareCard, selectedShareBlock, shareCardModel } from './share-card';
import {
  $activeRenderer,
  $collapsedBlocks,
  $config,
  $controlMode,
  $reasoningRunning,
  $runTerminations,
  $shell,
  $workspaceGraph,
  applyShellPreset,
  copyPermalink,
  setCollapsed,
} from './store';
import { SHELL_PRESETS } from './ui-shell';
import { workspaceRenderers } from './workspace-renderer';

// View commands
export const viewFitCmd = command(
  'view.fit',
  'Fit view',
  'View',
  () => eventBus.emit('graph:fit'),
  {
    available: () => $activeRenderer.get() === 'graph-2d',
    disabledReason: 'Fit view is available in the 2D graph renderer',
    undo: 'ui',
    keywords: 'graph zoom fit',
  }
);

export const viewMinimap = command(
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
  { keywords: 'graph minimap overview' }
);

export const viewPeek = command(
  'view.peek',
  'Toggle hover magnifier',
  'View',
  () => eventBus.emit('graph:peek-toggle'),
  {
    available: () => $activeRenderer.get() === 'graph-3d',
    keywords: 'graph magnifier lens peek',
  }
);

export const viewLasso = command(
  'view.lasso',
  'Toggle lasso select',
  'View',
  () => eventBus.emit('graph:lasso-toggle'),
  {
    available: () => $activeRenderer.get() === 'graph-3d',
    keywords: 'graph lasso select scope',
  }
);

export const viewTelemetry = command(
  'view.telemetry',
  'Toggle live telemetry overlay',
  'View',
  () => eventBus.emit('graph:telemetry-toggle'),
  {
    available: () => $activeRenderer.get() === 'graph-3d',
    keywords: 'graph telemetry metrics chart meter process flow',
  }
);

export const overlayPinToggleCmd = command(
  'overlay.pin',
  'Pin/unpin top overlay',
  'View',
  () => eventBus.emit('overlay:pin-toggle'),
  { keywords: 'overlay pin float card stay open' }
);

export const viewTrace = command(
  'view.trace',
  'Open Trace Replay',
  'View',
  () => eventBus.emit('workspace:focus-surface', { surface: 's-trace-replay' }),
  { keywords: 'trace replay timeline debug debugger events' }
);

export const workspaceFocusSurface = command(
  'workspace.focus-surface',
  'Focus workspace surface',
  'View',
  (args: IntentPayload) => {
    const surface = String((args as any).surface ?? '');
    if (surface) eventBus.emit('workspace:focus-surface', { surface });
  },
  {
    paletteHidden: true,
    parse: (args: IntentPayload) => ({ surface: String((args as any).surface ?? '') }),
    keywords: 'workspace surface focus pane',
  }
);

export const viewFoldAll = command(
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

export const overlayCascadeCmd = command(
  'overlay.cascade',
  'Cascade windows',
  'View',
  (args: IntentPayload = {}) =>
    eventBus.emit('overlay:cascade', { offset: Number((args as any).offset ?? 30) }),
  { keywords: 'overlay window cascade arrange stack' }
);

export const overlayTileCmd = command(
  'overlay.tile',
  'Tile windows',
  'View',
  () => eventBus.emit('overlay:tile'),
  { keywords: 'overlay window tile arrange grid' }
);

export const overlayPalette = command(
  'overlay.palette',
  'Command palette',
  'Open',
  (args: IntentPayload = {}) =>
    eventBus.emit('overlay:open', { id: 'palette', ...(args as Record<string, unknown>) }),
  {
    paletteHidden: true,
    keywords: 'command palette shortcut',
  }
);

export const overlayProvider = command(
  'overlay.provider',
  'Provider settings',
  'Open',
  () => eventBus.emit('overlay:open', { id: 'provider' }),
  { keywords: 'provider model lm setup credentials' }
);

// Helper commands
export const copyPermalinkCommand = command(
  'view.copy-permalink',
  'Copy link to this view',
  'View',
  async () => {
    const ok = await copyPermalink();
    Announcer.getInstance().announce(
      ok ? 'Link copied' : 'Copy unavailable',
      ok ? 'polite' : 'assertive'
    );
  },
  { keywords: 'permalink share link url copy' }
);

export const shareCardCommand = command(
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
