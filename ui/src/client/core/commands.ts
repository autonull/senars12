/**
 * Command registry — back-compat re-exports from the unified Intent catalog.
 *
 * The command registry is now backed by the Intent catalog. New code should import
 * `dispatch` from `./intent-registry.js` instead of `dispatchCommand`.
 */

import {
  type IntentAvailability,
  type IntentPayload,
  type IntentUndo,
  resolveIntentAvailability,
  upsertIntent,
} from '../framework/intent';
import { recordCommandUse } from './command-history';
import { validateCommandArgs } from './command-schemas';
import { dispatch, getIntentCatalog, type IntentDescriptor } from './intent-registry';

/** Command args are always an object. */
export type CommandArgs = Record<string, unknown>;

/** Back-compat Command interface. */
export interface Command {
  readonly id: string;
  readonly title: string;
  readonly group: string;
  /** Extra search terms (never shown). */
  readonly keywords?: string;
  run(args: CommandArgs): void;
  /** Validate/coerce the caller's args (agent `ui.command`); throw to reject. */
  parse?(args: CommandArgs): CommandArgs;
  /** A command that only makes sense in some state can hide itself. */
  available?(): boolean;
  /** Explicit availability with a user-facing disabled reason. */
  readonly availability?: () => IntentAvailability;
  readonly disabledReason?: string;
  readonly capability?: string;
  readonly undo?: IntentUndo;
  /** Keep the command dispatchable but out of the palette list (e.g. the palette itself). */
  readonly paletteHidden?: boolean;
}

/** All commands from the intent catalog (kind === 'command'). */
export const registeredCommands = (): Command[] =>
  getIntentCatalog()
    .allIntents()
    .filter((i) => i.kind === 'command') as Command[];

/** Commands the palette lists (drops those that hide themselves from it). */
export const paletteCommands = (): Command[] =>
  getIntentCatalog()
    .paletteIntents()
    .filter((i) => i.kind === 'command') as Command[];

/** Every command the palette may offer right now. */
export const activeCommands = (): Command[] =>
  getIntentCatalog()
    .allIntents()
    .filter((i) => i.kind === 'command' && resolveIntentAvailability(i).available) as Command[];

/**
 * Run a command by id, respecting availability, and report whether it ran.
 * This is the seam the agent `ui.command` (§3.6) and any programmatic caller use,
 * so every palette command is agent-settable without a second registry.
 * A command may declare `parse` to validate/coerce args; a rejection is reported, not thrown.
 * Zod schemas from `command-schemas.ts` provide type-safe validation for agent calls.
 */
export const dispatchCommand = (id: string, args: CommandArgs = {}): boolean => {
  const command = activeCommands().find((candidate) => candidate.id === id);
  if (!command) return false;

  // First validate with Zod schema (for agent calls)
  const validation = validateCommandArgs(id, args);
  if (!validation.success) {
    console.warn(`[command] ${id} rejected: ${validation.error}`);
    return false;
  }

  try {
    const parsedArgs = (validation.data ?? args) as CommandArgs;
    command.run(command.parse ? command.parse(parsedArgs) : parsedArgs);
  } catch (error) {
    console.warn(`[command] ${id} rejected its args`, error);
    return false;
  }
  recordCommandUse(id);
  return true;
};

/**
 * Register a command at runtime by adapting it to a `kind: 'command'` intent.
 * Kept as the back-compat seam for the plugin system; new code defines intents
 * in `intent-registry.ts` or registers them via a bundle.
 */
export const registerCommand = (descriptor: Command): void => {
  upsertIntent({
    id: descriptor.id,
    title: descriptor.title,
    label: descriptor.title,
    group: descriptor.group,
    kind: 'command',
    run: descriptor.run as (args: IntentPayload) => void,
    parse: descriptor.parse,
    available: descriptor.available,
    availability: descriptor.availability,
    disabledReason: descriptor.disabledReason,
    capability: descriptor.capability,
    undo: descriptor.undo ?? 'none',
    paletteHidden: descriptor.paletteHidden,
    keywords: descriptor.keywords,
  });
};

// Re-export IntentDescriptor for back-compat
export type { IntentDescriptor } from './intent-registry';
// Re-export the unified dispatch for new code
export { dispatch } from './intent-registry';
