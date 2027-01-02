import { type IntentDescriptor, signal } from '../framework/intent';
import { eventBus } from './events';

export function createSignalIntents(): Record<string, IntentDescriptor> {
  const graphSearch = signal('graph:search', 'Search graph', 'Graph', (query: string) => {
    eventBus.emit('graph:search', query);
  });

  const graphLayout = signal('graph:layout', 'Set graph layout', 'Graph', (layout: string) => {
    eventBus.emit('graph:layout', layout);
  });

  const graphPanTo = signal(
    'graph:pan-to',
    'Pan graph',
    'Graph',
    (pos: { x: number; y: number }) => {
      eventBus.emit('graph:pan-to', pos);
    }
  );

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

  return {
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
  };
}
