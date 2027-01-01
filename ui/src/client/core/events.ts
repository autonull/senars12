/**
 * Cross-component UI signals. One `EventBus`, the shared one — this used to be a
 * second implementation whose listener loop had no error isolation, so one
 * throwing subscriber silently cancelled every subscriber behind it and the
 * component that owned it just stopped responding. `ListenerBag` isolates and
 * logs each listener instead.
 *
 * The event map is what the previous untyped version could not give: a
 * misspelled event name or a `pan-to` carrying the wrong shape is a compile
 * error rather than a dead control.
 */
import { EventBus } from '@senars/events/event-bus';
import type { ThemeName } from '../styles/tokens.generated';
import type { MinimapSnapshot } from '../spacegraph/minimap-model';
import type { TracePayload } from './trace-graph';

/**
 * Payload per signal. `void` marks a signal that carries nothing, and is emitted
 * with no argument. A `type` rather than an `interface` because `EventBus`
 * constrains its map to `Record<string, unknown>`, which only a type alias
 * satisfies — an interface would need a hand-written index signature.
 */
export type DrawerSection = 'chat' | 'knowledge' | 'agent' | 'operate';
export type DrawerTab = 'runs' | 'approvals' | 'activity' | 'replay' | 'exceed';
export const DRAWER_SECTIONS: readonly DrawerSection[] = [
  'chat',
  'knowledge',
  'agent',
  'operate',
];
export const DRAWER_TABS: readonly DrawerTab[] = [
  'runs',
  'approvals',
  'activity',
  'replay',
  'exceed',
];

export type UiSignals = {
  'drawer:open': { section: DrawerSection; tab?: DrawerTab };
  'drawer:close': void;
  /** Current drawer state emitted by the drawer itself (URL/permalink source of truth). */
  'drawer:state': { section?: DrawerSection; tab?: DrawerTab };
  'graph:search': string;
  'graph:layout': string;
  'graph:pan-to': { x: number; y: number };
  'graph:node-select': { id: string };
  'graph:zoom-in': void;
  'graph:zoom-out': void;
  'graph:fit': void;
  /** Resolved theme applied to CSS and canvas consumers (P8.2 parity). */
  'theme:change': ThemeName;
  'graph:minimap-toggle': void;
  'graph:minimap-snapshot': MinimapSnapshot;
  'graph:peek-toggle': void;
  'graph:lasso-toggle': void;
  'graph:lasso': { ids: string[] };
  'graph:telemetry-toggle': void;
  'graph:legend-toggle': void;
  /** Select a logic workbench operation (palette/composer entry). */
  'logic:select': { operation: string };
  /** Select an Arcade game/arm (palette/composer entry). */
  'arcade:select': { game?: string; arm?: string };
  /** Open/close a registered overlay through the shell's one overlay host. */
  'overlay:open': { id: string; ref?: string; anchor?: HTMLElement };
  'overlay:close': { id?: string };
  /** Pin/unpin a specific floating overlay (§4.5). */
  'overlay:pin': { id: string; pinned: boolean };
  /** Toggle pinning of the topmost overlay — the palette/shortcut affordance (§4.5). */
  'overlay:pin-toggle': void;
  /** Minimize/restore an overlay (§overlay-windows). */
  'overlay:minimize': { id: string; minimize: boolean };
  /** Maximize/restore an overlay (§overlay-windows). */
  'overlay:maximize': { id: string; maximize: boolean };
  /** Cascade open windows (§overlay-windows). */
  'overlay:cascade': { offset?: number };
  /** Tile open windows in a grid (§overlay-windows). */
  'overlay:tile': void;
  /** Focus the universal composer (§8.1) — palette/selection-launched, renderer-agnostic. */
  'composer:focus': { refs?: string[]; mode?: string };
  /** Open the floating composer at a position. */
  'composer:open': { position?: { x: number; y: number }; anchor?: string };
  /** Set the composer mode from palette/command. */
  'composer:mode': { mode: string };
  /** Prefill the composer with content (e.g., from tool result). */
  'composer:prefill': { content: string; mode?: string; refs?: string[]; submit?: boolean };
  /** Reset all test state. */
  'test:reset-all': void;
  /** Workspace state resynced after reconnect or an explicit refresh. */
  'workspace:resync': void;
  /** Reveal a surface in the current workspace layout (palette/keyboard path). */
  'workspace:focus-surface': { surface: string };
  /** Single engine step. */
  'test:step': void;
  /** Fit view (alias for graph:fit). */
  'view:fit': void;
  /** Application error for error boundary. */
  'app-error': { message: string; detail?: string; error?: object };
  /** Visualize a derivation DAG in the 3D graph — camera flies through proof path. */
  'derivation:trace': TracePayload;
};

export const eventBus = new EventBus<UiSignals>();
