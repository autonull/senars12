/**
 * Studio state export/import (I5 polish).
 *
 * Serializes the current composition + global atoms + open panel states
 * to a JSON blob that can be saved/loaded for reproducible workspaces.
 */
import { $panels, $conversationLayout, $selectedNodeId } from '../../core/index';

import { compositionFor, type Composition } from '../../framework/composition';
import { compositionToSearch } from '../../apps/shared/config-sync';
import { $activeLens, $graphLayer, $graphShape, $graphFit, $graphFilter, $viewportMode, $activeRenderer } from '../../kernel/index';
import { PANEL_KINDS } from '../../core/panel-defs';

const STUDIO_STATE_KEY = 'senars:studio:state';

export interface StudioState {
  version: number;
  timestamp: number;
  composition: Composition | null;
  globals: {
    lens: string | null;
    layer: string | null;
    shape: string | null;
    fit: string | null;
    filter: string | null;
    mode: string | null;
    renderer: string | null;
  };
  panels: {
    left: string[];
    right: string[];
    bottom: string[];
    inline: string[];
    conversationLayout: string | null;
  };
  selection: {
    nodeId: string | null;
    edgeId: string | null;
  };
  openSurfaces: string[];
}

/** Collect current Studio state from atoms and registries. */
export function collectStudioState(): StudioState {
  const composition = compositionFor(new URLSearchParams(globalThis.location?.search ?? '').get('preset') ?? '') ?? null;
  const panelMap = $panels.get();
  const panelState: StudioState['panels'] = {
    left: [],
    right: [],
    bottom: [],
    inline: [],
    conversationLayout: $conversationLayout.get() ?? null,
  };
  for (const [kind, state] of panelMap) {
    if (!state.open) continue;
    switch (state.docked) {
      case 'left':
        panelState.left.push(kind);
        break;
      case 'right':
        panelState.right.push(kind);
        break;
      case 'bottom':
        panelState.bottom.push(kind);
        break;
      case 'float':
        panelState.inline.push(kind);
        break;
    }
  }
  const state: StudioState = {
    version: 1,
    timestamp: Date.now(),
    composition,
    globals: {
      lens: $activeLens.get() ?? null,
      layer: $graphLayer.get() ?? null,
      shape: $graphShape.get() ?? null,
      fit: $graphFit.get() ?? null,
      filter: $graphFilter.get() ?? null,
      mode: $viewportMode.get() ?? null,
      renderer: $activeRenderer.get() ?? null,
    },
    panels: panelState,
    selection: {
      nodeId: $selectedNodeId.get() ?? null,
      edgeId: null,
    },
    openSurfaces: [],
  };
  return state;
}

/** Apply a previously exported Studio state. */
export function applyStudioState(state: StudioState): void {
  if (!state.composition) return;
  // Restore composition via URL (triggers globals apply)
  globalThis.history?.replaceState(null, '', compositionToSearch(state.composition));
  // Restore panel configs
  const panels = new Map($panels.get());
  for (const kind of state.panels.left) {
    const p = panels.get(kind);
    if (p) { p.open = true; p.docked = 'left'; panels.set(kind, p); }
  }
  for (const kind of state.panels.right) {
    const p = panels.get(kind);
    if (p) { p.open = true; p.docked = 'right'; panels.set(kind, p); }
  }
  for (const kind of state.panels.bottom) {
    const p = panels.get(kind);
    if (p) { p.open = true; p.docked = 'bottom'; panels.set(kind, p); }
  }
  for (const kind of state.panels.inline) {
    const p = panels.get(kind);
    if (p) { p.open = true; p.docked = 'float'; panels.set(kind, p); }
  }
  $panels.set(panels);
  if (state.panels.conversationLayout) {
    $conversationLayout.set(state.panels.conversationLayout);
  }
  // Restore selection (attempt)
  if (state.selection.nodeId) $selectedNodeId.set(state.selection.nodeId);
}

/** Export state to localStorage and download as file. */
export function exportStudioState(): void {
  const state = collectStudioState();
  const json = JSON.stringify(state, null, 2);
  try {
    localStorage.setItem(STUDIO_STATE_KEY, json);
  } catch {
    // ignore quota
  }
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `senars-studio-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Import state from a JSON file. */
export function importStudioState(file: File): Promise<void> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const state = JSON.parse(reader.result as string) as StudioState;
        if (state.version === 1 && state.composition) {
          applyStudioState(state);
          try {
            localStorage.setItem(STUDIO_STATE_KEY, JSON.stringify(state));
          } catch {
            // ignore
          }
          resolve();
        } else {
          reject(new Error('Invalid Studio state format'));
        }
      } catch (e) {
        reject(e);
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsText(file);
  });
}

/** Load last saved state from localStorage (if any). */
export function loadPersistedStudioState(): StudioState | null {
  try {
    const raw = localStorage.getItem(STUDIO_STATE_KEY);
    if (raw) return JSON.parse(raw) as StudioState;
  } catch {
    // ignore
  }
  return null;
}

/** Register Studio export/import intents for palette + shortcuts. */
function registerStudioStateIntents(): void {
  import('../../framework/intent').then(({ signal, command, registerIntent }) => {
    registerIntent(
      signal('studio:export', 'Export Studio Workspace', 'Studio', () => {
        exportStudioState();
      })
    );
    registerIntent(
      command('studio:import', 'Import Studio Workspace', 'Studio', async () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json';
        input.onchange = async () => {
          const file = input.files?.[0];
          if (file) {
            try {
              await importStudioState(file);
            } catch (e) {
              console.error('Import failed:', e);
            }
          }
        };
        input.click();
      }, { paletteHidden: false })
    );
  });
}

registerStudioStateIntents();
